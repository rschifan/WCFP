import { error, json } from '@sveltejs/kit';
import { parseLifeforms, parseUseKeys } from '$lib/server/params.js';
import { queryTaxonomy } from '$lib/server/taxonomy-bootstrap.js';

export const GET = async ({ url }) => {
	const q = url.searchParams.get('q')?.trim() ?? '';
	const geographicOnly = url.searchParams.get('geographicOnly') === 'true';
	const lifeforms = parseLifeforms(url.searchParams.getAll('lifeform'));
	const uses = parseUseKeys(url.searchParams.getAll('use'));

	if (!q && !geographicOnly && lifeforms.length === 0 && uses.length === 0) {
		error(400, { message: 'At least one of q, geographicOnly, lifeform, or use is required' });
	}

	const data = await queryTaxonomy({ q, geographicOnly, lifeforms, uses });
	return json({ data }, { headers: { 'cache-control': 'no-store' } });
};
