import {SearchIcon} from '@sanity/icons/Search'
import {SpinnerIcon} from '@sanity/icons/Spinner'
import {Box, Flex, Text, TextInput} from '@sanity/ui'
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react'
import {getPublishedId, usePerspective, useSchema, type SanityDocumentLike} from 'sanity'
import {
  getDefaultVariant,
  useStudioPreference,
} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver'
import {
  CommandList,
  SanityDefaultPreview,
} from 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'
import {useTranslation} from 'sanity/i18n'
import {structureLocaleNamespace} from 'sanity/structure'
import {keyframes, styled} from 'styled-components'

import {Divider, DocumentRow, PinnedRow, type PinnedItem} from './rows'
import {
  getPaneSettings,
  isPaneLayout,
  isSortOrder,
  toStaticOrdering,
  type PaneLayout,
} from './settings'
import {useDocumentSearch, type Ordering} from './use-document-search'

/** Options the builder passes to the pane */
export type PinnedListPaneOptions = {
  settingsId: string
  settingsLoaded: boolean
  schemaType: string
  filter: string
  params: Record<string, unknown>
  ordering: Ordering[]
  layout: PaneLayout
  pinned: PinnedItem[]
}

/** What the pane header calls for the ⋯ menu's actions */
type PaneHandle = {actionHandlers: Record<string, (params: Record<string, unknown>) => void>}

type Props = {
  childItemId?: string
  isActive?: boolean
  title?: string
  options?: Record<string, unknown>
  ref?: Ref<PaneHandle>
}

type Row =
  | {type: 'pinned'; item: PinnedItem}
  | {type: 'divider'}
  | {type: 'document'; value: SanityDocumentLike}

/** Documents loaded per page; scrolling to the end loads the next page */
const PAGE_SIZE = 100
const SEARCH_DELAY = 300
/** The document list waits this long before showing its skeleton, so fast loads don't flash */
const SKELETON_DELAY = 300

export function PinnedListPane({childItemId, isActive, title, options, ref}: Props) {
  const {
    settingsId,
    settingsLoaded,
    schemaType: typeName,
    filter,
    params,
    ordering,
    layout,
    pinned,
    // oxlint-disable-next-line no-unsafe-type-assertion -- set by `pinnedDocumentList`, the only builder of this pane
  } = options as PinnedListPaneOptions
  const {t} = useTranslation(structureLocaleNamespace)
  const schemaType = useSchema().get(typeName)
  const {perspectiveStack, selectedVariantNames} = usePerspective()
  const settings = usePaneSettings(settingsId)

  useImperativeHandle(ref, () => ({actionHandlers: settings.actionHandlers}), [settings])

  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [inputElement, setInputElement] = useState<HTMLInputElement | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(input.trim())
      setLimit(PAGE_SIZE)
    }, SEARCH_DELAY)
    return () => clearTimeout(timer)
  }, [input])

  const {documents, isLoading, fromCache, error} = useDocumentSearch({
    schemaType: typeName,
    filter,
    params,
    ordering,
    query,
    limit,
    perspective: perspectiveStack,
    variant: getDefaultVariant(selectedVariantNames),
    enabled: settingsLoaded,
  })

  const hasMore = documents.length >= limit
  const handleEndReached = useCallback(() => {
    if (hasMore) setLimit((current) => current + PAGE_SIZE)
  }, [hasMore])

  // Pinned rows stay out of search results
  const rows = useMemo<Row[]>(
    () => [
      ...(query
        ? []
        : [
            ...pinned.map((item): Row => ({type: 'pinned', item})),
            ...(pinned.length > 0 ? [{type: 'divider'} as const] : []),
          ]),
      ...documents.map((value): Row => ({type: 'document', value})),
    ],
    [documents, pinned, query],
  )

  const renderItem = useCallback(
    (row: Row) => {
      if (row.type === 'divider') return <Divider />
      const id = row.type === 'pinned' ? row.item.id : getPublishedId(row.value._id)
      const state = {
        selected: Boolean(isActive) && childItemId === id,
        pressed: !isActive && childItemId === id,
      }
      if (row.type === 'pinned') return <PinnedRow item={row.item} {...state} />
      return schemaType ? (
        <DocumentRow value={row.value} schemaType={schemaType} layout={layout} {...state} />
      ) : null
    },
    [childItemId, isActive, layout, schemaType],
  )

  const getItemDisabled = useCallback((index: number) => rows[index]?.type === 'divider', [rows])

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') setInput('')
  }, [])

  // Nothing to show yet: the whole list appears at once, pinned rows included
  const initialLoading = !settingsLoaded || (isLoading && documents.length === 0 && !query)
  const searching = input.trim() !== query || (isLoading && Boolean(query))

  return (
    <Flex direction="column" height="fill">
      <Box paddingX={3} paddingBottom={3}>
        <TextInput
          aria-label={t('panes.document-list-pane.search-input.aria-label')}
          autoComplete="off"
          border={false}
          clearButton={Boolean(input)}
          fontSize={[2, 2, 1]}
          icon={searching ? AnimatedSpinnerIcon : SearchIcon}
          iconRight={fromCache && isLoading && !input ? DelayedSubtleSpinnerIcon : undefined}
          onChange={(event: ChangeEvent<HTMLInputElement>) => setInput(event.currentTarget.value)}
          onClear={() => setInput('')}
          onKeyDown={handleKeyDown}
          padding={2}
          placeholder={t('panes.document-list-pane.search-input.placeholder')}
          radius={2}
          ref={setInputElement}
          spellCheck={false}
          value={input}
        />
      </Box>
      <Box flex={1} style={{minHeight: 0}}>
        {error ? (
          <Message text={t('panes.document-list-pane.error.title')} />
        ) : initialLoading ? (
          <Delayed ms={SKELETON_DELAY}>
            <LoadingView layout={layout} />
          </Delayed>
        ) : query && !isLoading && documents.length === 0 ? (
          <Message text={t('panes.document-list-pane.no-documents.text')} />
        ) : (
          <CommandList
            activeItemDataAttr="data-hovered"
            ariaLabel={title ?? typeName}
            canReceiveFocus
            getItemDisabled={getItemDisabled}
            inputElement={inputElement}
            itemHeight={51}
            items={rows}
            onEndReached={handleEndReached}
            onlyShowSelectionWhenActive
            overscan={10}
            paddingBottom={1}
            paddingLeft={3}
            renderItem={renderItem}
            wrapAround={false}
          />
        )}
      </Box>
    </Flex>
  )
}

/**
 * The pane's sort and layout, saved per user in the same store and under the same kind of keys as
 * the Studio's own document lists. Mirrored into the pane's settings so the builder can redraw the
 * ⋯ menu's checkmarks; returns the handlers for that menu's actions.
 */
function usePaneSettings(id: string) {
  const sortOrder = useStudioPreference(`studio.structure-tool.sort-order.${id}`)
  const layout = useStudioPreference(`studio.structure-tool.layout.${id}`)
  const loaded = sortOrder.status !== 'pending' && layout.status !== 'pending'

  useEffect(() => {
    if (!loaded) return
    getPaneSettings(id).next({
      sortOrder: isSortOrder(sortOrder.value) ? sortOrder.value : null,
      layout: isPaneLayout(layout.value) ? layout.value : null,
      loaded: true,
    })
  }, [id, layout.value, loaded, sortOrder.value])

  const setSortOrder = sortOrder.set
  const setLayout = layout.set
  return useMemo(
    () => ({
      actionHandlers: {
        setSortOrder: (params: Record<string, unknown>) => {
          const value = {by: params.by}
          // Saved without the schema-type annotations the menu items carry
          if (isSortOrder(value)) void setSortOrder({by: toStaticOrdering(value.by)})
        },
        setLayout: (params: Record<string, unknown>) => {
          if (isPaneLayout(params.layout)) void setLayout(params.layout)
        },
        restoreDefaultSortOrder: () => void setSortOrder(undefined),
        restoreDefaultLayout: () => void setLayout(undefined),
      },
    }),
    [setLayout, setSortOrder],
  )
}

/** Shows its children after `ms`, so a fast load never flashes them, like the Studio's own list */
function Delayed({ms, children}: {ms: number; children: ReactNode}) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setShow(true), ms)
    return () => clearTimeout(timer)
  }, [ms])
  return show ? children : null
}

/** The document list's loading skeleton */
function LoadingView({layout}: {layout: PaneLayout}) {
  return (
    <Flex direction="column" gap={1} paddingX={3} paddingY={2} paddingTop={0}>
      {Array.from({length: 30}, (_, index) => (
        <SanityDefaultPreview key={index} isPlaceholder layout={layout} />
      ))}
    </Flex>
  )
}

function Message({text}: {text: string}) {
  return (
    <Flex align="center" justify="center" height="fill" paddingX={4} paddingY={5}>
      <Text align="center" muted size={2}>
        {text}
      </Text>
    </Flex>
  )
}

// The document list's search spinners
const rotate = keyframes`from { transform: rotate(0deg); } to { transform: rotate(360deg); }`
const fadeIn = keyframes`0% { opacity: 0; } 50% { opacity: 0.1; } 100% { opacity: 0.4; }`
const SizedSpinnerIcon = styled(SpinnerIcon)`
  height: round(1em, 2px);
  width: round(1em, 2px);
`
const AnimatedSpinnerIcon = styled(SizedSpinnerIcon)`
  animation: ${rotate} 500ms linear infinite;
`
const DelayedSubtleSpinnerIcon = styled(SizedSpinnerIcon)`
  animation:
    ${rotate} 1500ms linear infinite,
    ${fadeIn} 1000ms linear;
  opacity: 0.4;
`
