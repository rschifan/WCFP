import { json } from '@sveltejs/kit';
import { CACHE_PUBLIC_1H } from '$lib/server/params.js';
import { getTaxonomyFamilies } from '$lib/server/taxonomy-bootstrap.js';

export const GET = async () => {
	return json({ data: await getTaxonomyFamilies() }, { headers: CACHE_PUBLIC_1H });
};
