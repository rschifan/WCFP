<script lang="ts">
	import { formatCountMaxDigits } from '#lib/utils/format';

	type Position = 'top' | 'bottom' | 'bottom-left';

	interface LegendColors {
		low: string;
		mid: string;
		high: string;
	}

	interface Props {
		min: number;
		mid: number;
		max: number;
		title?: string;
		subtitle?: string;
		position?: Position;
		colors?: LegendColors;
		/** Overrides the compact integer formatting — a share is not a count. */
		format?: (value: number) => string;
		noDataColor?: string;
		/**
		 * Present when the map classifies rather than stretches a ramp: one swatch per class,
		 * labelled with the class boundaries. `breaks` holds the interior edges, so there is
		 * always one more colour than break.
		 */
		steps?: { breaks: readonly number[]; palette: readonly string[] };
		/**
		 * Present when the map encodes unordered categories rather than magnitude — a single
		 * species' occurrence status. Swatches carry their own labels and there is no scale, so
		 * `min`/`mid`/`max` are ignored.
		 */
		categories?: readonly { label: string; color: string }[];
		/** False when the swatches already say what the legend is; `title` still labels it for AT. */
		showTitle?: boolean;
	}

	let {
		min,
		mid,
		max,
		title = 'Legend',
		subtitle,
		position = 'top',
		colors = { low: '#e5f5e0', mid: '#a1d99b', high: '#31a354' },
		format,
		noDataColor,
		steps,
		categories,
		showTitle = true
	}: Props = $props();

	const subtitleId = $derived(
		`legend-subtitle-${
			title
				.toLowerCase()
				.trim()
				.replace(/[^a-z0-9]+/g, '-') || 'legend'
		}`
	);
	const positionClass = $derived(
		position === 'bottom-left'
			? 'bottom-4 left-4 max-md:static'
			: position === 'bottom'
				? 'bottom-2 max-md:static'
				: 'top-6'
	);
	const centerClass = $derived(
		position === 'bottom-left'
			? ''
			: position === 'bottom'
				? 'left-1/2 -translate-x-1/2 max-md:translate-x-0'
				: 'left-1/2 -translate-x-1/2'
	);
	const fmt = $derived((value: number) =>
		format ? format(value) : formatCountMaxDigits(value, 4)
	);
	const gradientStyle = $derived(
		`background: linear-gradient(to right, ${colors.low} 0%, ${colors.mid} 50%, ${colors.high} 100%);`
	);
</script>

<div
	class={`absolute ${centerClass} ${positionClass} z-10`}
	role="group"
	aria-label={title}
	aria-describedby={subtitle ? subtitleId : undefined}
>
	<div
		class="flex flex-col gap-2 rounded-xl bg-white px-3 py-3 shadow-xl sm:flex-row sm:items-center sm:gap-4 {position !==
		'top'
			? 'max-md:flex-col max-md:items-stretch max-md:gap-1.5 max-md:rounded-none max-md:px-4 max-md:py-2 max-md:shadow-none'
			: ''}"
	>
		<!-- Swatch legends label themselves, so the heading is dropped rather than repeated. -->
		{#if showTitle}
			<div class="min-w-0">
				<div class="text-sm font-semibold text-slate-800">{title}</div>
				{#if subtitle}
					<div class="text-xs text-slate-500" id={subtitleId}>{subtitle}</div>
				{/if}
			</div>
		{/if}

		<div class="flex flex-col gap-2">
			{#if categories}
				<!-- Unordered categories: swatch plus label, no scale to read along. -->
				<div class="flex flex-wrap items-center gap-x-4 gap-y-1.5">
					{#each categories as category (category.label)}
						<span class="flex items-center gap-2 text-xs text-slate-600">
							<span
								class="h-3 w-3 rounded-sm border border-slate-300"
								style={`background-color: ${category.color};`}
								aria-hidden="true"
							></span>
							<span>{category.label}</span>
						</span>
					{/each}
				</div>
			{:else if steps}
				<!-- Equal-count classes: the swatches are the scale, so no gradient and no midpoint. -->
				<div class="flex w-80 max-w-[calc(100vw-3.5rem)]">
					{#each steps.palette as color, index (index)}
						<div class="h-2 flex-1" style={`background-color: ${color};`}></div>
					{/each}
				</div>
				<div class="flex w-80 max-w-[calc(100vw-3.5rem)] text-[10px] text-slate-600 max-md:text-xs">
					<!-- One cell per swatch, each labelled with its own upper bound, so every number sits
					     under the edge it names; the minimum hangs off the left edge of the first. -->
					{#each [...steps.breaks, max] as value, index (index)}
						<span class="relative flex-1 text-right tabular-nums">
							{#if index === 0}<span class="absolute left-0">{fmt(min)}</span>{/if}
							{fmt(value)}
						</span>
					{/each}
				</div>
			{:else}
				<div class="relative">
					<div
						class="h-2 w-60 {position === 'top' ? '' : 'max-md:w-full'}"
						style={gradientStyle}
					></div>
					<div class="absolute top-1/2 left-0 h-2 w-px -translate-y-1/2 bg-slate-800"></div>
					<div class="absolute top-1/2 left-1/2 h-2 w-px -translate-y-1/2 bg-slate-800"></div>
					<div class="absolute top-1/2 right-0 h-2 w-px -translate-y-1/2 bg-slate-800"></div>
				</div>

				<div class="grid grid-cols-3 text-xs text-slate-600">
					<div class="justify-self-start text-left">
						<div class="font-bold text-slate-700">{fmt(min)}</div>
					</div>
					<div class="text-center">
						<div class="font-bold text-slate-700">{fmt(mid)}</div>
					</div>
					<div class="justify-self-end text-right">
						<div class="font-bold text-slate-700">{fmt(max)}</div>
					</div>
				</div>
			{/if}

			{#if noDataColor}
				<div class="flex items-center gap-2 text-xs text-slate-600">
					<span
						class="h-3 w-3 border border-slate-300"
						style={`background-color: ${noDataColor};`}
						aria-hidden="true"
					></span>
					<span>No data</span>
				</div>
			{/if}
		</div>
	</div>
</div>
