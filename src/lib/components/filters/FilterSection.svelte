<script lang="ts">
	import type { FilterSectionModel } from '$lib/types/filters';
	import ChipSection from './ChipSection.svelte';
	import MultiSelectSection from './MultiSelectSection.svelte';

	interface Props {
		section: FilterSectionModel;
	}

	let { section }: Props = $props();
</script>

{#if section.kind === 'multi-select'}
	<MultiSelectSection {section} />
{:else}
	<ChipSection {section} />
{/if}
