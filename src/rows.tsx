import {ChevronRightIcon} from '@sanity/icons/ChevronRight'
import {DocumentIcon} from '@sanity/icons/Document'
import {FolderIcon} from '@sanity/icons/Folder'
import {Badge, Box, Flex} from '@sanity/ui'
import {useEffect, useMemo, useState, type ComponentType, type ReactNode} from 'react'
import type {ObservedValueOf} from 'rxjs'
import {
  getPublishedId,
  useDocumentPreviewStore,
  useDocumentVersions,
  useNumberFormat,
  usePerspective,
  type SanityDocumentLike,
  type SchemaType,
} from 'sanity'
import {getDefaultVariant} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver'
import {
  DocumentPreviewPresence,
  DocumentVersionsStatus,
  DocumentVersionsStatusIndicator,
  getPreviewStateObservable,
  getPreviewValueWithFallback,
  PreviewCard,
  SanityDefaultPreview,
  useDocumentPresence,
} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'
import {usePaneRouter} from 'sanity/structure'
import {styled} from 'styled-components'

type RowState = {selected: boolean; pressed: boolean}

/** The Studio list row: a card linking to the pane on the right */
function RowLink({id, selected, pressed, children}: RowState & {id: string; children: ReactNode}) {
  const {ChildLink} = usePaneRouter()
  return (
    <PreviewCard
      __unstable_focusRing
      // oxlint-disable-next-line no-unsafe-type-assertion -- the card renders it as its link, with `childId` below, like the Studio's list rows
      as={ChildLink as ComponentType}
      {...{childId: id}}
      data-as="a"
      data-pane-item-row=""
      marginBottom={1}
      pressed={pressed}
      radius={2}
      selected={selected}
      sizing="border"
      tabIndex={-1}
      tone="inherit"
    >
      {children}
    </PreviewCard>
  )
}

const Chevron = (
  <Box style={{opacity: 0.5}}>
    <ChevronRightIcon style={{margin: '-0.375rem'}} />
  </Box>
)

function SingletonStatus({documentId}: {documentId: string}) {
  const {versions} = useDocumentVersions({documentId: getPublishedId(documentId)})
  return <DocumentVersionsStatusIndicator documentVersions={versions} />
}

/** Counts from earlier visits, so a returning pane shows its badges with its rows */
const counts = new Map<string, number>()

function useCount(typeName: string | undefined) {
  const documentPreviewStore = useDocumentPreviewStore()
  const {perspectiveStack, selectedVariantNames} = usePerspective()
  const variant = getDefaultVariant(selectedVariantNames)
  const key = JSON.stringify([typeName, perspectiveStack, variant])
  // The count for `key`, or none: a count for an earlier key is stale
  const [latest, setLatest] = useState<{key: string; count: number | undefined}>()
  useEffect(() => {
    if (!typeName) return undefined
    const subscription = documentPreviewStore
      // oxlint-disable-next-line typescript/no-deprecated -- `observeDocumentCount` doesn't exist before Studio 7
      .unstable_observeDocumentCount(typeName, perspectiveStack, {
        tag: 'pinned-list.counts',
        variant,
      })
      .subscribe({
        next: (count) => {
          counts.set(key, count)
          setLatest({key, count})
        },
        error: () => setLatest({key, count: undefined}),
      })
    return () => subscription.unsubscribe()
  }, [documentPreviewStore, key, perspectiveStack, typeName, variant])
  const count = latest?.key === key ? latest.count : counts.get(key)
  return count
}

export type PinnedItem = {
  id: string
  title?: string
  icon?: ComponentType | ReactNode
  countType?: string
  singletonDocumentId?: string
}

/** A pinned row, drawn like a list item in the Studio's list pane */
export function PinnedRow({item, ...state}: RowState & {item: PinnedItem}) {
  const numberFormat = useNumberFormat()
  const count = useCount(item.countType)
  return (
    <RowLink id={item.id} {...state}>
      <SanityDefaultPreview
        layout="compact"
        title={item.title}
        icon={isComponentType(item.icon) ? item.icon : FolderIcon}
        status={
          <Flex align="center" gap={2}>
            {typeof count === 'number' && <Badge>{numberFormat.format(count)}</Badge>}
            {item.singletonDocumentId && <SingletonStatus documentId={item.singletonDocumentId} />}
            {Chevron}
          </Flex>
        }
      />
    </RowLink>
  )
}

/** A React component, rather than an element or other node, as a list item's icon can be */
function isComponentType(value: unknown): value is ComponentType {
  return (
    typeof value === 'function' ||
    (typeof value === 'object' && value !== null && '$$typeof' in value)
  )
}

const INITIAL_PREVIEW = {snapshot: null, original: null, isLoading: true}

/** A document row, drawn like the Studio's document list: live preview, presence and status */
export function DocumentRow({
  value,
  schemaType,
  layout = 'default',
  ...state
}: RowState & {
  value: SanityDocumentLike
  schemaType: SchemaType
  layout?: 'default' | 'detail'
}) {
  const id = getPublishedId(value._id)
  const documentPreviewStore = useDocumentPreviewStore()
  const presence = useDocumentPresence(id)
  const {versions} = useDocumentVersions({documentId: id})
  const {perspectiveStack, selectedVariantNames} = usePerspective()
  const variant = getDefaultVariant(selectedVariantNames)

  const preview$ = useMemo(
    () =>
      getPreviewStateObservable(
        documentPreviewStore,
        schemaType,
        value._id,
        perspectiveStack,
        undefined,
        variant,
      ),
    [documentPreviewStore, perspectiveStack, schemaType, value._id, variant],
  )
  const [preview, setPreview] =
    useState<ObservedValueOf<ReturnType<typeof getPreviewStateObservable>>>(INITIAL_PREVIEW)
  useEffect(() => {
    const subscription = preview$.subscribe(setPreview)
    return () => subscription.unsubscribe()
  }, [preview$])

  const previewValue = getPreviewValueWithFallback({
    snapshot: preview.snapshot,
    original: preview.original,
    fallback: value,
  })

  return (
    <RowLink id={id} {...state}>
      <SanityDefaultPreview
        {...previewValue}
        isPlaceholder={preview.isLoading}
        icon={schemaType.icon ?? DocumentIcon}
        layout={layout}
        status={
          preview.isLoading ? null : (
            <Flex align="center" gap={3}>
              {presence.length > 0 && <DocumentPreviewPresence presence={presence} />}
              <DocumentVersionsStatusIndicator documentVersions={versions} />
            </Flex>
          )
        }
        tooltip={<DocumentVersionsStatus documentGroupId={id} />}
        tooltipPlacement="beside"
      />
    </RowLink>
  )
}

/** The divider between pinned rows and documents, like the list pane's */
export const Divider = styled.hr`
  background-color: var(--card-border-color);
  border: none;
  height: 1px;
  margin: 0 0 0.25rem;
`
