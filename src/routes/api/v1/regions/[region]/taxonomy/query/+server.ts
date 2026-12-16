import { error, json } from '@sveltejs/kit';
import { parseLifeforms, parseRegionCode, parseStatus, parseUseKeys } from '$lib/server/params.js';
import { assertRegionExists, queryRegionTaxonomy } from '$lib/server/region-taxonomy.js';

export const GET = async ({ params, url }) => {
	const code = parseRegionCode(params.region);
	const q = url.searchParams.get('q')?.trim() ?? '';
	const occurrenceStatus = parseStatus(url.searchParams.get('status'));
	const lifeforms = parseLifeforms(url.searchParams.getAll('lifeform'));
	const uses = parseUseKeys(url.searchParams.getAll('use'));

	if (!q && lifeforms.length === 0 && uses.length === 0 && !occurrenceStatus) {
		error(400, { message: 'At least one of q, lifeform, use, or status is required' });
	}
	await assertRegionExists(code);

	const data = await queryRegionTaxonomy(code, { occurrenceStatus, q, lifeforms, uses });
	return json({ data }, { headers: { 'cache-control': 'no-store' } });
};
