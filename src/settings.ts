import {BehaviorSubject} from 'rxjs'

import type {Ordering} from './use-document-search'

export type PaneLayout = 'default' | 'detail'

/** What the pane's ⋯ menu changes. `null` means the default. */
export type StoredSettings = {
  sortOrder?: {by: Ordering[]} | null
  layout?: PaneLayout | null
}

export type PaneSettings = StoredSettings & {
  /** Saved settings have been read, so the pane can fetch in the right order */
  loaded: boolean
}

const subjects = new Map<string, BehaviorSubject<PaneSettings>>()

/**
 * Each pane's settings, shared by the pane (which reads and saves them) and the builder (which
 * redraws the ⋯ menu so its checkmarks follow them). Kept for the session, so returning to a pane
 * needs no second read.
 */
export function getPaneSettings(id: string): BehaviorSubject<PaneSettings> {
  let subject = subjects.get(id)
  if (!subject) {
    subject = new BehaviorSubject<PaneSettings>({loaded: false})
    subjects.set(id, subject)
  }
  return subject
}

/** A saved sort order: what the ⋯ menu's sort items carry */
export function isSortOrder(value: unknown): value is {by: Ordering[]} {
  if (typeof value !== 'object' || value === null || !('by' in value)) return false
  const {by} = value
  return (
    Array.isArray(by) &&
    by.every(
      (item: unknown) =>
        typeof item === 'object' &&
        item !== null &&
        'field' in item &&
        typeof item.field === 'string' &&
        'direction' in item &&
        (item.direction === 'asc' || item.direction === 'desc'),
    )
  )
}

export function isPaneLayout(value: unknown): value is PaneLayout {
  return value === 'default' || value === 'detail'
}

/** The fields that identify a sort, as a plain object the preference store accepts */
export type StaticOrdering = {field: string; direction: 'asc' | 'desc'; mapWith?: string}

/** The fields that make two sort orders the same, ignoring schema-type annotations */
export function toStaticOrdering(by: Ordering[]): StaticOrdering[] {
  return by.map(({field, direction, mapWith}) =>
    mapWith === undefined ? {field, direction} : {field, direction, mapWith},
  )
}
