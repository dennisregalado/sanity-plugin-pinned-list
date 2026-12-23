/**
 * The mark the structure builder puts on `S.documentTypeListItem()`'s child: the name of the type it
 * lists in full. `S.listItem().showCount()` counts only when the child it opens lists every document
 * of the item's type, and a function child is a black box to it unless it carries this mark.
 *
 * A well-known symbol (`Symbol.for`), so it is the same one across copies of `sanity`. Studios
 * without it never read it, and the item shows no count, as before.
 */
const WHOLE_TYPE_LIST = Symbol.for('sanity.structureBuilder.defaultDocumentTypeChild')

/**
 * Marks a child resolver as listing every document of `schemaType`, so a list item that opens it
 * can show a count with `showCount()`. Left unmarked when a filter narrows the list: the count
 * covers the whole type and would disagree with what the pane shows.
 */
export function markWholeTypeList<T extends object>(
  child: T,
  schemaType: string,
  filter: string | undefined,
): T {
  return filter === undefined ? Object.assign(child, {[WHOLE_TYPE_LIST]: schemaType}) : child
}
