import { resolve } from '$app/paths';

/**
 * The base path the site is served under ('' at the root), for building API and static URLs.
 * SvelteKit 3 no longer exports `base`; `resolve('/')` is `${base}/` on server and client alike
 * because `paths.relative` is off in vite.config.ts.
 */
export const base = resolve('/').slice(0, -1);
