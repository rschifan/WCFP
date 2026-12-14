<script lang="ts">
	import TopBar from '$lib/components/layout/TopBar.svelte';
	import Footer from '$lib/components/layout/Footer.svelte';
	import { TaxonomyOverlayView } from '$lib/components/map';
</script>

<svelte:head>
	<title>Taxonomy | World Checklist of Food Plants</title>
	<meta
		name="description"
		content="Browse food plant taxa by taxonomic classification and traits through the World Checklist of Food Plants taxonomy view."
	/>
</svelte:head>

<div class="flex h-screen w-screen flex-col overflow-hidden">
	<header class="shrink-0">
		<TopBar />
	</header>

	<main class="relative min-h-0 flex-1 overflow-hidden">
		<TaxonomyOverlayView class="h-full w-full" />
	</main>

	<footer class="shrink-0">
		<Footer />
	</footer>
</div>
