<script lang="ts">
	import { onDestroy } from 'svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { base } from '#lib/utils/base';
	import { fromStore } from 'svelte/store';
	import type { FeatureCollection } from 'geojson';
	import TopBar from '#lib/components/layout/TopBar.svelte';
	import Footer from '#lib/components/layout/Footer.svelte';
	import {
		AreaList,
		ChoroplethMap,
		MapModeBar,
		RegionSearchBox,
		type MapMode
	} from '#lib/components/map';
	import {
		regionCodeOf,
		regionGeometryStore,
		type RegionFeatureCollection
	} from '#lib/stores/region-geometry';
	import { isPhone } from '#lib/utils/viewport';
	import { resetOccurrenceFilter, setOccurrenceFacets } from '#lib/stores/occurrence-filter';

	interface Props {
		data: { regionsGeoJSON: RegionFeatureCollection };
		children: import('svelte').Snippet;
	}

	let { data, children }: Props = $props();

	let previewRegion = $state<string | null>(null);
	const sharedRegionGeometry = fromStore(regionGeometryStore);
	const geoJSON = $derived(sharedRegionGeometry.current.geoJSON ?? data.regionsGeoJSON);

	// The selected region is derived from the URL: /map -> none, /map/WAU -> "WAU".
	const selectedRegion = $derived((page.params.region as string | undefined) ?? null);

	function handleSelectRegion(code: string) {
		previewRegion = null;
		goto(resolve('/map/[region]', { region: code }), { reset: false });
	}

	function handlePreviewRegion(code: string | null) {
		previewRegion = code;
	}

	// ── What the map is coloured by ─────────────────────────────────────────────
	// Map-level and independent of the region panel: this bar changes the world view, while the
	// filters in the panel narrow that region's list. Keeping them separate means neither
	// control silently reaches into the other's territory.
	let mapMode = $state<MapMode>('all');
	/**
	 * The mode the map is painted in. It trails `mapMode` while a status is loading, so the legend
	 * never names a status over counts that belong to the previous one.
	 */
	let paintedMode = $state<MapMode>('all');
	let statusCounts = $state<Map<string, number>>(new Map());
	let loadingCounts = $state(false);

	const legendSubtitle = $derived(
		paintedMode === 'pct'
			? '% of accepted flora'
			: paintedMode === 'all'
				? 'Food plant taxa'
				: `Food plant taxa — ${paintedMode}`
	);

	const formatValue = $derived(
		paintedMode === 'pct'
			? (v: number) => `${v.toFixed(1)}%`
			: // counts are integers — the midpoint of an odd span is not
				(v: number) => Math.round(v).toLocaleString('en-US')
	);

	/**
	 * Values the choropleth paints. Unfiltered counts already travel inside the GeoJSON, so the
	 * default costs no request; a status is a small overlay fetched on demand, and the flora
	 * share is read straight off the features.
	 */
	const distributionData = $derived.by<Map<string, number> | null>(() => {
		if (paintedMode === 'pct') {
			// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to this derivation
			const out = new Map<string, number>();
			for (const feature of geoJSON?.features ?? []) {
				const code = regionCodeOf(feature.properties);
				const pct = feature.properties?.pct_of_flora;
				if (code && typeof pct === 'number') out.set(code, pct);
			}
			return out;
		}
		return paintedMode === 'all' ? null : statusCounts;
	});

	// Per-region counts for the selected status.
	$effect(() => {
		const mode = mapMode;
		if (mode === 'all' || mode === 'pct') {
			paintedMode = mode;
			loadingCounts = false;
			return;
		}

		const controller = new AbortController();
		loadingCounts = true;
		fetch(`${base}/api/v1/regions/counts?status=${mode}`, { signal: controller.signal })
			.then((r) => {
				if (!r.ok) throw new Error(`HTTP ${r.status}`);
				return r.json();
			})
			.then((payload: { data: { code: string; count: number }[] }) => {
				statusCounts = new Map(payload.data.map((row) => [row.code, row.count]));
				paintedMode = mode;
			})
			.catch((err) => {
				if (err?.name === 'AbortError') return;
				// Fall back to the unfiltered view rather than showing an empty map.
				console.error('[map] occurrence counts failed:', err);
				mapMode = 'all';
			})
			.finally(() => {
				// A superseded request must not clear the flag its successor has just set.
				if (!controller.signal.aborted) loadingCounts = false;
			});

		return () => controller.abort();
	});

	// Facet counts for the panel's list filter, scoped to the selected region.
	$effect(() => {
		const region = selectedRegion;
		// The status and its counts belong to one region. Carried to the next, a status that region
		// has no records for would empty the list and hide the control that could undo it.
		resetOccurrenceFilter();
		if (!region) {
			return;
		}

		const controller = new AbortController();
		fetch(`${base}/api/v1/regions/facets?region=${encodeURIComponent(region)}`, {
			signal: controller.signal
		})
			.then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
			.then((payload) => setOccurrenceFacets(payload.data))
			.catch((err) => {
				if (err?.name !== 'AbortError') console.error('[map] facets failed:', err);
			});

		return () => controller.abort();
	});

	// Leaving the map: the global taxonomy page shares the filter bar and must not inherit a
	// region's status or counts.
	onDestroy(resetOccurrenceFilter);
</script>

<div class="flex h-dvh w-screen flex-col overflow-hidden">
	<header class="shrink-0">
		<TopBar title="Food plants worldwide" />
	</header>

	<section class="shrink-0 border-b border-slate-200 bg-white px-6 py-4 max-md:px-3 max-md:py-1.5">
		<div class="flex flex-wrap items-center justify-between gap-4">
			<div class="min-w-0 max-md:sr-only">
				<h1 class="truncate text-xl font-semibold text-slate-900">Food plants worldwide</h1>
				<p class="mt-0.5 text-sm text-slate-500">
					Distribution of edible plant taxa across {geoJSON?.features.length ?? 367} botanical regions.
				</p>
			</div>
			<RegionSearchBox onSelectRegion={handleSelectRegion} onPreviewRegion={handlePreviewRegion} />
		</div>
	</section>

	<main
		class="relative flex min-h-0 flex-1 overflow-hidden bg-slate-100 md:flex-row-reverse max-md:flex-col max-md:landscape:flex-row"
	>
		<!-- The bar belongs to the map, so it spans the map column only — not the panel beside it. -->
		<div
			class="flex h-full min-w-0 flex-1 flex-col max-md:h-auto max-md:flex-none max-md:landscape:w-1/2 max-md:landscape:overflow-y-auto max-md:landscape:bg-white"
		>
			<MapModeBar value={mapMode} onChange={(next) => (mapMode = next)} loading={loadingCounts} />
			<div class="relative min-h-0 flex-1 max-md:flex-none">
				{#if geoJSON}
					<ChoroplethMap
						geoJSON={geoJSON as FeatureCollection}
						{distributionData}
						{selectedRegion}
						{previewRegion}
						onRegionClick={handleSelectRegion}
						legendTitle={paintedMode === 'pct' ? 'Share' : 'Count'}
						{legendSubtitle}
						{formatValue}
						valueLabel={paintedMode === 'pct' ? 'Share of flora' : 'Taxa'}
						zeroIsData={paintedMode === 'pct'}
						classification={paintedMode === 'pct' ? 'quantile' : 'continuous'}
						legendPosition="bottom-left"
						focusSelected={isPhone.current}
					/>
				{/if}
			</div>
		</div>

		{#if isPhone.current && geoJSON && !selectedRegion}
			<AreaList
				{geoJSON}
				{distributionData}
				{formatValue}
				label={paintedMode === 'pct' ? 'Share of flora' : 'Taxa'}
			/>
		{/if}

		{@render children()}
	</main>

	<div class="shrink-0 max-md:hidden">
		<Footer />
	</div>
</div>
