import type {MenuItem} from 'sanity/structure'
import {describe, expect, it} from 'vitest'

import {restoreDefaultItems, withSelectedState} from './menu'
import {toStaticOrdering} from './settings'

/** A field the Studio's `MenuItem` type leaves out, such as `selected` or `disabled` */
const field = (item: object, name: string): unknown =>
  Object.fromEntries(Object.entries(item))[name]

const byName: MenuItem = {
  title: 'Sort by Name',
  action: 'setSortOrder',
  params: {by: [{field: 'name', direction: 'asc'}]},
}
const byUpdated: MenuItem = {
  title: 'Sort by Last Edited',
  action: 'setSortOrder',
  params: {by: [{field: '_updatedAt', direction: 'desc'}]},
}
const compact: MenuItem = {title: 'Compact view', action: 'setLayout', params: {layout: 'default'}}
const detailed: MenuItem = {title: 'Detailed view', action: 'setLayout', params: {layout: 'detail'}}
const items = [byName, byUpdated, compact, detailed]

describe('withSelectedState', () => {
  it('checks the current sort and layout', () => {
    const result = withSelectedState(items, [{field: 'name', direction: 'asc'}], 'detail')
    expect(result.map((item) => field(item, 'selected'))).toEqual([true, false, false, true])
  })

  it('ignores schema-type annotations when comparing sorts', () => {
    const annotated = [{field: 'name', direction: 'asc' as const, schemaType: {}}]
    const result = withSelectedState(items, annotated, 'default')
    expect(field(result[0], 'selected')).toBe(true)
  })
})

describe('restoreDefaultItems', () => {
  it('disables both while on the defaults', () => {
    const result = restoreDefaultItems(items, {loaded: true})
    expect(result.map((item) => [item.action, field(item, 'disabled')])).toEqual([
      ['restoreDefaultSortOrder', true],
      ['restoreDefaultLayout', true],
    ])
  })

  it('enables the one that was changed', () => {
    const result = restoreDefaultItems(items, {loaded: true, layout: 'detail'})
    expect(result.map((item) => field(item, 'disabled'))).toEqual([true, false])
  })

  it('leaves out a restore item when the menu has no such section', () => {
    expect(restoreDefaultItems([compact, detailed], {loaded: true})).toHaveLength(1)
  })
})

describe('toStaticOrdering', () => {
  const withExtra = {field: 'title', direction: 'asc' as const, mapWith: 'lower', extra: 1}

  it('keeps only the fields that identify a sort', () => {
    expect(toStaticOrdering([withExtra])).toEqual([
      {field: 'title', direction: 'asc', mapWith: 'lower'},
    ])
  })
})
