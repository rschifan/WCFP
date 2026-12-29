import { describe, expect, it, vi } from 'vitest';
import {
	MAX_LOGGED_RESPONSE_BODY_BYTES,
	getErrorResponseBodyPreview,
	getErrorResponseBodyPreviewPolicy,
	handle
} from './hooks.server';

describe('hooks.server API logging helpers', () => {
	it('does not inspect successful response bodies', async () => {
		const clone = vi.fn();

		const preview = await getErrorResponseBodyPreview({
			status: 200,
			headers: new Headers({
				'content-type': 'application/json',
				'content-length': '18'
			}),
			clone
		} as unknown as Pick<Response, 'status' | 'headers' | 'clone'>);

		expect(preview).toBeNull();
		expect(clone).not.toHaveBeenCalled();
	});

	it('includes a formatted preview for small JSON error responses', async () => {
		const bodyText = JSON.stringify({ message: 'boom' });
		const text = vi.fn(async () => bodyText);
		const clone = vi.fn(() => ({ text }));

		const preview = await getErrorResponseBodyPreview({
			status: 500,
			headers: new Headers({
				'content-type': 'application/json',
				'content-length': String(bodyText.length)
			}),
			clone
		} as unknown as Pick<Response, 'status' | 'headers' | 'clone'>);

		expect(preview).toBe('{\n  "message": "boom"\n}');
		expect(clone).toHaveBeenCalledTimes(1);
		expect(text).toHaveBeenCalledTimes(1);
	});

	it('omits previews for large or unknown-size error responses without cloning the body', async () => {
		const clone = vi.fn();

		expect(
			getErrorResponseBodyPreviewPolicy(
				500,
				'application/json',
				String(MAX_LOGGED_RESPONSE_BODY_BYTES + 1)
			)
		).toEqual({
			shouldReadBody: false,
			omissionReason: `<body omitted: content-length ${MAX_LOGGED_RESPONSE_BODY_BYTES + 1} exceeds ${MAX_LOGGED_RESPONSE_BODY_BYTES} bytes>`
		});

		const preview = await getErrorResponseBodyPreview({
			status: 500,
			headers: new Headers({
				'content-type': 'application/json'
			}),
			clone
		} as unknown as Pick<Response, 'status' | 'headers' | 'clone'>);

		expect(preview).toBe('<body omitted: content-length unavailable>');
		expect(clone).not.toHaveBeenCalled();
	});
});

describe('hooks.server security headers', () => {
	it('adds them to pages and to API responses alike', async () => {
		vi.spyOn(console, 'log').mockImplementation(() => {});
		for (const path of ['/about', '/api/v1/anything']) {
			const response = await handle({
				event: { url: new URL(`https://example.test${path}`), request: { method: 'GET' } },
				resolve: async () => new Response('ok')
			} as unknown as Parameters<typeof handle>[0]);

			expect(response.headers.get('strict-transport-security')).toBe('max-age=31536000');
			expect(response.headers.get('x-content-type-options')).toBe('nosniff');
			expect(response.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
		}
	});
});
