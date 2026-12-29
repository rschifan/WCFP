import { page } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { TaxonomyNodeNormalized } from '#lib/types/taxonomy';
import type { TaxonomyBrowserSource } from '#lib/types/taxonomy-browser';
import TaxonomyBrowser from './TaxonomyBrowser.svelte';

function node(
	rank: TaxonomyNodeNormalized['rank'],
	id: string,
	parentId: string | null,
	count: number,
	extra: Partial<TaxonomyNodeNormalized> = {}
): TaxonomyNodeNormalized {
	const name = id.split('/').at(-1)!;
	return {
		id,
		name,
		nameLower: name.toLowerCase(),
		rank,
		count,
		childCount: rank === 'species' ? 0 : count,
		childrenIds: [],
		childrenLoaded: rank === 'species',
		parentId,
		path: id,
		depth: 0,
		...extra
	};
}

const PLANTAE = node('kingdom', 'Plantae', null, 4, { childrenLoaded: true });
const ROSALES = node('order', 'Plantae/Rosales', 'Plantae', 4);
const FAGACEAE = node('family', 'Plantae/Rosales/Fagaceae', ROSALES.id, 1);
const ROSACEAE = node('family', 'Plantae/Rosales/Rosaceae', ROSALES.id, 3);
const ROSA = node('genus', `${ROSACEAE.id}/Rosa`, ROSACEAE.id, 2);
const MALUS = node('genus', `${ROSACEAE.id}/Malus`, ROSACEAE.id, 1, {
	onlySpecies: 'Malus domestica'
});
const species = (genus: TaxonomyNodeNormalized, name: string, wcfpId: number) =>
	node('species', `${genus.id}/${name}`, genus.id, 1, { wcfpId });

const CHILDREN: Record<string, TaxonomyNodeNormalized[]> = {
	[ROSACEAE.id]: [MALUS, ROSA],
	[ROSA.id]: [species(ROSA, 'Rosa rugosa', 2), species(ROSA, 'Rosa canina', 1)],
	[MALUS.id]: [species(MALUS, 'Malus domestica', 3)]
};

function createSource(overrides: Partial<TaxonomyBrowserSource> = {}): TaxonomyBrowserSource {
	return {
		loadBootstrap: async () => ({
			rootId: PLANTAE.id,
			startFromId: PLANTAE.id,
			expandedIds: [PLANTAE.id],
			availableLifeforms: ['tree', 'annual'],
			nodes: [PLANTAE, ROSALES]
		}),
		loadFamilies: async () => ({ nodes: [FAGACEAE, ROSACEAE] }),
		loadChildren: async (parentId) => ({ parentId, nodes: CHILDREN[parentId] }),
		query: async () => ({
			rootId: PLANTAE.id,
			startFromId: PLANTAE.id,
			expandedIds: [],
			nodes: [PLANTAE, ROSALES, ROSACEAE, ROSA, ...CHILDREN[ROSA.id]],
			truncated: false,
			totalMatches: 4
		}),
		...overrides
	};
}

const rows = () =>
	[...document.querySelectorAll('li button')].map((row) => row.textContent?.trim().split(/\s/)[0]);

describe('the taxonomy on a phone', () => {
	beforeEach(async () => {
		await page.viewport(375, 812);
		vi.spyOn(globalThis, 'fetch').mockImplementation(
			async () =>
				new Response(
					JSON.stringify({ data: { wcfpId: 3, name: 'Malus domestica', family: 'Rosaceae' } })
				)
		);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('starts from the families, largest first, and goes down and back one list at a time', async () => {
		expect.assertions(6);
		await render(TaxonomyBrowser, { source: createSource() });

		await expect.element(page.getByRole('button', { name: /^Rosaceae/ })).toBeVisible();
		expect(rows()).toEqual(['Rosaceae', 'Fagaceae']);

		await page.getByRole('button', { name: /^Rosaceae/ }).click();
		await expect.element(page.getByRole('button', { name: 'Back to Families' })).toBeVisible();
		await page.getByRole('button', { name: /^Rosa / }).click();
		await expect.element(page.getByRole('button', { name: /^Rosa canina/ })).toBeVisible();

		await page.getByRole('button', { name: 'Back to Rosaceae' }).click();
		await expect.element(page.getByRole('button', { name: /^Malus/ })).toBeVisible();
		await page.getByRole('button', { name: 'Back to Families' }).click();
		await expect.element(page.getByRole('button', { name: /^Fagaceae/ })).toBeVisible();
	});

	it('names the species of a single-species genus and opens it directly', async () => {
		expect.assertions(1);
		await render(TaxonomyBrowser, { source: createSource() });

		await page.getByRole('button', { name: /^Rosaceae/ }).click();
		await page.getByRole('button', { name: /^Malus Malus domestica/ }).click();
		await expect
			.element(page.getByRole('dialog').getByRole('heading', { name: 'Malus domestica' }))
			.toBeVisible();
	});

	it('shows a search as one ranked list that says where each group belongs', async () => {
		expect.assertions(2);
		await render(TaxonomyBrowser, { source: createSource() });

		await page.getByPlaceholder('Scientific name').fill('rosa');
		await expect
			.element(page.getByRole('button', { name: /^Rosaceae family in Rosales/ }))
			.toBeVisible();
		expect(rows()).toEqual(['Rosaceae', 'Rosa', 'Rosales', 'Rosa', 'Rosa']);
	});

	it('says so when a narrowed level has nothing left', async () => {
		expect.assertions(1);
		await render(TaxonomyBrowser, {
			source: createSource({ loadChildren: async (parentId) => ({ parentId, nodes: [] }) })
		});

		await page.getByRole('button', { name: /^Rosaceae/ }).click();
		await expect.element(page.getByText('No matching taxonomy nodes found.')).toBeVisible();
	});

	it('tells families that share a name apart by their order', async () => {
		expect.assertions(2);
		const twin = {
			...ROSACEAE,
			id: 'Plantae/Poales/Rosaceae',
			parentId: 'Plantae/Poales',
			count: 1
		};
		await render(TaxonomyBrowser, {
			source: createSource({ loadFamilies: async () => ({ nodes: [ROSACEAE, twin, FAGACEAE] }) })
		});

		await expect.element(page.getByRole('button', { name: /^Rosaceae in Poales/ })).toBeVisible();
		await expect.element(page.getByRole('button', { name: /^Fagaceae 1/ })).toBeVisible();
	});

	it('uses the phone layout on a phone held sideways', async () => {
		expect.assertions(1);
		await page.viewport(844, 390);
		await render(TaxonomyBrowser, { source: createSource() });

		await expect.element(page.getByPlaceholder('Scientific name')).toBeVisible();
	});

	it('offers a retry when a list cannot be loaded', async () => {
		expect.assertions(2);
		const loadFamilies = vi
			.fn<NonNullable<TaxonomyBrowserSource['loadFamilies']>>()
			.mockRejectedValueOnce(new Error('offline'))
			.mockResolvedValue({ nodes: [ROSACEAE] });
		await render(TaxonomyBrowser, { source: createSource({ loadFamilies }) });

		await expect.element(page.getByRole('alert')).toBeVisible();
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(page.getByRole('button', { name: /^Rosaceae/ })).toBeVisible();
	});

	it('keeps the place in the list when a region is narrowed to one status', async () => {
		expect.assertions(4);
		const region = { key: 'ITA', loadFamilies: undefined };
		const bootstrap = async () => ({
			rootId: ROSALES.id,
			startFromId: ROSALES.id,
			expandedIds: [],
			availableLifeforms: [],
			nodes: [{ ...ROSALES, childrenLoaded: true }, ROSACEAE]
		});
		const view = await render(TaxonomyBrowser, {
			source: createSource({ ...region, scopeKey: '', loadBootstrap: bootstrap })
		});
		await page.getByRole('button', { name: /^Rosaceae/ }).click();
		await expect.element(page.getByRole('button', { name: /^Malus/ })).toBeVisible();

		await view.rerender({
			source: createSource({
				...region,
				scopeKey: 'native',
				loadBootstrap: bootstrap,
				loadChildren: async (parentId) => ({ parentId, nodes: [ROSA] })
			})
		});
		await expect.element(page.getByRole('button', { name: /^Malus/ })).not.toBeInTheDocument();
		await expect.element(page.getByRole('button', { name: 'Back to Families' })).toBeVisible();
		await expect.element(page.getByRole('button', { name: /^Rosa / })).toBeVisible();
	});

	it('opens the filters as a sheet with the most common life forms as buttons', async () => {
		expect.assertions(2);
		await render(TaxonomyBrowser, { source: createSource() });

		await page.getByRole('button', { name: 'Filters' }).click();
		await page.getByRole('button', { name: 'tree' }).click();
		await page.getByRole('button', { name: 'Show 2 taxa' }).click();
		await expect.element(page.getByRole('button', { name: /^Rosa canina/ })).toBeVisible();
		expect(rows()).toEqual(['Rosa', 'Rosa']);
	});
});
