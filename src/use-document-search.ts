import {useEffect, useMemo, useState} from 'react'
import {
  asyncScheduler,
  filter as filterEvents,
  finalize,
  map,
  share,
  throttleTime,
  timer,
  type Observable,
} from 'rxjs'
import {
  useClient,
  useSchema,
  useWorkspace,
  type ObjectSchemaType,
  type PerspectiveStack,
  type SanityDocumentLike,
  type SchemaType,
  type SortOrderingItem,
} from 'sanity'
import {
  collate,
  createSearch,
  DEFAULT_STUDIO_CLIENT_OPTIONS,
} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver'

/**
 * A sort field, optionally mapped through a GROQ function such as `lower`.
 *
 * @public
 */
export type Ordering = SortOrderingItem & {mapWith?: string}

type Options = {
  schemaType: string
  filter: string
  params: Record<string, unknown>
  ordering: Ordering[]
  query: string
  limit: number
  perspective: PerspectiveStack
  variant: string | undefined
  /** Waits to fetch until this is true, such as while saved settings load */
  enabled?: boolean
}

type State = {
  documents: SanityDocumentLike[]
  /** A fetch is in flight; `documents` may still hold the previous result */
  isLoading: boolean
  /** `documents` came from an earlier visit and are being refreshed */
  fromCache: boolean
  error: Error | null
}

/** The latest settled request: which request it answered, and its documents or error */
type Result = {key: string; documents: SanityDocumentLike[]; error: Error | null}

/**
 * Results from earlier visits, so returning to a pane shows its list at once and refreshes it in
 * the background, like the Studio's own list
 */
const cache = new Map<string, SanityDocumentLike[]>()
const CACHE_SIZE = 100

/**
 * Requests in flight, so panes asking for the same documents at the same time share one request.
 * The Studio remounts panes when the perspective changes (twice in dev, under strict mode), and
 * the short reset delay keeps a request alive across an unmount and remount.
 */
const inFlight = new Map<string, Observable<SanityDocumentLike[]>>()

function shared(key: string, request: () => Observable<SanityDocumentLike[]>) {
  const existing = inFlight.get(key)
  if (existing) return existing
  const observable: Observable<SanityDocumentLike[]> = request().pipe(
    finalize(() => {
      if (inFlight.get(key) === observable) inFlight.delete(key)
    }),
    share({resetOnRefCountZero: () => timer(0)}),
  )
  inFlight.set(key, observable)
  return observable
}

function remember(key: string, documents: SanityDocumentLike[]) {
  cache.delete(key)
  cache.set(key, documents)
  if (cache.size <= CACHE_SIZE) return
  const oldest = cache.keys().next()
  if (!oldest.done) cache.delete(oldest.value)
}

/**
 * The documents a list pane shows, fetched like the Studio's own document list: through its
 * search engine (same ranking as global search), in the selected perspective and variant, and
 * fetched again when a matching document changes.
 */
export function useDocumentSearch({
  schemaType,
  filter,
  params,
  ordering,
  query,
  limit,
  perspective,
  variant,
  enabled = true,
}: Options): State {
  const client = useClient(DEFAULT_STUDIO_CLIENT_OPTIONS)
  const schema = useSchema()
  const {strategy} = useWorkspace().search
  const [version, setVersion] = useState(0)
  const [result, setResult] = useState<Result | null>(null)

  const paramsKey = JSON.stringify(params)
  const perspectiveKey = perspective.join(',')

  // Refetch after a matching document changes. `visibility: 'query'` waits until the change
  // is queryable, and the throttle batches bursts of edits like the Studio's list does.
  useEffect(() => {
    const subscription = client
      .listen(`*[${filter}]`, JSON.parse(paramsKey), {
        events: ['mutation'],
        includeAllVersions: true,
        includeResult: false,
        visibility: 'query',
        tag: 'pinned-list.listen',
      })
      .pipe(
        filterEvents((event) => event.type === 'mutation'),
        throttleTime(1000, asyncScheduler, {leading: true, trailing: true}),
      )
      .subscribe({next: () => setVersion((current) => current + 1), error: () => {}})
    return () => subscription.unsubscribe()
  }, [client, filter, paramsKey])

  const sort = useMemo(() => {
    const type = schema.get(schemaType)
    return ordering.map((item) => ({
      field: item.field,
      direction: item.direction,
      mapWith: item.mapWith ?? defaultMapWith(type, item.field),
    }))
  }, [ordering, schema, schemaType])

  const cacheKey = JSON.stringify([
    schemaType,
    filter,
    paramsKey,
    perspectiveKey,
    variant,
    query,
    sort,
    limit,
  ])
  const requestKey = `${cacheKey}|${version}`

  useEffect(() => {
    if (!enabled) return undefined

    const type = schema.get(schemaType)
    const types = type && isObjectType(type) ? [type] : []
    const search = createSearch(types, client, {
      filter,
      params: JSON.parse(paramsKey),
      strategy,
      variant,
    })

    // With a query, rank by relevance and keep the configured order as the tiebreaker
    const relevance = query && strategy !== 'groqLegacy'
    const request = () =>
      search(
        {query, types},
        {
          comments: [`findability-source: ${query ? 'list-query' : 'list'}`],
          limit,
          skipSortByScore: !query,
          sort: relevance ? [{field: '_score', direction: 'desc'}, ...sort] : sort,
          perspective: perspectiveKey.split(','),
          variant,
        },
      ).pipe(
        map((response) =>
          // Drafts and versions come back beside the published copy: show each document once
          collate(response.hits.map(({hit}) => hit)).map(
            (entry) => entry.draft || entry.published || entry.versions[0],
          ),
        ),
      )

    const subscription = shared(requestKey, request).subscribe({
      next: (documents) => {
        remember(cacheKey, documents)
        setResult({key: requestKey, documents, error: null})
      },
      error: (error: Error) =>
        setResult((current) => ({key: requestKey, documents: current?.documents ?? [], error})),
    })
    return () => subscription.unsubscribe()
  }, [
    cacheKey,
    client,
    enabled,
    filter,
    limit,
    paramsKey,
    perspectiveKey,
    query,
    requestKey,
    schema,
    schemaType,
    sort,
    strategy,
    variant,
  ])

  // Until this request settles, show the cached result for it or else the last one, so a new
  // search or page keeps the current list on screen
  const settled = result?.key === requestKey
  const cached = cache.get(cacheKey)
  if (settled) {
    return {documents: result.documents, isLoading: false, fromCache: false, error: result.error}
  }
  return {
    documents: cached ?? result?.documents ?? [],
    isLoading: true,
    fromCache: cached !== undefined,
    error: null,
  }
}

function isObjectType(type: SchemaType): type is ObjectSchemaType {
  return type.jsonType === 'object'
}

/** Sort strings case-insensitively and datetimes as dates, like the Studio's own list */
function defaultMapWith(type: SchemaType | undefined, field: string) {
  const fieldType =
    type && isObjectType(type) ? type.fields.find((item) => item.name === field)?.type : undefined
  if (!fieldType) return undefined
  if (fieldType.jsonType === 'string') {
    let current: SchemaType | undefined = fieldType
    while (current) {
      if (current.name === 'datetime') return 'dateTime'
      current = current.type
    }
    return 'lower'
  }
  return undefined
}
