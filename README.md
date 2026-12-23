# sanity-plugin-pinned-list

A Sanity structure pane with fixed rows on top and a full document list below them. Use it when a
section has a landing page, a settings document or a few filtered views that belong with its
documents: one pane instead of a "Landing" row next to an "All …" row.

```
Makers                         + ⋯
🔍 Search list
🧑‍🎨 Makers Landing          ● ›   ← pinned
🏷️ Categories              7 ›   ← pinned
──────────────────────────────
🪵 Adam Sirak                ●   ← every maker, like the Studio's own list
🪵 Addison Woolsey           ●
…
```

The list below the pinned rows behaves like the Studio's own document list:

- Search with the same ranking as the Studio's global search. Pinned rows hide while searching.
- Loads 100 documents at a time as you scroll, so it handles thousands.
- Updates live as documents are added, edited or deleted.
- Follows the selected perspective (drafts, published, releases) and variant.
- Rows use the Studio's own previews, draft and published status, and presence.
- The ⋯ menu has the type's orderings, Sort by Last Edited and Created, Compact and Detailed
  view, and Default sort and Default view. Choices are saved per user, in the same store as the
  Studio's lists.
- Loads like the Studio's list: nothing for 300ms, then a skeleton, then everything at once.
  Returning to a pane shows it straight from cache.
- The + button creates a document beside the list, and links to a document of the type open it
  there too.

## Installation

```sh
npm install sanity-plugin-pinned-list
```

### Compatibility

| sanity-plugin-pinned-list | Sanity Studio | React  | @sanity/ui | @sanity/icons |
| ------------------------- | ------------- | ------ | ---------- | ------------- |
| 0.x                       | ≥ 6.27        | ≥ 19.2 | 4.x        | 5.x           |

`sanity` already installs `@sanity/ui`, `@sanity/icons` and `styled-components`; the plugin uses
the Studio's own copies.

## Usage

`pinnedDocumentList` is a structure builder helper, not a Studio plugin: there's nothing to add to
`plugins`. Use it as a list item's child in your structure:

```ts
import {pinnedDocumentList} from 'sanity-plugin-pinned-list'
import type {StructureResolver} from 'sanity/structure'

export const structure: StructureResolver = (S) =>
  S.list()
    .title('Content')
    .items([
      S.listItem()
        .id('makers')
        .title('Makers')
        .child(
          pinnedDocumentList(S, {
            id: 'makers',
            title: 'Makers',
            schemaType: 'maker',
            defaultOrdering: [{field: 'name', direction: 'asc'}],
            pinned: [
              S.listItem()
                .title('Makers Landing')
                .child(S.document().schemaType('makersLanding').documentId('makersLanding')),
              S.documentTypeListItem('makerCategory').title('Categories'),
            ],
          }),
        ),
    ])
```

It can also be a structure tool's root pane:

```ts
structureTool({
  name: 'inbox',
  title: 'Inbox',
  structure: (S) =>
    pinnedDocumentList(S, {
      id: 'inbox',
      title: 'Inbox',
      schemaType: 'formSubmission',
      create: false,
      pinned: [S.documentTypeListItem('form').title('Forms')],
    }),
})
```

### Options

| Option            | Type                                         | Default               |
| ----------------- | -------------------------------------------- | --------------------- |
| `id`              | `string`                                     | required              |
| `title`           | `string`                                     | required              |
| `schemaType`      | `string`                                     | required              |
| `pinned`          | `(ListItemBuilder \| ListItem \| Divider)[]` | required              |
| `filter`          | `string` (GROQ)                              | `_type == $type`      |
| `params`          | `Record<string, unknown>`                    | `{}` (`$type` is set) |
| `defaultOrdering` | `{field, direction, mapWith?}[]`             | Last edited first     |
| `create`          | `boolean`                                    | `true`                |

- **`id`** is the pane's URL segment, and keys its saved sort and layout
  (`studio.structure-tool.sort-order.<id>` and `studio.structure-tool.layout.<id>`).
- **`pinned`** rows are list items. Each keeps its own child, count badge (`showCount()`) and
  singleton status. Dividers are left out: the pane draws one between the pinned rows and the
  documents.
- **`filter`** narrows the documents, for example
  `` `_type == "product" && store.status == "active"` ``. Keep it to plain conditions without
  joins or subqueries: the live updates listen with it.
- **Count badge:** without a `filter` the pane lists every document of `schemaType`, so the list
  item that opens it can show their count: `S.listItem().schemaType('maker').showCount()`. The
  count is the type's documents, not the pinned rows. A `filter` withholds it, since the count
  would disagree with the list.
- **`defaultOrdering`** sorts string fields case-insensitively and datetime fields as dates, unless
  an entry sets its own `mapWith`.
- **`create: false`** removes the + button, for documents editors don't create, such as form
  submissions.

## How it works

The pane is an `S.component()` pane, so the Studio draws its header, menu and + button. The list
inside is built from the same Studio APIs as the built-in document list: its search engine, the
perspective hooks, the document preview store and its virtualized list. Some of these come from
Sanity's `_dangerously_use_private_internals_that_do_not_follow_semver` entry points (supported on
Studio v6 and v7), so a Studio upgrade may need a plugin update.

`pinnedDocumentList` returns a child resolver that the Studio re-resolves when the pane's sort or
layout changes, so the ⋯ menu's checkmarks follow the saved choice.

Documents open with `S.defaultDocument()`, so the structure tool's `defaultDocumentNode` applies
(document views such as a preview tab show as they do in the Studio's own lists). Pinned rows open
whatever child you give them.

## License

MIT © Dennis Regalado
