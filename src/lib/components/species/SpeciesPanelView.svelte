<script lang="ts">
	import { tick } from 'svelte';
	import { fade, fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { prefersReducedMotion } from 'svelte/motion';
	import { ChevronDown, ChevronUp, Inbox, X } from '@lucide/svelte';
	import { buildTaxonomyTraitBadges } from '#lib/components/hierarchy';
	import { TaxonomyBrowser } from '#lib/components/taxonomy-browser';
	import { formatCount } from '#lib/utils/format';
	import { isPhone } from '#lib/utils/viewport';
	import type { TaxonomyBrowserSource, TaxonomyBrowserSummary } from '#lib/types/taxonomy-browser';
	import type { TaxonomyNodeNormalized } from '#lib/types/taxonomy';
	import type { HierarchyEntryBadge } from '#lib/types/hierarchy';

	// On desktop (≥768px) the panel is a sidebar — grow its width so the map
	// reflows smoothly. On mobile it takes the space under the map — slide up + fade.
	// Svelte runs transitions through the Web Animations API, which the reduced-motion rule in
	// layout.css cannot reach, so the durations are zeroed here.
	function panelTransition(node: HTMLElement) {
		const still = prefersReducedMotion.current;
		const isDesktop =
			typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;
		if (isDesktop) {
			const width = node.getBoundingClientRect().width || 416;
			return {
				duration: still ? 0 : 220,
				easing: cubicOut,
				css: (t: number) =>
					`width: ${t * width}px; min-width: 0; overflow: hidden; opacity: ${0.6 + t * 0.4};`
			};
		}
		return fly(node, { y: 24, duration: still ? 0 : 200, easing: cubicOut });
	}

	interface Props {
		regionName: string | null;
		browserSource: TaxonomyBrowserSource | null;
		onClose?: () => void;
	}

	let { regionName, browserSource, onClose }: Props = $props();

	/** Phones only: the panel covers the map instead of sitting under it. */
	let expanded = $state(false);
	let swipeFrom = 0;

	let headingEl = $state<HTMLElement | null>(null);

	// On a phone the panel replaces the list its region was picked from, and focus with it.
	$effect(() => {
		if (!regionName || !isPhone.current) return;
		void tick().then(() => {
			if (document.activeElement === document.body) headingEl?.focus({ preventScroll: true });
		});
	});

	let browserSummary = $state<TaxonomyBrowserSummary>({
		totalSpeciesCount: 0,
		visibleSpeciesCount: 0,
		hasActiveQuery: false
	});

	const totalSpeciesCount = $derived(browserSummary.totalSpeciesCount);
	const visibleSpeciesCount = $derived(browserSummary.visibleSpeciesCount);

	function handleBrowserSummaryChange(summary: TaxonomyBrowserSummary) {
		browserSummary = summary;
	}

	function getNodeBadges(node: TaxonomyNodeNormalized): readonly HierarchyEntryBadge[] {
		if (node.rank !== 'species') {
			return [];
		}

		return buildTaxonomyTraitBadges(node.traits, {
			idPrefix: `region:${node.path ?? node.id}`,
			showLifeformLabel: true
		});
	}

	/**
	 * The same predicate the taxonomy browser uses, so the "N areas" action appears under
	 * identical conditions on both surfaces. Without it the tree defaults to unclickable and the
	 * region panel silently loses the distribution map.
	 */
	function isNodeClickable(node: TaxonomyNodeNormalized): boolean {
		return node.hasDistribution === true;
	}
</script>

{#snippet emptyState()}
	<div
		class="flex h-48 items-center justify-center px-6 text-center"
		transition:fade={{ duration: prefersReducedMotion.current ? 0 : 150 }}
	>
		<div>
			<div class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-slate-100">
				<Inbox class="h-8 w-8 text-slate-400" strokeWidth={1.5} />
			</div>
			<p class="mt-4 font-semibold text-slate-700">No species data available</p>
			<p class="mt-2 text-sm text-slate-500">Choose a region on the map to browse its species.</p>
		</div>
	</div>
{/snippet}

{#if regionName}
	<section
		class="flex min-h-0 flex-1 flex-col border-slate-200 bg-white md:relative md:h-full md:w-[26rem] md:max-w-[42vw] md:flex-none md:border-r max-md:border-t {expanded
			? 'max-md:absolute max-md:inset-0 max-md:z-20'
			: ''}"
		role="complementary"
		aria-label="Species panel"
		transition:panelTransition
	>
		<div class="shrink-0 border-b border-slate-200 bg-white">
			<!-- The map stays in view above the list, so another region is one tap away. The arrow, or
			     a swipe on this bar, trades the map for a full-height list and back. -->
			<div
				class="flex items-baseline justify-between gap-3 px-4 py-2.5 max-md:touch-none max-md:gap-0 max-md:py-0 max-md:pr-0"
				ontouchstart={(event) => (swipeFrom = event.touches[0].clientY)}
				ontouchend={(event) => {
					const moved = event.changedTouches[0].clientY - swipeFrom;
					if (Math.abs(moved) > 24) expanded = moved < 0;
				}}
			>
				<h2
					bind:this={headingEl}
					tabindex="-1"
					class="min-w-0 flex-1 truncate text-base font-semibold text-slate-900 outline-none max-md:self-center"
				>
					{regionName}
					{#if totalSpeciesCount > 0}
						<span class="ml-1 text-sm font-normal text-slate-500">
							{#if browserSummary.hasActiveQuery && visibleSpeciesCount !== totalSpeciesCount}
								· <span class="app-accent-text font-medium">
									{formatCount(visibleSpeciesCount)}
								</span>
								of {formatCount(totalSpeciesCount)} taxa
							{:else}
								· {formatCount(totalSpeciesCount)} taxa
							{/if}
						</span>
					{/if}
				</h2>

				<button
					type="button"
					onclick={() => (expanded = !expanded)}
					class="flex size-12 shrink-0 items-center justify-center text-slate-500 md:hidden"
					aria-label={expanded ? 'Show the map' : 'Expand the list'}
				>
					{#if expanded}
						<ChevronDown class="size-5" />
					{:else}
						<ChevronUp class="size-5" />
					{/if}
				</button>

				{#if onClose}
					<button
						type="button"
						onclick={onClose}
						class="-mr-1 shrink-0 self-center rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 max-md:mr-0 max-md:flex max-md:size-12 max-md:items-center max-md:justify-center"
						aria-label="Close panel"
					>
						<X class="h-4 w-4 max-md:size-5" />
					</button>
				{/if}
			</div>
		</div>

		<div class="flex min-h-0 flex-1 flex-col overflow-hidden">
			{#if browserSource}
				<TaxonomyBrowser
					source={browserSource}
					showStartNode={false}
					showGeographicFilter={false}
					searchPlaceholder="Search"
					emptyMessage="No matching taxonomy nodes found."
					{getNodeBadges}
					{isNodeClickable}
					onSummaryChange={handleBrowserSummaryChange}
				/>
			{:else}
				{@render emptyState()}
			{/if}
		</div>
	</section>
{/if}
