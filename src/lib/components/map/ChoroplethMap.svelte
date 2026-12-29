<script lang="ts">
	import { regionCodeOf, regionNameOf } from '#lib/stores/region-geometry';
	import type { FeatureCollection, GeoJsonProperties, Feature } from 'geojson';
	import { geoPath } from 'd3-geo';
	import { fitWorld } from '#lib/map/projection';
	import { zoom as d3zoom, zoomIdentity, zoomTransform } from 'd3-zoom';
	import { select } from 'd3-selection';
	import Legend from '../Legend.svelte';
	import { APP_MAP_PALETTE } from '#lib/constants/palette';
	import {
		classColors,
		classFillColor,
		computeFillColor,
		computeQuantileBreaks,
		computeRange,
		type ValueRange
	} from '#lib/map/color-scale';

	// ---------------------------------------------------------------------------
	// Types
	// ---------------------------------------------------------------------------

	interface TooltipState {
		x: number;
		y: number;
		name: string;
		count: number | null;
		hasData: boolean;
	}

	interface ProjectedFeature {
		code: string | null;
		name: string;
		count: number | null;
		hasData: boolean;
		d: string;
		centroid: [number, number];
	}

	interface MapFeatureProperties extends Record<string, unknown> {
		LEVEL3_COD?: string;
		LEVEL3_NAM?: string;
		area?: string;
		unique_count?: number | null;
		has_data?: boolean;
	}

	interface EnrichedResult {
		geoJSON: FeatureCollection;
		range: ValueRange;
		/** Every value that counts as data, for classifications that need the distribution. */
		values: number[];
		missingCodes: string[];
	}

	interface Props {
		geoJSON: FeatureCollection;
		/**
		 * The value per region code, or null to paint the counts embedded in the features. An
		 * empty map is data too — every region then reads as having none.
		 * Replace the Map reference (don't mutate in-place) to trigger reactivity.
		 */
		distributionData: Map<string, number> | null;
		selectedRegion?: string | null;
		/** External hover preview — renders a hover border without pointer interaction. */
		previewRegion?: string | null;
		onRegionClick?: (regionCode: string) => void;
		/** Noun for the measured value, used in the tooltip and aria labels. */
		valueLabel?: string;
		/** Formats the value for tooltip and legend ticks — percentages are not integers. */
		formatValue?: (value: number) => string;
		/** True when zero is a real reading rather than an absence (ratios, not counts). */
		zeroIsData?: boolean;
		/**
		 * `continuous` stretches the ramp linearly between the extremes. `quantile` splits the
		 * areas into equal-count classes instead — the standard choice for a skewed distribution,
		 * where a linear ramp would spend its dark end on a handful of outliers.
		 */
		classification?: 'continuous' | 'quantile';
		legendTitle?: string;
		legendSubtitle?: string;
		legendPosition?: 'top' | 'bottom' | 'bottom-left';
		/** Frame the selected region instead of the world, for a map too small to show both. */
		focusSelected?: boolean;
	}

	// ---------------------------------------------------------------------------
	// Constants
	// ---------------------------------------------------------------------------

	const PADDING = 20;
	const LABEL_ZOOM_THRESHOLD = 4;
	/** Number of classes when `classification` is `quantile`. */
	const CLASS_COUNT = 5;
	/** Closer than this and nothing around a small region says where it is. */
	const FOCUS_MAX_ZOOM = 6;
	const SELECTED_FILL_OPACITY = 0.3;
	const SELECTED_STROKE_WIDTH = 3;
	const TOOLTIP_OFFSET = 10;

	// ---------------------------------------------------------------------------
	// Pure utility functions
	// ---------------------------------------------------------------------------

	function toProps(raw?: GeoJsonProperties | null): MapFeatureProperties {
		return (raw && typeof raw === 'object' ? raw : {}) as MapFeatureProperties;
	}

	// ---------------------------------------------------------------------------
	// Props
	// ---------------------------------------------------------------------------

	let {
		geoJSON,
		distributionData,
		selectedRegion = null,
		previewRegion = null,
		onRegionClick,
		legendTitle = 'Count',
		legendSubtitle,
		legendPosition = 'bottom',
		valueLabel = 'Count',
		formatValue = (v: number) => v.toLocaleString(),
		zeroIsData = false,
		classification = 'continuous',
		focusSelected = false
	}: Props = $props();

	// ---------------------------------------------------------------------------
	// State
	// ---------------------------------------------------------------------------

	let containerEl = $state<HTMLDivElement | null>(null);
	let svgEl = $state<SVGSVGElement | null>(null);
	// innerG: d3 sets its `transform` attribute directly — never goes through Svelte
	// Both managed directly by d3 — never go through Svelte's reactive system
	let innerG: SVGGElement | null = null;
	let labelsG: SVGGElement | null = null;
	let width = $state(800);
	let height = $state(500);
	let hoveredCode = $state<string | null>(null);
	const effectiveHovered = $derived(previewRegion ?? hoveredCode);
	let tooltip = $state<TooltipState | null>(null);
	// Hidden until the first auto-fit completes so we never show the default 800×500 flash
	let mapReady = $state(false);

	// ---------------------------------------------------------------------------
	// Derived colours
	// ---------------------------------------------------------------------------

	const palette = APP_MAP_PALETTE;
	const rampColors = { low: palette.low, mid: palette.mid, high: palette.high };

	// ---------------------------------------------------------------------------
	// Single-pass enrichment
	// ---------------------------------------------------------------------------

	const enriched = $derived.by((): EnrichedResult => {
		const EMPTY: EnrichedResult = {
			geoJSON: { type: 'FeatureCollection', features: [] },
			range: { min: 0, max: 0, mid: 0 },
			values: [],
			missingCodes: []
		};

		if (!geoJSON) return EMPTY;

		const overlay = distributionData;
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to this derivation
		const knownCodes = new Set<string>();
		const counts: number[] = [];

		const features = geoJSON.features.map((feature) => {
			const p = toProps(feature.properties);
			const regionName = regionNameOf(p);
			const regionCode = regionCodeOf(p);

			if (regionCode) knownCodes.add(regionCode);

			let rawCount: number | undefined;
			if (overlay) {
				rawCount = regionCode ? overlay.get(regionCode) : undefined;
			} else {
				const preCount = p.unique_count;
				const usable = typeof preCount === 'number' && (zeroIsData ? preCount >= 0 : preCount > 0);
				rawCount = usable ? (preCount as number) : undefined;
			}
			const hasData = typeof rawCount === 'number' && (zeroIsData ? rawCount >= 0 : rawCount > 0);
			if (hasData) counts.push(rawCount as number);

			return {
				...feature,
				properties: {
					...p,
					unique_count: hasData ? rawCount : null,
					has_data: hasData,
					LEVEL3_NAM: regionName
				}
			};
		});

		const missingCodes = overlay ? [...overlay.keys()].filter((c) => !knownCodes.has(c)) : [];

		const range = computeRange(counts, zeroIsData);
		const values = counts.slice();

		return { geoJSON: { type: 'FeatureCollection', features }, range, values, missingCodes };
	});

	const countRange = $derived(enriched.range);

	// Quantile classification, computed once per data change rather than per polygon.
	const classBreaks = $derived(
		classification === 'quantile'
			? computeQuantileBreaks(enriched.values, CLASS_COUNT, zeroIsData)
			: []
	);
	const classPalette = $derived(
		classification === 'quantile' ? classColors(rampColors, CLASS_COUNT) : []
	);

	// ---------------------------------------------------------------------------
	// Warning for unmatched distribution codes
	// ---------------------------------------------------------------------------

	let _lastMissingSignature = '';
	$effect(() => {
		const sig = enriched.missingCodes.slice().sort().join(',');
		if (sig && sig !== _lastMissingSignature) {
			console.warn(
				'[ChoroplethMap] Distribution codes missing from GeoJSON:',
				enriched.missingCodes
			);
		}
		_lastMissingSignature = sig;
	});

	// ---------------------------------------------------------------------------
	// Projection + projected features (recomputed on resize or data change)
	// ---------------------------------------------------------------------------

	const computed = $derived.by(() => {
		const fc = enriched.geoJSON;
		const w = Math.max(width, PADDING * 2 + 1);
		const h = Math.max(height, PADDING * 2 + 1);

		// The world map always frames the whole sphere, so the graticule stays put as the reader
		// filters: fitting to whichever regions currently have data would shift the map underneath
		// them. Winkel Tripel here and in the distribution maps, from one shared definition.
		const proj = fitWorld({ width: w, height: h, padding: PADDING });
		const pg = geoPath(proj);

		const features: ProjectedFeature[] = fc.features.map((f: Feature) => {
			const props = f.properties ?? {};
			const code = regionCodeOf(props);
			const name = regionNameOf(props);
			const rawCount = props.unique_count;
			const count = typeof rawCount === 'number' ? rawCount : null;
			const hasData = Boolean(props.has_data);
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const centroid = pg.centroid(f as any) as [number, number];
			return {
				code,
				name,
				count: hasData ? count : null,
				hasData,
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				d: pg(f as any) ?? '',
				centroid
			};
		});

		return { features, pg };
	});

	const projectedFeatures = $derived(computed.features);

	// ---------------------------------------------------------------------------
	// d3-zoom setup
	// ---------------------------------------------------------------------------

	// At k=1 the Winkel Tripel projection already fills the viewport — never zoom below that.
	// Both DOM mutations go directly to the element — zero Svelte reactivity in the hot path.
	// translateExtent([[0,0],[w,h]]) locks the content to the viewport: at k=1 panning is
	// impossible; at k>1 the user can pan exactly as far as the map overflows the viewport.
	// No custom constrain — the standard d3 algorithm handles both constraints cleanly.
	const zoomBehavior = d3zoom<SVGSVGElement, unknown>()
		.scaleExtent([1, 20])
		.on('zoom', (event) => {
			if (innerG) innerG.setAttribute('transform', event.transform.toString());
			if (labelsG) labelsG.style.opacity = event.transform.k >= LABEL_ZOOM_THRESHOLD ? '1' : '0';
		});

	$effect(() => {
		if (!svgEl) return;
		const svgSel = select(svgEl);
		svgSel.call(zoomBehavior);

		// d3's default wheel handler centers the zoom on the cursor, which makes the map
		// drift sideways while zooming and then snap when k hits 1. Replace it with a handler
		// that always zooms toward the viewport center — zoom-out then tracks cleanly to
		// identity with no lateral movement and no snap.
		function onWheel(event: WheelEvent) {
			event.preventDefault();
			const t = zoomTransform(svgEl!);
			// Same delta formula as d3-zoom internally (supports pixels / lines / pages mode).
			const delta = -event.deltaY * (event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002);
			const k1 = Math.max(1, Math.min(20, t.k * Math.pow(2, delta)));
			if (k1 === t.k) return; // already at a scale extent boundary
			const ratio = k1 / t.k;
			const cx = width / 2;
			const cy = height / 2;
			// Scale centered on viewport center (not cursor position)
			let x1 = cx + (t.x - cx) * ratio;
			let y1 = cy + (t.y - cy) * ratio;
			// Clamp so no blank space outside content bounds
			x1 = Math.min(0, Math.max(x1, width * (1 - k1)));
			y1 = Math.min(0, Math.max(y1, height * (1 - k1)));
			svgSel.call(zoomBehavior.transform, zoomIdentity.translate(x1, y1).scale(k1));
		}

		// Remove d3's wheel.zoom listener and use ours instead.
		// Native addEventListener is required so { passive: false } can call preventDefault.
		svgSel.on('wheel.zoom', null);
		svgEl.addEventListener('wheel', onWheel, { passive: false });

		return () => {
			svgEl?.removeEventListener('wheel', onWheel);
			svgSel.on('.zoom', null);
		};
	});

	// Keep pan bounds in sync with the viewport.
	// At k=1 (world fills viewport) translateExtent === viewport → translate is clamped to (0,0)
	// and panning is impossible. At k>1 the map overflows the viewport and panning is allowed.
	$effect(() => {
		zoomBehavior
			.extent([
				[0, 0],
				[width, height]
			])
			.translateExtent([
				[0, 0],
				[width, height]
			]);
	});

	// ---------------------------------------------------------------------------
	// Auto-fit / focus to bounds of regions
	// ---------------------------------------------------------------------------

	/**
	 * Regions on the date line (Fiji, the Aleutians) have parts at both edges of the map, and a
	 * frame around all of them is the whole world. For those, the largest part stands for the rest.
	 */
	function mainPart(feature: Feature): Feature {
		const { pg } = computed;
		const { geometry } = feature;
		if (geometry?.type !== 'MultiPolygon') return feature;
		const [[x0], [x1]] = pg.bounds(feature);
		if (x1 - x0 < width / 2) return feature;

		const parts: Feature[] = (geometry.coordinates as unknown[]).map((coordinates) => ({
			type: 'Feature',
			properties: feature.properties,
			geometry: { type: 'Polygon', coordinates }
		}));
		return parts.reduce((a, b) => (pg.area(b) > pg.area(a) ? b : a));
	}

	/** Fit the viewport to the union of the given features' bounds. */
	function fitToFeatures(
		features: FeatureCollection['features'],
		padding = 0.9,
		maxScale = 20
	): boolean {
		if (!svgEl || features.length === 0) return false;
		const { pg } = computed;
		let x0 = Infinity,
			y0 = Infinity,
			x1 = -Infinity,
			y1 = -Infinity;
		for (const f of features) {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const b = pg.bounds(f as any);
			if (!isFinite(b[0][0])) continue;
			x0 = Math.min(x0, b[0][0]);
			y0 = Math.min(y0, b[0][1]);
			x1 = Math.max(x1, b[1][0]);
			y1 = Math.max(y1, b[1][1]);
		}
		if (!isFinite(x0) || x1 <= x0 || y1 <= y0 || width <= 0 || height <= 0) return false;
		const scale = Math.max(
			1,
			Math.min(maxScale, padding * Math.min(width / (x1 - x0), height / (y1 - y0)))
		);
		const tx = (width - scale * (x0 + x1)) / 2;
		const ty = (height - scale * (y0 + y1)) / 2;
		select(svgEl).call(zoomBehavior.transform, zoomIdentity.translate(tx, ty).scale(scale));
		if (labelsG) labelsG.style.opacity = scale >= LABEL_ZOOM_THRESHOLD ? '1' : '0';
		return true;
	}

	$effect(() => {
		if (!svgEl) return;
		// Fit to the whole geography, not to whichever features currently carry data. A filter
		// changes only the colouring, so refitting on the data-bearing subset made the map jump
		// a few pixels whenever the filtered set covered a different bounding box — switching to
		// "introduced" drops two areas, which was enough to shift the whole projection.
		const features = geoJSON.features;
		if (features.length === 0) {
			select(svgEl).call(zoomBehavior.transform, zoomIdentity);
			mapReady = true;
			return;
		}
		const focused =
			focusSelected && selectedRegion
				? features.filter((feature) => regionCodeOf(feature.properties) === selectedRegion)
				: [];
		if (!fitToFeatures(focused.map(mainPart), 0.5, FOCUS_MAX_ZOOM)) fitToFeatures(features);
		mapReady = true;
	});

	// ---------------------------------------------------------------------------
	// ResizeObserver
	// ---------------------------------------------------------------------------

	/**
	 * Re-project once the resize has settled, and cross-fade across it.
	 *
	 * The region panel animates its width over ~220ms, and the observer fires every frame of
	 * that. Each frame re-projects 368 features — around two megabytes of path data — which the
	 * browser cannot do at frame rate, so the re-fit arrived as a stutter and then a jump.
	 *
	 * Waiting for the resize to stop means one re-projection instead of a dozen. The map holds
	 * its old framing (clipped by the container) while the panel moves, then fades to the new
	 * one, which reads as a transition rather than a glitch. The first measurement is applied
	 * synchronously so the initial render is never wrong.
	 */
	const RESIZE_SETTLE_MS = 220;

	$effect(() => {
		if (!containerEl) return;

		// Read initial size synchronously so first render uses correct dimensions
		const rect = containerEl.getBoundingClientRect();
		if (rect.width > 0) width = rect.width;
		if (rect.height > 0) height = rect.height;

		let settleTimer: ReturnType<typeof setTimeout> | undefined;

		const ro = new ResizeObserver((entries) => {
			const r = entries[0].contentRect;
			if (r.width <= 0 || r.height <= 0) return;
			if (r.width === width && r.height === height) {
				// Back at the size already drawn: nothing to re-project, so drop the pending resize
				// and show the map again — no later change to width/height would do it.
				clearTimeout(settleTimer);
				mapReady = true;
				return;
			}

			// Fade out on the first frame of a resize, then re-project when it stops.
			mapReady = false;
			clearTimeout(settleTimer);
			settleTimer = setTimeout(() => {
				width = r.width;
				height = r.height;
			}, RESIZE_SETTLE_MS);
		});
		ro.observe(containerEl);

		return () => {
			clearTimeout(settleTimer);
			ro.disconnect();
		};
	});

	// ---------------------------------------------------------------------------
	// Tooltip
	// ---------------------------------------------------------------------------

	function showTooltip(event: MouseEvent, feature: ProjectedFeature) {
		if (!containerEl) return;
		const rect = containerEl.getBoundingClientRect();
		tooltip = {
			x: event.clientX - rect.left,
			y: event.clientY - rect.top,
			name: feature.name,
			count: feature.count,
			hasData: feature.hasData
		};
	}

	function hideTooltip() {
		tooltip = null;
	}

	// ---------------------------------------------------------------------------
	// Click
	// ---------------------------------------------------------------------------

	function handleClick(feature: ProjectedFeature) {
		if (!feature.hasData || !onRegionClick || !feature.code) return;
		onRegionClick(feature.code);
	}
</script>

<!-- The legend sits over the map; on phones, where it would hide a third of it, below. -->
<div
	class="relative h-full w-full transition-opacity duration-300 max-md:h-auto {mapReady
		? 'opacity-100'
		: 'opacity-0'}"
>
	<div
		class="relative h-full w-full overflow-hidden max-md:h-[min(62vw,40dvh)] max-md:landscape:h-[min(31vw,45dvh)]"
		bind:this={containerEl}
	>
		<svg
			bind:this={svgEl}
			{width}
			{height}
			role="img"
			aria-label="Choropleth map of botanical regions"
			class="block"
			onmouseleave={hideTooltip}
		>
			<rect {width} {height} fill="#ffffff" />

			<!--
			transform is set directly by d3-zoom on every scroll/drag frame,
			bypassing Svelte's reactive system for maximum fluidity.
		-->
			<g bind:this={innerG}>
				<!-- 1. Base fills + thin boundary strokes -->
				{#each projectedFeatures as feature (feature.code ?? feature.name)}
					{const isSelected = $derived(feature.code !== null && feature.code === selectedRegion)}
					<path
						d={feature.d}
						fill={classification === 'quantile'
							? classFillColor(feature.count, classBreaks, classPalette, palette.noData, zeroIsData)
							: computeFillColor(feature.count, countRange, rampColors, palette.noData, zeroIsData)}
						fill-opacity={classification === 'quantile'
							? isSelected
								? 0.7
								: 1
							: isSelected
								? 0.5
								: 0.7}
						stroke="#000000"
						stroke-width="0.5"
						vector-effect={focusSelected ? 'non-scaling-stroke' : undefined}
						stroke-opacity="0.3"
						stroke-linejoin="round"
						cursor={feature.hasData ? 'pointer' : 'default'}
						role={feature.hasData ? 'button' : undefined}
						aria-label={feature.hasData && feature.count !== null
							? `${feature.name}: ${formatValue(feature.count)}`
							: undefined}
						onmousemove={(event) => {
							if (!feature.hasData) return;
							hoveredCode = feature.code;
							showTooltip(event, feature);
						}}
						onmouseleave={() => {
							hoveredCode = null;
							// Moving on to a region with no data would otherwise leave this one's tooltip up.
							hideTooltip();
						}}
						onclick={() => handleClick(feature)}
					/>
				{/each}

				<!-- 2. Selected region — fill overlay + border, both on top of all base fills -->
				{#if selectedRegion}
					{const sf = $derived(
						projectedFeatures.find((f) => f.code === selectedRegion && f.hasData)
					)}
					{#if sf}
						<path
							d={sf.d}
							fill={palette.selectedFill}
							fill-opacity={SELECTED_FILL_OPACITY}
							stroke={palette.selected}
							stroke-width={SELECTED_STROKE_WIDTH}
							vector-effect={focusSelected ? 'non-scaling-stroke' : undefined}
							stroke-linejoin="round"
							pointer-events="none"
						/>
					{/if}
				{/if}

				<!-- 3. Hover border — skip when the hovered region is already selected -->
				{#if effectiveHovered && effectiveHovered !== selectedRegion}
					{const hf = $derived(projectedFeatures.find((f) => f.code === effectiveHovered))}
					{#if hf}
						<path
							d={hf.d}
							fill="none"
							stroke={palette.hover}
							stroke-width="2"
							vector-effect={focusSelected ? 'non-scaling-stroke' : undefined}
							stroke-linejoin="round"
							pointer-events="none"
						/>
					{/if}
				{/if}

				<!-- 4. Labels, except where the map is too small to fit them — always in the DOM, d3 toggles opacity directly to avoid DOM churn -->
				<g
					bind:this={labelsG}
					class={focusSelected ? 'hidden' : undefined}
					opacity="0"
					pointer-events="none"
					style="transition: opacity 0.2s;"
				>
					{#each projectedFeatures as feature (feature.code ?? feature.name)}
						{#if feature.hasData && isFinite(feature.centroid[0]) && isFinite(feature.centroid[1])}
							<text
								x={feature.centroid[0]}
								y={feature.centroid[1]}
								font-size="3"
								text-anchor="middle"
								dominant-baseline="central"
								fill="#1e293b"
								style="user-select: none;"
							>
								{feature.name}
							</text>
						{/if}
					{/each}
				</g>
			</g>
		</svg>

		{#if tooltip}
			<div
				class="pointer-events-none absolute z-20 rounded-lg bg-slate-900 px-3 py-2 text-white shadow-xl"
				style="left: {tooltip.x + TOOLTIP_OFFSET}px; top: {tooltip.y + TOOLTIP_OFFSET}px;"
			>
				<div class="text-sm font-semibold">{tooltip.name}</div>
				<div class="text-xs text-slate-300">
					{#if tooltip.hasData && tooltip.count !== null}
						{valueLabel}: <span class="font-medium text-white">{formatValue(tooltip.count)}</span>
					{:else}
						<span class="font-medium text-white">No data</span>
					{/if}
				</div>
			</div>
		{/if}
	</div>

	{#if countRange.max > 0 && !(focusSelected && selectedRegion)}
		<Legend
			min={countRange.min}
			mid={countRange.mid}
			max={countRange.max}
			title={legendTitle}
			subtitle={legendSubtitle}
			format={formatValue}
			position={legendPosition}
			colors={rampColors}
			steps={classification === 'quantile'
				? { breaks: classBreaks, palette: classPalette }
				: undefined}
		/>
	{/if}
</div>
