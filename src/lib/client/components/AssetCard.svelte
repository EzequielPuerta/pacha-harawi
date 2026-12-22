<script lang="ts">
	import type { HarawiT } from '../../messages/index.js';

	let {
		item,
		label,
		missing = false,
		t
	}: {
		/** What the picker lists for it, when the person may see it. */
		item?: { id: string; title: string; description?: string };
		/** The kind's name for people. */
		label: string;
		/** Whether it is a kind nobody declares any more. */
		missing?: boolean;
		/** harawi's messages: this card is mounted by the editor outside the component tree, so it does not find them itself. */
		t: HarawiT;
	} = $props();
</script>

<div
	class="border-base-300 bg-base-200/50 flex items-center gap-3 rounded-lg border p-3 font-sans text-sm"
>
	<span class="badge badge-neutral badge-sm">{label}</span>
	{#if missing}
		<span class="text-error">{t('card.missingKind')}</span>
	{:else}
		<span class="font-medium">{item?.title ?? t('card.unknownItem')}</span>
		{#if item?.description}<span class="text-base-content/60 text-xs">{item.description}</span>{/if}
	{/if}
</div>
