<script lang="ts">
	import { Dialog, Portal } from '@skeletonlabs/skeleton-svelte';
	import { slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { Search, Filter, X, ChevronDown, LoaderCircle, CircleAlert } from '@lucide/svelte';
	import type { FilterBarModel } from '#lib/types/filters';
	import { formatCount } from '#lib/utils/format';
	import { isPhone } from '#lib/utils/viewport';
	import ActiveFilterChips from './ActiveFilterChips.svelte';
	import FilterSection from './FilterSection.svelte';

	interface Props {
		model: FilterBarModel;
	}

	let { model }: Props = $props();

	let filtersExpanded = $state(false);
	const inlineSections = $derived(model.sections.filter((section) => !section.phoneOnly));
	const clearSearch = $derived(model.onClearSearch ?? (() => model.onSearchChange('')));
</script>

<div class="flex min-h-0 flex-col overflow-hidden">
	<!-- Search and the filter toggle share one row: as two stacked bands they cost 106px of a
	     667px panel before a single taxon is listed. -->
	<div class="flex items-center gap-2 px-3 py-2">
		<div class="relative min-w-0 flex-1">
			<Search class="absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
			<input
				type="text"
				value={model.searchQuery}
				oninput={(event) => model.onSearchChange(event.currentTarget.value)}
				placeholder={model.searchPlaceholder}
				aria-label={model.searchPlaceholder}
				class="app-input-accent w-full rounded-sm border border-slate-200 bg-slate-50 py-1.5 pr-8 pl-8 text-sm text-black placeholder:text-slate-400 max-md:min-h-11 max-md:pr-12 max-md:text-[16px]"
			/>
			<div class="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1 max-md:right-0">
				{#if model.searchStatus === 'loading'}
					<span class="text-slate-400" aria-label="Searching">
						<LoaderCircle class="h-4 w-4 animate-spin" />
					</span>
				{/if}
				{#if model.searchQuery}
					<button
						type="button"
						onclick={clearSearch}
						class="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 max-md:flex max-md:size-11 max-md:items-center max-md:justify-center"
						aria-label="Clear search"
					>
						<X class="h-4 w-4" />
					</button>
				{/if}
			</div>
		</div>

		<button
			type="button"
			onclick={() => (filtersExpanded = !filtersExpanded)}
			aria-expanded={filtersExpanded}
			class="flex shrink-0 items-center gap-1 rounded-sm border px-2 py-1.5 text-xs font-medium transition-colors max-md:min-h-11 max-md:px-3 max-md:text-sm {filtersExpanded ||
			model.activeFilterCount > 0
				? 'border-slate-300 bg-slate-100 text-slate-900'
				: 'border-slate-200 text-slate-600 hover:bg-slate-50'}"
		>
			<Filter class="h-3.5 w-3.5" />
			Filters
			{#if model.activeFilterCount > 0}
				<span class="app-accent-badge rounded-full px-1.5 text-[11px] font-semibold max-md:text-xs">
					{model.activeFilterCount}
				</span>
			{/if}
			<ChevronDown
				class="h-3.5 w-3.5 text-slate-400 transition-transform duration-200 max-md:hidden {filtersExpanded
					? 'rotate-180'
					: ''}"
			/>
		</button>

		{#if model.activeFilterCount > 0 && model.onClearAll}
			<button
				type="button"
				onclick={model.onClearAll}
				class="shrink-0 rounded px-1.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 max-md:hidden"
			>
				Clear
			</button>
		{/if}
	</div>

	{#if model.searchStatus === 'error' && model.searchError}
		<div
			class="mx-3 mb-2 flex items-start gap-2 rounded-sm border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-800"
		>
			<CircleAlert class="mt-0.5 h-3.5 w-3.5 shrink-0" />
			<span>{model.searchError}</span>
		</div>
	{/if}

	{#if !filtersExpanded && model.activeFilterChips && model.activeFilterChips.length > 0}
		<ActiveFilterChips chips={model.activeFilterChips} />
	{/if}

	{#if !isPhone.current && filtersExpanded && inlineSections.length > 0}
		<div
			class="min-h-0 flex-1 space-y-3 overflow-y-auto border-t border-slate-100 px-3 py-2.5"
			transition:slide={{ duration: prefersReducedMotion.current ? 0 : 200, easing: cubicOut }}
		>
			{#each inlineSections as section (section.id)}
				<FilterSection {section} />
			{/each}
		</div>
	{/if}
</div>

<!-- On a phone the filters take the whole screen: inline they left room for two or three taxa. -->
<Dialog
	open={isPhone.current && filtersExpanded}
	onOpenChange={(details) => (filtersExpanded = details.open)}
>
	<Portal>
		<Dialog.Positioner class="fixed inset-0 z-50">
			<Dialog.Content class="flex h-dvh w-full flex-col bg-white">
				<header
					class="flex shrink-0 items-center justify-between border-b border-slate-200 pr-1 pl-4"
				>
					<Dialog.Title class="text-lg font-semibold text-slate-900">Filters</Dialog.Title>
					<div class="flex items-center">
						{#if model.onClearAll}
							<button
								type="button"
								onclick={model.onClearAll}
								class="min-h-12 px-3 text-sm font-medium text-slate-600"
							>
								Clear all
							</button>
						{/if}
						<Dialog.CloseTrigger
							class="flex size-12 items-center justify-center text-slate-600"
							aria-label="Close filters"
						>
							<X class="size-5" />
						</Dialog.CloseTrigger>
					</div>
				</header>
				<div class="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4">
					{#each model.sections as section (section.id)}
						<FilterSection {section} />
					{/each}
				</div>
				<div class="shrink-0 border-t border-slate-200 p-3">
					<Dialog.CloseTrigger class="app-accent-button btn min-h-12 w-full text-base">
						{typeof model.resultCount === 'number'
							? `Show ${formatCount(model.resultCount)} ${model.resultCount === 1 ? 'taxon' : 'taxa'}`
							: 'Show taxa'}
					</Dialog.CloseTrigger>
				</div>
			</Dialog.Content>
		</Dialog.Positioner>
	</Portal>
</Dialog>
