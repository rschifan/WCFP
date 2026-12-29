<script lang="ts">
	/**
	 * The taxonomy on a phone: one full-width list per level, with a way back to the one above.
	 *
	 * The nested tree spends its width on indentation, and by the species level most of a phone's
	 * is gone. Here a tap replaces the list with the taxa inside, so every level has the whole
	 * screen. A search shows its matches as one ranked list instead of a pruned tree.
	 */
	import { tick, untrack } from 'svelte';
	import { ChevronLeft, ChevronRight, Globe } from '@lucide/svelte';
	import TaxonSchedaDialog from '#lib/components/taxon/TaxonSchedaDialog.svelte';
	import type { TaxonomyBrowserSource } from '#lib/types/taxonomy-browser';
	import type { TaxonomyNodeNormalized, TaxonomyTreeIndex } from '#lib/types/taxonomy';
	import { formatCount } from '#lib/utils/format';
	import { describeSpecies, rankMatches, sortLevel } from '#lib/utils/taxonomy/phone-list';

	interface Props {
		source: TaxonomyBrowserSource;
		/** The browse tree, or the search result while a search or filter is active. */
		data: TaxonomyTreeIndex;
		startFromId: string;
		searchActive: boolean;
		/** A search is on its way, so an empty list is not an answer yet. */
		searching: boolean;
		emptyMessage: string;
		searchText: string;
		/** Trait filters select species, so the groups they sit in are not results. */
		speciesOnly: boolean;
		/** Changes with every search; the list then starts again from its results. */
		searchKey: string;
	}

	let {
		source,
		data,
		startFromId,
		searchActive,
		searching,
		emptyMessage,
		searchText,
		speciesOnly,
		searchKey
	}: Props = $props();

	interface Level {
		/** Null for the list of families. */
		node: TaxonomyNodeNormalized | null;
		rows: TaxonomyNodeNormalized[] | null;
		error: boolean;
	}

	let mode = $state<'families' | 'classification'>('families');
	let families = $state<Level>({ node: null, rows: null, error: false });
	let levels = $state<Level[]>([]);
	let scrollTops: number[] = [];
	let listEl = $state<HTMLElement | null>(null);

	let openTaxon = $state<TaxonomyNodeNormalized | null>(null);
	let trigger = $state<HTMLElement | null>(null);

	async function load(level: Level) {
		const from = source;
		level.error = false;
		try {
			const payload = level.node
				? await from.loadChildren(level.node.id)
				: await from.loadFamilies!();
			// The region or its status changed meanwhile; that change reloads the level itself.
			if (from === source) level.rows = sortLevel(payload.nodes);
		} catch (error) {
			console.error('[taxonomy] Could not load the list:', error);
			if (from === source) level.error = true;
		}
	}

	let previousKey: string | undefined;
	$effect(() => {
		const { key, loadFamilies } = source;
		untrack(() => {
			// The same region under another status keeps the reader where they are.
			if (key === undefined || key !== previousKey) levels = [];
			previousKey = key;
			for (const level of levels) void load(level);
			if (loadFamilies) void load(families);
		});
	});

	$effect(() => {
		void searchKey;
		levels = [];
		scrollTops = [];
		untrack(() => listEl?.scrollTo(0, 0));
	});

	const choosesMode = $derived(Boolean(source.loadFamilies) && !searchActive);
	const topLevel = $derived.by((): Level => {
		if (searchActive) {
			return { node: null, rows: rankMatches(data, searchText, speciesOnly), error: false };
		}
		if (choosesMode && mode === 'families') return families;
		const start = data.nodesById.get(startFromId);
		const children = (start?.childrenIds ?? []).flatMap((id) => data.nodesById.get(id) ?? []);
		return { node: null, rows: sortLevel(children), error: false };
	});
	const level = $derived(levels.at(-1) ?? topLevel);
	const backLabel = $derived(
		levels.at(-2)?.node?.name ??
			(searchActive
				? 'Search results'
				: choosesMode && mode === 'classification'
					? 'Classification'
					: 'Families')
	);

	async function showList(scrollTop: number) {
		await tick();
		listEl?.scrollTo(0, scrollTop);
		// The row that was tapped is gone, and focus with it.
		listEl?.focus({ preventScroll: true });
	}

	function enter(node: TaxonomyNodeNormalized) {
		scrollTops[levels.length] = listEl?.scrollTop ?? 0;
		levels.push({ node, rows: null, error: false });
		void load(levels[levels.length - 1]);
		void showList(0);
	}

	function back() {
		levels.pop();
		void showList(scrollTops[levels.length] ?? 0);
	}

	function openRecord(node: TaxonomyNodeNormalized, row: HTMLElement) {
		trigger = row;
		openTaxon = node;
	}

	async function select(node: TaxonomyNodeNormalized, row: HTMLElement) {
		if (node.rank === 'species' || node.childCount === 0) {
			openRecord(node, row);
			return;
		}
		// A genus with a single species would be a list of one: open the species instead.
		if (node.rank === 'genus' && node.childCount === 1) {
			const from = source;
			const only = await from.loadChildren(node.id).catch(() => null);
			if (from !== source || !row.isConnected) return;
			if (only?.nodes.length === 1) {
				openRecord(only.nodes[0], row);
				return;
			}
		}
		enter(node);
	}

	/** The source files a few families under two orders; those need their order to tell them apart. */
	const repeatedFamilies = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to this derivation
		const seen = new Set<string>();
		return new Set(
			(families.rows ?? [])
				.map((row) => row.name)
				.filter((name) => seen.size === seen.add(name).size)
		);
	});

	function describeGroup(node: TaxonomyNodeNormalized): string | null {
		if (node.onlySpecies) return node.onlySpecies;
		if (!searchActive || levels.length > 0) {
			if (choosesMode && mode === 'classification' && node.rank !== 'genus') return node.rank;
			return level === families && repeatedFamilies.has(node.name)
				? `in ${node.parentId?.split('/').at(-1)}`
				: null;
		}
		const parent = node.parentId ? data.nodesById.get(node.parentId) : undefined;
		const named = parent && parent.rank !== 'root' ? ` in ${parent.name}` : '';
		return `${node.rank}${named}`;
	}
</script>

<div class="flex h-full flex-col overflow-hidden bg-white">
	{#if level.node}
		<div
			class="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-slate-50 {level.node
				.hasDistribution
				? ''
				: 'pr-4'}"
		>
			<button
				type="button"
				onclick={back}
				class="app-accent-text flex min-h-12 max-w-[45%] shrink-0 items-center gap-0.5 pr-2 pl-2 text-sm"
			>
				<ChevronLeft class="size-5 shrink-0" aria-hidden="true" />
				<span class="sr-only">Back to</span>
				<span class="truncate">{backLabel}</span>
			</button>
			<h2
				class="min-w-0 flex-1 truncate text-right text-base font-semibold text-slate-900 {level.node
					.rank === 'genus'
					? 'italic'
					: ''}"
			>
				{level.node.name}
			</h2>
			{#if level.rows}
				<span class="shrink-0 pl-1 text-sm text-slate-500 tabular-nums">
					{formatCount(
						level.rows.reduce((sum, row) => sum + (row.rank === 'species' ? 1 : row.count), 0)
					)}
				</span>
			{/if}
			{#if level.node.hasDistribution}
				<button
					type="button"
					onclick={(event) => level.node && openRecord(level.node, event.currentTarget)}
					class="flex size-12 shrink-0 items-center justify-center text-slate-600"
					aria-label="Map of {level.node.name}"
				>
					<Globe class="size-5" aria-hidden="true" />
				</button>
			{/if}
		</div>
	{:else if choosesMode}
		<div
			class="flex shrink-0 gap-1 border-b border-slate-200 bg-slate-50 p-1"
			role="group"
			aria-label="Browse by"
		>
			{#each [{ id: 'families', label: 'Families' }, { id: 'classification', label: 'Classification' }] as const as option (option.id)}
				<button
					type="button"
					aria-pressed={mode === option.id}
					onclick={() => {
						mode = option.id;
						void showList(0);
					}}
					class="min-h-11 flex-1 rounded-md text-sm font-medium {mode === option.id
						? 'bg-white text-slate-900 shadow-sm'
						: 'text-slate-600'}"
				>
					{option.label}
				</button>
			{/each}
		</div>
	{/if}

	<div
		bind:this={listEl}
		tabindex="-1"
		class="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4 outline-none"
	>
		{#if level.error}
			<div class="flex flex-col items-center gap-3 px-6 py-10 text-center text-sm" role="alert">
				<p class="text-slate-700">Could not load this list.</p>
				<button type="button" class="btn min-h-11 preset-tonal" onclick={() => load(level)}>
					Try again
				</button>
			</div>
		{:else if !level.rows || (level.rows.length === 0 && levels.length === 0 && searching)}
			<p class="px-4 py-10 text-center text-sm text-slate-500" role="status">Loading…</p>
		{:else if level.rows.length === 0}
			<p class="px-4 py-10 text-center text-sm text-slate-500" role="status">{emptyMessage}</p>
		{:else}
			<ul class="divide-y divide-slate-100" aria-label={level.node?.name ?? 'Taxa'}>
				{#each level.rows as node (node.id)}
					{const detail = $derived(
						node.rank === 'species' ? describeSpecies(node) : describeGroup(node)
					)}
					<li>
						<button
							type="button"
							onclick={(event) => select(node, event.currentTarget)}
							class="flex min-h-12 w-full items-center gap-3 px-4 py-1.5 text-left active:bg-slate-100"
						>
							<span class="min-w-0 flex-1">
								<span class="block truncate text-base leading-6 text-slate-900">
									<span
										class={node.rank === 'species' || node.rank === 'genus'
											? 'italic'
											: 'font-medium'}
									>
										{node.name}
									</span>
									{#if node.authors}
										<span class="ml-1 text-xs text-slate-500">{node.authors}</span>
									{/if}
								</span>
								{#if detail}
									<span
										class="block truncate text-xs leading-5 text-slate-500 {node.onlySpecies
											? 'italic'
											: 'first-letter:uppercase'}"
									>
										{detail}
									</span>
								{/if}
							</span>
							{#if node.rank !== 'species'}
								<span class="shrink-0 text-sm text-slate-600 tabular-nums">
									{formatCount(node.count)}
									<span class="sr-only">{node.count === 1 ? 'taxon' : 'taxa'}</span>
								</span>
							{/if}
							<ChevronRight class="size-4 shrink-0 text-slate-400" aria-hidden="true" />
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<TaxonSchedaDialog taxon={openTaxon} returnFocusTo={trigger} onClose={() => (openTaxon = null)} />
</div>
