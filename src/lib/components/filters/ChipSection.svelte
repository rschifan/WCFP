<script lang="ts">
	import type { MultiChipSectionModel, ToggleChipSectionModel } from '$lib/types/filters';
	import FilterChipButton from './FilterChipButton.svelte';

	interface Props {
		section: ToggleChipSectionModel | MultiChipSectionModel;
	}

	let { section }: Props = $props();
</script>

<div>
	<span class="text-[11px] font-semibold tracking-wide text-slate-500 uppercase max-md:text-xs"
		>{section.title}</span
	>
	<div class="mt-1.5 flex flex-wrap gap-1 max-md:gap-2">
		{#each section.options as option (option.id)}
			<FilterChipButton {option} onClick={() => section.onToggle(option.id)} />
		{/each}
	</div>
</div>
