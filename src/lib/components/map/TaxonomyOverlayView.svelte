<script lang="ts">
	/**
	 * The standalone taxonomy browser.
	 *
	 * Opening a taxon is the list's job — `TaxonomyList` owns the scheda dialog, so this view and
	 * the region panel behave identically without either of them wiring it up. What is left here
	 * is the heading and which node the list shows as selected.
	 */
	import { buildTaxonomyTraitBadges, SHARED_TRAIT_BADGE_LEVELS } from '$lib/components/hierarchy';
	import { createGlobalTaxonomySource, TaxonomyBrowser } from '$lib/components/taxonomy-browser';
	import type { TaxonomyNodeNormalized } from '$lib/types/taxonomy';

	interface Props {
		class?: string;
		initialQuery?: string;
	}

	let { class: className = '', initialQuery = '' }: Props = $props();

	const taxonomySource = createGlobalTaxonomySource();

	let selectedNodeId = $state<string | undefined>(undefined);

	function isNodeClickable(node: TaxonomyNodeNormalized): boolean {
		return node.hasDistribution === true;
	}

	function handleNodeClick(node: TaxonomyNodeNormalized): void {
		selectedNodeId = node.id;
	}

	function getNodeBadges(node: TaxonomyNodeNormalized) {
		if (!SHARED_TRAIT_BADGE_LEVELS.includes(node.rank)) {
			return [];
		}

		return buildTaxonomyTraitBadges(node.traits, {
			idPrefix: `taxonomy:${node.path ?? node.id}`,
			showLifeformLabel: node.rank === 'species'
		});
	}
</script>

<div class="flex h-full w-full min-w-0 flex-col bg-white {className}">
	<div class="border-b border-slate-200 px-4 py-4 max-md:sr-only">
		<h2 class="text-xl font-semibold text-slate-900">Browse Taxonomy</h2>
		<p class="mt-1 text-sm text-slate-600">Select a taxon to view its geographic distribution.</p>
	</div>

	<div class="flex min-h-0 flex-1 flex-col overflow-hidden">
		<TaxonomyBrowser
			source={taxonomySource}
			onNodeSelect={handleNodeClick}
			{isNodeClickable}
			{selectedNodeId}
			{initialQuery}
			{getNodeBadges}
			class="h-full w-full"
		/>
	</div>
</div>
