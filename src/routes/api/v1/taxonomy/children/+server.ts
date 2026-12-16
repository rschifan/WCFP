import { error, json } from '@sveltejs/kit';
import { CACHE_PUBLIC_1H } from '$lib/server/params.js';
import { getTaxonomyChildren } from '$lib/server/taxonomy-bootstrap.js';

export const GET = async ({ url }) => {
	const parentId = url.searchParams.get('parentId')?.trim();
	if (!parentId) {
		error(400, { message: 'parentId is required' });
	}

	return json({ data: await getTaxonomyChildren(parentId) }, { headers: CACHE_PUBLIC_1H });
};
