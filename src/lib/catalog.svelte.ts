import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import type { Catalog, Index } from './types';

const cache = new SvelteMap<string, Catalog>();
const baseUrl = 'https://wuscheduler.github.io/scraper/data/';
let index = $state<Index | null>(null);
let activeTerm = $state<string>('');
let catalog = $state<Catalog | null>(null);
let loading = $state(true);
let error = $state<string | null>(null);

const loadIndex = async () => {
	if (index) return;
	try {
		const res = await fetch(`${baseUrl}index.json`);
		if (!res.ok) throw new Error(`Failed to load index`);
		index = await res.json();
	} catch (e) {
		error = (e as Error).message;
	} finally {
		loading = false;
	}
};

const loadTerm = async (term: string) => {
	if (term === activeTerm && catalog) return;
	loading = true;
	const cached = cache.get(term);
	if (cached) {
		activeTerm = term;
		catalog = cached;
		loading = false;
		error = null;
		return;
	}

	try {
		const res = await fetch(`${baseUrl}${encodeURIComponent(term)}.json`);
		if (!res.ok)
			throw new Error(`Failed to load ${term}: ${res.statusText}<br/>${await res.text()}`);

		const data: Catalog = await res.json();
		data.courses = data.courses
			.filter((c) => c.title !== '')
			.sort((a, b) => a.catalogNumber.localeCompare(b.catalogNumber));
		cache.set(term, data);
		activeTerm = term;
		catalog = data;

		for (const course of data.courses) {
			const s = course.catalogNumber;
			course.number = Number(s.slice(s.lastIndexOf(' ') + 1)) || 0;
			course.attributesFlat = new Set(
				Object.entries(course.attributes).flatMap(([school, tags]) =>
					tags.map((tag) => `${school} — ${tag}`)
				)
			);

			console.log(course.attributesFlat);
		}
	} catch (e) {
		error = (e as Error).message;
	} finally {
		loading = false;
	}
};

export const catalogState = {
	get index() {
		return index;
	},
	get term() {
		return activeTerm;
	},
	get catalog() {
		return catalog;
	},
	get courses() {
		return catalog?.courses ?? [];
	},
	get loading() {
		return loading;
	},
	get error() {
		return error;
	},
	loadTerm,
	loadIndex
};

const selectedCoursesByTerm = new SvelteMap<string, SvelteSet<string>>();
const emptySelection = new SvelteSet<string>();
let legacySelection: string[] | null = null;

function selectionFor(term: string): SvelteSet<string> {
	return selectedCoursesByTerm.get(term) ?? emptySelection;
}

export const selectedCourses = {
	forTerm(term: string): SvelteSet<string> {
		return selectionFor(term);
	},

	add(term: string, courseId: string) {
		if (!term) return;
		let selection = selectedCoursesByTerm.get(term);
		if (!selection) {
			selection = new SvelteSet<string>();
			selectedCoursesByTerm.set(term, selection);
		}
		selection.add(courseId);
	},

	delete(term: string, courseId: string) {
		selectedCoursesByTerm.get(term)?.delete(courseId);
	},

	migrateLegacy(term: string) {
		if (!term || !legacySelection) return;
		let selection = selectedCoursesByTerm.get(term);
		if (!selection) {
			selection = new SvelteSet<string>();
			selectedCoursesByTerm.set(term, selection);
		}
		for (const id of legacySelection) selection.add(id);
		legacySelection = null;
	},

	serialize(): string {
		// Keep an unclaimed legacy schedule intact until a term is available.
		if (legacySelection) return JSON.stringify(legacySelection);
		return JSON.stringify({
			version: 2,
			terms: Object.fromEntries(
				[...selectedCoursesByTerm].map(([term, selection]) => [term, [...selection]])
			)
		});
	},

	deserialize(raw: string, legacyTerm = '') {
		try {
			const data: unknown = JSON.parse(raw);
			selectedCoursesByTerm.clear();
			legacySelection = null;

			// Version 1 stored one flat array without a term.
			if (Array.isArray(data)) {
				const ids = data.filter((id): id is string => typeof id === 'string');
				if (legacyTerm) {
					selectedCoursesByTerm.set(legacyTerm, new SvelteSet(ids));
				} else {
					legacySelection = ids;
				}
				return;
			}

			if (!data || typeof data !== 'object' || !('terms' in data)) return;
			const terms = data.terms;
			if (!terms || typeof terms !== 'object') return;
			for (const [term, ids] of Object.entries(terms)) {
				if (!Array.isArray(ids)) continue;
				selectedCoursesByTerm.set(
					term,
					new SvelteSet(ids.filter((id): id is string => typeof id === 'string'))
				);
			}
		} catch {
			// Ignore malformed saved state.
		}
	}
};
