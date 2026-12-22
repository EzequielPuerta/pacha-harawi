<p align="center"><img src="assets/logo.png" alt="@pacha-cms/harawi" width="200" /></p>

# @pacha-cms/harawi

[![npm](https://img.shields.io/npm/v/@pacha-cms/harawi?label=npm&logo=npm&logoColor=white)](https://www.npmjs.com/package/@pacha-cms/harawi)
[![GitHub release (latest by date)](https://img.shields.io/github/v/release/EzequielPuerta/pacha-harawi?label=Latest%20Release&display_name=tag&logo=github&logoColor=white)](https://github.com/EzequielPuerta/pacha-harawi/releases/latest)
![GitHub License](https://img.shields.io/github/license/EzequielPuerta/pacha-harawi?label=License&logo=github&logoColor=white)
[![CI](https://img.shields.io/github/actions/workflow/status/EzequielPuerta/pacha-harawi/ci.yml?branch=main&label=CI&logo=githubactions&logoColor=white)](https://github.com/EzequielPuerta/pacha-harawi/actions/workflows/ci.yml)
[![CodeQL](https://img.shields.io/github/actions/workflow/status/EzequielPuerta/pacha-harawi/codeql.yml?branch=main&label=CodeQL&logo=github&logoColor=white)](https://github.com/EzequielPuerta/pacha-harawi/actions/workflows/codeql.yml)

Rich-text documents for [pacha](https://github.com/EzequielPuerta/pacha): a [Tiptap](https://tiptap.dev) (ProseMirror) editor with real-time collaborative editing, drafts, immutable published revisions and a light renderer.

- **The document is JSON**, not HTML: one schema, the same in the editor, the editing server and the renderer.
- **Draft and published are separate:** publishing freezes a numbered revision; readers only see the published one. Any revision can be restored as a draft.
- **Live editing (optional):** Yjs + Hocuspocus. Cursors, presence, and the draft saves itself into your database. Without the live server, the editor saves over HTTP.
- **Assets from other plugins:** khipu charts and tables, infographics, quotes… any pacha plugin can declare a kind of asset, and a document embeds one by `{ kind, id }`: pick an existing one, or make a new one from a dialog without leaving the document.
- **Published means published:** the assets whose kind freezes (a chart, a table) show in a revision what they were when it was published. Embedded assets cannot be deleted from under a document.
- **Renderer without ProseMirror:** `DocRenderer` is small and sanitizes links and images; the public site does not load the editor.
- **Any database:** it stores in pacha `Collection`s with schemas of its own (memory, SQLite as real tables, Mongoose, or your own).

## Install

```bash
pnpm add @pacha-cms/core @pacha-cms/harawi
```

## Usage

```ts
// server
import { createHarawi } from '@pacha-cms/harawi';
export const harawi = createHarawi({
	secret: () => env.AUTH_SECRET!,
	collab: { url: 'ws://localhost:1234' }     // optional
});

// harawi asks `collections` for harawi_documents and harawi_revisions, with its own schemas,
// and offers the assets the other installed plugins declare.
export const pacha = createPacha({ plugins: [khipu, harawi], collections, blobs });
export const { load, actions } = harawi.routes.editor;     // route with [id] = the document id
```

```svelte
<EditorScreen {data} {form} {assets} backHref="/app/posts" />    <!-- import … from '@pacha-cms/harawi/client' -->
<DocRenderer content={content} {assets} {assetData} />   <!-- what the `document` asset resolves to: `PublishedDocument` -->
<!-- assets = [chartAsset(), tableAsset()], from '@pacha-cms/khipu/client': how each kind looks, and where it is made -->
```

Harawi does not serve pages: it makes documents and their revisions. A published document is an asset like any other, and showing it at an address is the job of [@pacha-cms/chasqui](https://github.com/EzequielPuerta/pacha-chasqui) (`chasqui.publications.publish({ kind: 'document', id }, '/ana/mi-post')`), which serves the latest published revision, or one that was pinned. `documentAsset()` (from `@pacha-cms/harawi/client`) is how a document is drawn there.

To publish from inside the editor, give `EditorScreen` a `panels` snippet and put chasqui's `PublishPanel` in it.

### The documents screen

`harawi.routes.documents` and `<DocumentsAdmin {data} {form} />` list a person's documents (everyone's, for who holds `harawi.documents.admin`), create one (and open the editor on it), rename and delete. It is viracocha's `GenericCRUD`, with its columns in `documentMetadata()`; the editor is harawi's own screen, opened by a row's action. A document that something embeds or publishes cannot be deleted, and the screen says so.

```ts
// src/routes/admin/documents/+page.server.ts
export const { load, actions } = harawi.routes.documents;
```

### Live editing server

A separate process (SvelteKit cannot host WebSockets). It uses the same database as the app:

```ts
import { createCollabServer } from '@pacha-cms/harawi/collab';
import { DocumentSystemImplementation, harawiCollections } from '@pacha-cms/harawi';
const stores = harawiCollections(collections);   // the same collections the app uses
const documents = new DocumentSystemImplementation(stores.documents, stores.revisions);
const server = createCollabServer({ documents, secret });   // the document model is the same whatever assets exist
await server.listen(1234);
```

Each editor joins with a pass signed by the app (`harawi.routes.editor.load` hands it out); the server verifies it. A read-only pass lets someone watch but not change anything.

## Options

`createHarawi(options)` requires `secret`; storage comes from `createPacha({ collections })`, and everything else has a default.

| Option | Required | Default | What it does |
|---|---|---|---|
| `collections` | | pacha's | Give it only to make harawi use another database than the rest: a `CollectionFactory` (`memoryCollections()`, `sqliteCollections(db)`, `mongooseCollections(mongoose)`…). Harawi asks it for `harawi_documents` and `harawi_revisions`, with its own schemas. |
| `names` | | none | The real names of the collections, instead of `harawi_documents` and `harawi_revisions`: an exact map, or a function such as `(name) => name.replace(/^harawi_/, '')`. |
| `storage` | | none | `{ documents: { collections?, names? } }`: a different place, or other names, for the documents system. |
| `secret` | yes | | Signs the passes handed to the collaboration server: a string, or a function such as `() => env.AUTH_SECRET!`. |
| `collab` | | off | `{ url }`: the public WebSocket address of the collaboration server. Omit it to edit alone, saving over HTTP. |
| `paths` | | `/app/documents` | `{ editor, documents }`: where the editor lives (`<path>/<documentId>`), and where the documents screen lives. The screen has a menu entry only when you give `documents`: a host that keeps its documents inside something else (posts) lists them there. |

Your editor autocompletes these options and shows each one's documentation. A mistake gets a message that says how to fix it, even without TypeScript: a missing required option names what to pass, and a misspelled one suggests the right name (`unknown option "role". Did you mean "roles"?`). Nested options are checked too, with the full path (`unknown option "cookie.sameSte". Did you mean "cookie.sameSite"?`).

## Notes

- Harawi provides one system, `DocumentSystem` (`harawi.documents`), reachable with `pacha.system(token)` or through the getter of what `createHarawi` returns, once `createPacha` has composed it. `harawi.routes` holds the ready-made `load` and `actions` of the editor screen, which store nothing and so are not a system. Replacing `DocumentSystem` is your responsibility.
- Opening **anyone's** document needs the permission `harawi.documents.admin`: give it to a role in the roles screen (superusers have it already). The plugin that knows about people answers (chakana), so harawi requires pacha's `AuthorizerSystem` and pacha refuses to start without one.
- A document is an asset that **composes** (it holds references to others) and can be served too: `resolve` gives the latest published revision, or the one asked for, with the assets inside it as they were when it was published, and `versions` lists the revisions. Pacha keeps `pacha_asset_links` (who embeds what) from what each saved document contains. Run the live editing server beside an app that has the same plugins, or its saves (the draft, every two seconds) do not update the links: a published revision always does.
- Documents written when each block was its own node (`chart` with a `chartId`) are upgraded once with `await harawi.documents.upgradeBlocks({ chart: { kind: 'chart', from: 'chartId' } })`. It rewrites drafts and revisions and drops the live state, so do it with nobody editing.
- Restoring a revision discards the live state: anyone editing must reload.
- Images are inserted by URL (https); file upload arrives with the media plugin.

## Languages

harawi speaks Spanish and English, in the language of each request, and an app can change any text or add a language. Every text it has, by key and in each language, is listed in [docs/messages.md](docs/messages.md); see [internationalization](https://github.com/EzequielPuerta/pacha/blob/main/docs/i18n.md).

## License

MIT © Ezequiel Puerta
