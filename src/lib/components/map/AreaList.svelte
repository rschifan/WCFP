<script lang="ts" module>
	// The list gives way to a region's panel and returns when that closes; these bring the reader
	// back to the row they left from.
	let lastScrollTop = 0;
	let openedCode: string | null = null;
</script>

<script lang="ts">
	/**
	 * Every area as a list, highest value first. On a phone nearly all areas are too small to tap
	 * on the world map, so this is the dependable way into one.
	 */
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { ChevronRight } from 'lucide-svelte';
	import {
		regionCodeOf,
		regionNameOf,
		type RegionFeatureCollection
	} from '$lib/stores/region-geometry';

	interface Props {
		geoJSON: RegionFeatureCollection;
		/** As on the map: the value per area code, or null for the counts inside the features. */
		distributionData: Map<string, number> | null;
		formatValue: (value: number) => string;
		label: string;
	}

	let { geoJSON, distributionData, formatValue, label }: Props = $props();

	let sectionEl = $state<HTMLElement | null>(null);

	onMount(() => {
		sectionEl?.scrollTo(0, lastScrollTop);
		if (!openedCode) return;
		sectionEl
			?.querySelector<HTMLElement>(`[data-code="${openedCode}"]`)
			?.focus({ preventScroll: true });
		openedCode = null;
	});

	const rows = $derived(
		geoJSON.features
			.flatMap(({ properties }) => {
				const code = regionCodeOf(properties);
				const value = distributionData
					? code && distributionData.get(code)
					: properties?.unique_count;
				return code && typeof value === 'number' && value > 0
					? [{ code, name: regionNameOf(properties), value }]
					: [];
			})
			.sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
	);
</script>

<section
	bind:this={sectionEl}
	onscroll={(event) => (lastScrollTop = event.currentTarget.scrollTop)}
	class="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-slate-200 bg-white"
>
	<h2
		class="sticky top-0 flex justify-between bg-slate-50 px-4 py-2 text-xs font-medium text-slate-600"
	>
		<span>Areas, highest first</span>
		<span>{label}</span>
	</h2>
	<ul class="divide-y divide-slate-100">
		{#each rows as row (row.code)}
			<li>
				<a
					href={resolve('/map/[region]', { region: row.code })}
					data-code={row.code}
					onclick={() => (openedCode = row.code)}
					data-sveltekit-keepfocus
					data-sveltekit-noscroll
					class="flex min-h-12 items-center gap-3 px-4 text-base text-slate-900 outline-offset-[-2px] active:bg-slate-100"
				>
					<span class="min-w-0 flex-1 truncate">{row.name}</span>
					<span class="text-sm text-slate-600 tabular-nums">{formatValue(row.value)}</span>
					<ChevronRight class="size-4 shrink-0 text-slate-400" aria-hidden="true" />
				</a>
			</li>
		{/each}
	</ul>
</section>
