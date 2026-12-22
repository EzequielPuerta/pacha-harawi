import { AttributeType, formatDatetime } from 'viracocha';
import type { InterfaceMetadata } from 'viracocha';
import { defaultT } from '../messages/index.js';
import type { HarawiT } from '../messages/index.js';
import type { PublicDocument } from '../types.js';

/** A document as its screen lists it: its description, never its content. */
export type DocumentRow = Pick<
	PublicDocument,
	'id' | 'ownerId' | 'title' | 'publishedRevisionId' | 'createdAt' | 'updatedAt'
>;

/**
 * The columns and form fields of the documents screen, as viracocha metadata. A document starts with a title; the editor, a screen of its
 * own, writes the rest. Spread it and override or add entries. `t` is harawi's messages, from `useMessages(harawiMessages)`.
 */
export function documentMetadata(t: HarawiT = defaultT) {
	return {
		title: { label: t('columns.title'), type: AttributeType.text, required: true },
		publishedRevisionId: {
			label: t('columns.status'),
			type: AttributeType.text,
			excludedFromCreate: true,
			excludedFromUpdate: true,
			sortable: false,
			filterable: false,
			formatter: () => (value: unknown) => (value ? t('columns.published') : t('columns.draft'))
		},
		updatedAt: {
			label: t('columns.updated'),
			type: AttributeType.datetime,
			formatter: formatDatetime(),
			excludedFromCreate: true,
			excludedFromUpdate: true
		}
	} satisfies InterfaceMetadata<DocumentRow>;
}
