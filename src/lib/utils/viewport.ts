import { MediaQuery } from 'svelte/reactivity';

/**
 * Where the phone layout applies: the `max-md` variant in `src/routes/layout.css`,
 * and the two must change together. For the few places where the layouts differ in structure;
 * anything CSS can express uses `md:`.
 */
export const isPhone = new MediaQuery(
	'(max-width: 767.98px) or ((max-width: 959.98px) and (max-height: 480.98px))',
	false
);
