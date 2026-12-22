# harawi: messages

<!-- Generated from the plugin's messages by `pnpm docs:messages`. Do not edit: change the messages, and run it again. A test fails while this file is out of date. -->

Everything harawi says to people, in es, en. There are 77 messages. Each key starts with the plugin's name, so it is clear where a text comes from.

## Change a text

Give the app's own words in `createPacha({ messages })`, by language and full key. It wins over what the plugin ships:

```ts
createPacha({
  plugins: [/* … */],
  messages: { en: { 'harawi.nav.documents': 'My own text' } }
});
```

## Add a language

Give `messages` the language and whatever you have of the keys below. What you leave out is shown in the default language, and `pacha.missingMessages('pt')` lists what is left. See [internationalization](https://github.com/EzequielPuerta/pacha/blob/main/docs/i18n.md).

A message that takes values is a function: write yours with the same arguments, in the order they are listed.

## nav

| Key | es | en |
| --- | --- | --- |
| `harawi.nav.documents` | `Documentos` | `Documents` |

## permissions

| Key | es | en |
| --- | --- | --- |
| `harawi.permissions.write` | `Escribir documentos` | `Write documents` |
| `harawi.permissions.admin` | `Abrir los documentos de cualquiera` | `Open anyone’s documents` |

## kinds

| Key | es | en |
| --- | --- | --- |
| `harawi.kinds.document` | `Documento` | `Document` |
| `harawi.kinds.document.published` | `publicado` | `published` |
| `harawi.kinds.document.draft` | `borrador` | `draft` |

## defaults

| Key | es | en |
| --- | --- | --- |
| `harawi.defaults.untitled` | `Sin título` | `Untitled` |

## errors

| Key | es | en |
| --- | --- | --- |
| `harawi.errors.notAuthenticated` | `No autenticado` | `Not authenticated` |
| `harawi.errors.documentNotFound` | `Documento no encontrado` | `Document not found` |
| `harawi.errors.contentInvalid` | `El contenido no es válido.` | `The content is not valid.` |
| `harawi.errors.revisionMissing` | `La revisión no existe.` | `The revision does not exist.` |
| `harawi.errors.titleRequired` | `El documento necesita un título.` | `The document needs a title.` |
| `harawi.errors.inUse` | `` (name, count) => `«${name}» está en uso (${count === 1 ? "en un lugar" : `en ${count} lugares`}, como un documento o una dirección publicada): sacalo de ahí antes de borrarlo.` `` | `` (name, count) => `“${name}” is in use (in ${count === 1 ? "one place" : `${count} places`}, such as a document or a published address): take it out of there before deleting it.` `` |

## editor

| Key | es | en |
| --- | --- | --- |
| `harawi.editor.linkPrompt` | `Dirección del enlace (vacío para quitarlo)` | `Link address (empty to remove it)` |
| `harawi.editor.imagePrompt` | `Dirección de la imagen (https://…)` | `Image address (https://…)` |

## toolbar

| Key | es | en |
| --- | --- | --- |
| `harawi.toolbar.label` | `Formato` | `Formatting` |
| `harawi.toolbar.bold` | `Negrita` | `Bold` |
| `harawi.toolbar.italic` | `Cursiva` | `Italic` |
| `harawi.toolbar.strike` | `Tachado` | `Strikethrough` |
| `harawi.toolbar.code` | `Código` | `Code` |
| `harawi.toolbar.link` | `Enlace` | `Link` |
| `harawi.toolbar.h2` | `Título` | `Heading` |
| `harawi.toolbar.h3` | `Subtítulo` | `Subheading` |
| `harawi.toolbar.list` | `Lista` | `List` |
| `harawi.toolbar.orderedList` | `Lista numerada` | `Numbered list` |
| `harawi.toolbar.quote` | `Cita` | `Quote` |
| `harawi.toolbar.codeBlock` | `Bloque de código` | `Code block` |
| `harawi.toolbar.rule` | `Separador` | `Divider` |
| `harawi.toolbar.image` | `Imagen` | `Image` |
| `harawi.toolbar.undo` | `Deshacer` | `Undo` |
| `harawi.toolbar.redo` | `Rehacer` | `Redo` |
| `harawi.toolbar.insert` | `＋ Insertar` | `＋ Insert` |

## dialog

| Key | es | en |
| --- | --- | --- |
| `harawi.dialog.close` | `Cerrar` | `Close` |
| `harawi.dialog.pick` | `Elegir uno existente` | `Pick an existing one` |
| `harawi.dialog.create` | `Crear uno nuevo` | `Create a new one` |
| `harawi.dialog.search` | `Buscar…` | `Search…` |
| `harawi.dialog.noMatch` | `Nada coincide con la búsqueda.` | `Nothing matches your search.` |
| `harawi.dialog.none` | `Todavía no hay ninguno para elegir.` | `There is nothing to pick yet.` |
| `harawi.dialog.insert` | `` (label) => `Insertar: ${label}` `` | `` (label) => `Insert: ${label}` `` |
| `harawi.dialog.createTitle` | `` (label) => `Crear ${label}` `` | `` (label) => `Create ${label}` `` |

## card

| Key | es | en |
| --- | --- | --- |
| `harawi.card.missingKind` | `Este tipo de contenido ya no está instalado.` | `This kind of content is no longer installed.` |
| `harawi.card.unknownItem` | `Contenido que no está en tu lista` | `Content that is not in your list` |

## screen

| Key | es | en |
| --- | --- | --- |
| `harawi.screen.dirty` | `Cambios sin guardar…` | `Unsaved changes…` |
| `harawi.screen.saving` | `Guardando…` | `Saving…` |
| `harawi.screen.saveError` | `No se pudo guardar. Reintentando al seguir escribiendo.` | `Could not save. It will retry as you keep typing.` |
| `harawi.screen.back` | `← Volver` | `← Back` |
| `harawi.screen.title` | `Título` | `Title` |
| `harawi.screen.live` | `En vivo` | `Live` |
| `harawi.screen.connecting` | `Conectando…` | `Connecting…` |
| `harawi.screen.offline` | `Sin conexión` | `Offline` |
| `harawi.screen.editing` | `Personas editando` | `People editing` |
| `harawi.screen.preview` | `Vista previa` | `Preview` |
| `harawi.screen.reverted` | `Borrador restaurado. Recargá la página si hay otras personas editando.` | `Draft restored. Reload the page if other people are editing.` |
| `harawi.screen.publish` | `Publicar` | `Publish` |
| `harawi.screen.notPublished` | `Todavía no está publicado.` | `It is not published yet.` |
| `harawi.screen.notePlaceholder` | `Nota de la versión (opcional)` | `Version note (optional)` |
| `harawi.screen.unpublish` | `Despublicar` | `Unpublish` |
| `harawi.screen.viewPublished` | `Ver publicado` | `View published` |
| `harawi.screen.versions` | `Versiones` | `Versions` |
| `harawi.screen.noVersions` | `Cada vez que publiques se guarda una versión.` | `A version is saved every time you publish.` |
| `harawi.screen.publishedBadge` | `publicada` | `published` |
| `harawi.screen.restore` | `Restaurar` | `Restore` |
| `harawi.screen.saved` | `` (when) => `Guardado ${when}` `` | `` (when) => `Saved ${when}` `` |
| `harawi.screen.publishedVersion` | `` (number) => `Publicada la versión ${number}.` `` | `` (number) => `Version ${number} published.` `` |
| `harawi.screen.readersSee` | `` (number) => `Los lectores ven la versión ${number}. Publicar crea una versión nueva.` `` | `` (number) => `Readers see version ${number}. Publishing creates a new version.` `` |
| `harawi.screen.confirmRestore` | `` (number) => `¿Restaurar la v${number} como borrador? Se pierde el borrador actual.` `` | `` (number) => `Restore v${number} as the draft? The current draft will be lost.` `` |

## ui

| Key | es | en |
| --- | --- | --- |
| `harawi.ui.labelOne` | `Documento` | `Document` |
| `harawi.ui.labelMany` | `Documentos` | `Documents` |
| `harawi.ui.openEditor` | `Abrir el editor` | `Open the editor` |
| `harawi.ui.rename` | `Cambiar el título` | `Change the title` |
| `harawi.ui.delete` | `Eliminar` | `Delete` |

## columns

| Key | es | en |
| --- | --- | --- |
| `harawi.columns.title` | `Título` | `Title` |
| `harawi.columns.status` | `Estado` | `Status` |
| `harawi.columns.published` | `Publicado` | `Published` |
| `harawi.columns.draft` | `Borrador` | `Draft` |
| `harawi.columns.updated` | `Actualizado` | `Updated` |

## published

| Key | es | en |
| --- | --- | --- |
| `harawi.published.unavailable` | `Este documento no está disponible.` | `This document is not available.` |
