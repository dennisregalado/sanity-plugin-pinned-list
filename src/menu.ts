import type {MenuItem} from 'sanity/structure'

import {toStaticOrdering, type PaneSettings} from './settings'
import type {Ordering} from './use-document-search'

/** Checks the current sort and layout, like the document list pane does */
export function withSelectedState(
  items: MenuItem[],
  sortBy: Ordering[],
  layout: string,
): MenuItem[] {
  const current = JSON.stringify(toStaticOrdering(sortBy))
  return items.map((item) => {
    const itemParams = item.params as {by?: Ordering[]; layout?: string} | undefined
    if (item.action === 'setSortOrder' && itemParams?.by) {
      return {...item, selected: JSON.stringify(toStaticOrdering(itemParams.by)) === current}
    }
    if (item.action === 'setLayout' && itemParams?.layout) {
      return {...item, selected: itemParams.layout === layout}
    }
    return item
  })
}

/** "Default sort" and "Default view", disabled while already on the default */
export function restoreDefaultItems(items: MenuItem[], settings: PaneSettings): MenuItem[] {
  const hasSort = items.some((item) => item.action === 'setSortOrder')
  const hasLayout = items.some((item) => item.action === 'setLayout')
  return [
    ...(hasSort
      ? [
          {
            group: 'sorting',
            action: 'restoreDefaultSortOrder',
            title: 'Default sort',
            i18n: {title: {key: 'menu-items.sort-by.restore-default', ns: 'structure'}},
            params: {hideSelectionIndicator: true},
            disabled: !settings.sortOrder,
          } as MenuItem,
        ]
      : []),
    ...(hasLayout
      ? [
          {
            group: 'layout',
            action: 'restoreDefaultLayout',
            title: 'Default view',
            i18n: {title: {key: 'menu-items.layout.restore-default', ns: 'structure'}},
            params: {hideSelectionIndicator: true},
            disabled: !settings.layout,
          } as MenuItem,
        ]
      : []),
  ]
}
