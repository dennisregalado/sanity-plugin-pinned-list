import {AddIcon} from '@sanity/icons/Add'
import {distinctUntilChanged, map, type Observable} from 'rxjs'
import type {
  ChildResolver,
  ComponentBuilder,
  Divider,
  ListItem,
  ListItemBuilder,
  MenuItem,
  MenuItemBuilder,
  MenuItemGroup,
  MenuItemGroupBuilder,
  StructureBuilder,
} from 'sanity/structure'

import {markWholeTypeList} from './count'
import {restoreDefaultItems, withSelectedState} from './menu'
import {PinnedListPane, type PinnedListPaneOptions} from './pane'
import type {PinnedItem} from './rows'
import {getPaneSettings, type PaneSettings} from './settings'
import type {Ordering} from './use-document-search'

export type {Ordering} from './use-document-search'

/**
 * Options for {@link pinnedDocumentList}.
 *
 * @public
 */
export type PinnedDocumentListOptions = {
  /** Pane id, used in the URL and to save the pane's sort and layout */
  id: string
  title: string
  /** Document type listed below the pinned rows */
  schemaType: string
  /** Rows shown above the documents, such as a landing-page singleton */
  pinned: (ListItemBuilder | ListItem | Divider)[]
  /** GROQ filter for the documents. Defaults to every document of `schemaType`. */
  filter?: string
  params?: Record<string, unknown>
  /** Defaults to last edited first. String fields sort case-insensitively. */
  defaultOrdering?: Ordering[]
  /** Show the + button. Turn off for documents editors don't create, such as form submissions. */
  create?: boolean
}

/** The document list's own default: last edited first */
const DEFAULT_ORDERING: Ordering[] = [{field: '_updatedAt', direction: 'desc'}]

/**
 * A pane with fixed rows on top and a document list below them: search, paging, live updates,
 * drafts, perspectives and the ⋯ sort and layout menu, like the Studio's own document list.
 *
 * Use it as a list item's child:
 *
 * ```ts
 * S.listItem().id('makers').title('Makers').child(
 *   pinnedDocumentList(S, {
 *     id: 'makers',
 *     title: 'Makers',
 *     schemaType: 'maker',
 *     pinned: [S.listItem().singleton('makersLanding')],
 *     defaultOrdering: [{ field: 'name', direction: 'asc' }]
 *   })
 * )
 * ```
 *
 * @public
 */
export function pinnedDocumentList(
  S: StructureBuilder,
  {
    id,
    title,
    schemaType,
    pinned,
    filter,
    params,
    defaultOrdering = DEFAULT_ORDERING,
    create = true,
  }: PinnedDocumentListOptions,
): () => Observable<ComponentBuilder> {
  const pinnedItems = pinned
    .map((item) => ('serialize' in item ? item.serialize() : item))
    .filter((item): item is ListItem => item.type === 'listItem')

  const pinnedChildren = new Map(pinnedItems.map((item) => [item.id, item.child]))

  // Pinned rows open their own child. Every other id is a document of this type: a row, a new
  // document, or a link from elsewhere. `defaultDocument` applies the structure tool's
  // `defaultDocumentNode`, so document views (e.g. a preview tab) show as in the Studio's own lists.
  const child: ChildResolver = (itemId, options) => {
    if (!pinnedChildren.has(itemId)) {
      return S.defaultDocument({documentId: itemId, schemaType})
    }
    const pinnedChild = pinnedChildren.get(itemId)
    return typeof pinnedChild === 'function' ? pinnedChild(itemId, options) : pinnedChild
  }

  // The document list's own ⋯ menu: the type's orderings, Last edited, Created and the two layouts
  const typeList = S.documentTypeList(schemaType)
  const listMenuItems = (typeList.getMenuItems() ?? []).map(serializeMenuItem)
  const menuItemGroups = (typeList.getMenuItemGroups() ?? []).map(serializeMenuItemGroup)
  const createItem = S.menuItem()
    .title('Create new document')
    .icon(AddIcon)
    .intent({type: 'create', params: {type: schemaType}})
    .showAsAction(true)
    .serialize()

  const build = (settings: PaneSettings) => {
    const sortBy = settings.sortOrder?.by ?? defaultOrdering
    const layout = settings.layout ?? 'default'

    const options: PinnedListPaneOptions = {
      settingsId: id,
      settingsLoaded: settings.loaded,
      schemaType,
      filter: filter ?? '_type == $type',
      params: {type: schemaType, ...params},
      ordering: sortBy,
      layout,
      pinned: pinnedItems.map(toPinnedItem),
    }

    return (
      S.component(PinnedListPane)
        .id(id)
        .title(title)
        // A component pane fills the space it gets; these are the document list pane's widths
        .minWidth(320)
        .currentMaxWidth(350)
        .maxWidth(640)
        .options(options)
        .child(child)
        .canHandleIntent(
          (intent, intentParams) =>
            (intent === 'edit' || (create && intent === 'create')) &&
            intentParams.type === schemaType,
        )
        .menuItemGroups(menuItemGroups)
        .menuItems([
          ...(create ? [createItem] : []),
          ...withSelectedState(listMenuItems, sortBy, layout),
          ...restoreDefaultItems(listMenuItems, settings),
        ])
    )
  }

  // Rebuilt when the sort or layout changes, so the menu's checkmarks follow them. Without a
  // filter it lists the whole type, so the list item that opens it can `showCount()`.
  return markWholeTypeList(
    () =>
      getPaneSettings(id).pipe(
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        map(build),
      ),
    schemaType,
    filter,
  )
}

function serializeMenuItem(item: MenuItem | MenuItemBuilder, index: number): MenuItem {
  return 'serialize' in item ? item.serialize({path: [], index}) : item
}

function serializeMenuItemGroup(
  item: MenuItemGroup | MenuItemGroupBuilder,
  index: number,
): MenuItemGroup {
  return 'serialize' in item ? item.serialize({path: [], index}) : item
}

/** What a pinned row needs to draw itself; the child stays with the builder */
function toPinnedItem(item: ListItem): PinnedItem {
  const extra = item as ListItem & {count?: {type: string}; singletonDocumentId?: string}
  return {
    id: item.id,
    title: item.title,
    icon: item.displayOptions?.showIcon === false ? undefined : item.icon,
    countType: extra.count?.type,
    singletonDocumentId: extra.singletonDocumentId,
  }
}
