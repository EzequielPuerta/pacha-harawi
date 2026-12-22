<script lang="ts">
	import { useMessages } from '@pacha-cms/core/client';
	import { harawiMessages } from '../../messages/index.js';
	import { GenericCRUD, defaultIconSet, getIconSet } from 'viracocha';
	import type { CustomAction, InterfaceMetadata } from 'viracocha';
	import { documentMetadata } from '../meta.js';
	import type { DocumentRow } from '../meta.js';

	let {
		data,
		form = null,
		meta,
		icon,
		labelOne,
		labelMany,
		editorHref = (id: string) => `/app/documents/${id}`
	}: {
		/** What `harawi.routes.documents.load` returned. */
		/** An array is the list; with `?id=`, the one document being renamed. */
		data: { documents?: DocumentRow[] | DocumentRow };
		form?: { error?: string } | null;
		/** Replaces the default fields. Start from `documentMetadata()` and change what you need. */
		meta?: InterfaceMetadata<DocumentRow>;
		icon?: unknown;
		/** @default the "Document" of the language */
		labelOne?: string;
		/** @default the "Documents" of the language */
		labelMany?: string;
		editorHref?: (id: string) => string;
	} = $props();

	const t = useMessages(harawiMessages);

	// A document is written in the editor, a screen of its own, so the row's action opens it.
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- viracocha asks for the row type of its own table
	const open: CustomAction<any> = {
		label: t('ui.openEditor'),
		icon: (getIconSet() ?? defaultIconSet).edit,
		href: (doc) => editorHref(doc.id)
	};
</script>

<GenericCRUD
	labelOne={labelOne ?? t('ui.labelOne')}
	labelMany={labelMany ?? t('ui.labelMany')}
	{icon}
	{form}
	meta={meta ?? documentMetadata(t)}
	{data}
	idKey="id"
	dataKey="documents"
	creation={{ endpoint: '?/create', continue: { enabled: false } }}
	read={{ enabled: false }}
	update={{ endpoint: '?/update', label: t('ui.rename') }}
	deletion={{ endpoint: '?/delete', confirm: true, label: t('ui.delete') }}
	actions={{ custom: [open] }}
/>
