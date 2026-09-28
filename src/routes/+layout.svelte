<script lang="ts">
	import './layout.css';
	import favicon from '$lib/assets/favicon.svg';
	import Navbar from '$lib/components/navbar.svelte';
	import { onMount } from 'svelte';
	import { catalogState, selectedCourses } from '$lib/catalog.svelte';

	let { children } = $props();
	let selectionsHydrated = $state(false);

	onMount(() => {
		const saved = localStorage.getItem('selectedCourses');
		if (saved) {
			let savedTerm = catalogState.term;
			try {
				savedTerm ||= JSON.parse(localStorage.getItem('catalogFilters') ?? '{}').term ?? '';
			} catch {
				// Fall back to the active term when saved filters are malformed.
			}
			selectedCourses.deserialize(saved, savedTerm);
		}
		selectionsHydrated = true;
	});

	$effect(() => {
		if (!selectionsHydrated) return;
		localStorage.setItem('selectedCourses', selectedCourses.serialize());
	});
</script>

<svelte:head><link rel="icon" href={favicon} /><title>BearSched</title></svelte:head>

<div class="page">
	<Navbar></Navbar>
	<div class="content">
		{@render children()}
	</div>
</div>

<style>
	.page {
		display: flex;
		flex-direction: column;
		height: 100vh;
	}

	.content {
		flex: 1;
		overflow: auto;
	}
</style>
