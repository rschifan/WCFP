import devtoolsJson from 'vite-plugin-devtools-json';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			preprocess: vitePreprocess(),
			// The application relies on SSR/API routes backed by DuckDB, so adapter-node is required.
			adapter: adapter(),
			// relative: false so that $lib/utils/base reads the same prefix on server and client.
			paths: { base: (process.env.BASE_PATH ?? '') as '' | `/${string}`, relative: false },
			alias: { $lib: 'src/lib' }
		}),
		devtoolsJson()
	],

	ssr: {
		// These ESM-only d3 packages must be bundled by Vite for SSR;
		// Node's CJS loader cannot resolve them as external modules.
		noExternal: ['d3-geo', 'd3-zoom', 'd3-selection']
	},

	test: {
		expect: { requireAssertions: true },

		projects: [
			{
				extends: './vite.config.ts',

				test: {
					name: 'client',

					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: 'chromium', headless: true }]
					},

					include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					exclude: ['src/lib/server/**']
				}
			},

			{
				extends: './vite.config.ts',

				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
