import { page } from 'vitest/browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import TaxonSchedaDialog from './TaxonSchedaDialog.svelte';
import type { TaxonomyNodeNormalized } from '#lib/types/taxonomy';

// The dialog's history handling, which needs a router the component tests do not have: the
// router is replaced by a recorder, and `page.state` by a value each test sets.
const nav = vi.hoisted(() => ({
	goto: vi.fn<(url: string, options: object) => Promise<void>>(() => Promise.resolve()),
	pageState: {} as { scheda?: { wcfpId: number; view: string } }
}));

vi.mock('$app/navigation', () => ({ goto: nav.goto }));
vi.mock('$app/state', () => ({
	page: {
		get state() {
			return nav.pageState;
		}
	}
}));
vi.mock('#lib/services/species/detail-cache', () => ({
	fetchSpeciesDetail: () => new Promise(() => {})
}));

const GUAVA: TaxonomyNodeNormalized = {
	id: 'Myrtaceae/Psidium/14370',
	name: 'Psidium guajava',
	nameLower: 'psidium guajava',
	rank: 'species',
	count: 1,
	childCount: 0,
	childrenIds: [],
	childrenLoaded: true,
	parentId: 'Myrtaceae/Psidium',
	path: 'Myrtaceae/Psidium/14370',
	depth: 3,
	wcfpId: 14370,
	hasDistribution: false,
	distributionAreaCount: 0
};

describe('TaxonSchedaDialog history', () => {
	afterEach(() => {
		nav.goto.mockClear();
		nav.pageState = {};
		vi.restoreAllMocks();
	});

	async function openAndClose() {
		const back = vi.spyOn(history, 'back').mockImplementation(() => {});
		const onClose = vi.fn();
		await render(TaxonSchedaDialog, { taxon: GUAVA, onClose });
		await vi.waitFor(() => expect(nav.goto).toHaveBeenCalledTimes(1));
		await page.getByRole('button', { name: 'Close' }).click();
		await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
		return back;
	}

	it('pushes a species URL on open and pops it on close', async () => {
		const back = await openAndClose();

		expect(nav.goto).toHaveBeenCalledWith('/species/14370', {
			state: { scheda: { wcfpId: 14370, view: 'overview' } },
			shallow: true,
			replace: false
		});
		await vi.waitFor(() => expect(back).toHaveBeenCalledTimes(1));
	});

	it('pops the entry it rewrote when it opened on one the browser brought back', async () => {
		// Browser Forward after a close: the entry carries a scheda state, so opening replaces it.
		nav.pageState = { scheda: { wcfpId: 1, view: 'overview' } };
		const back = await openAndClose();

		expect(nav.goto).toHaveBeenCalledWith(
			'/species/14370',
			expect.objectContaining({ shallow: true, replace: true })
		);
		await vi.waitFor(() => expect(back).toHaveBeenCalledTimes(1));
	});
});
