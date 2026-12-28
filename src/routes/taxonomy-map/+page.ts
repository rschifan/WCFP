import { redirect } from '@sveltejs/kit';
import { base } from '#lib/utils/base';
import type { PageLoad } from './$types';

export const load: PageLoad = async () => {
	throw redirect(308, `${base}/taxonomy`);
};
