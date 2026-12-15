import '../../routes/layout.css';
import { page } from 'vitest/browser';
import { describe, expect, it } from 'vitest';
import { isPhone } from './viewport';

describe('phone layout', () => {
	it.each([
		[375, 812, true],
		[767, 1024, true],
		[768, 1024, false],
		[844, 390, true],
		[932, 430, true],
		[1024, 400, false],
		[1280, 800, false]
	])('at %i x %i the styles and the script agree', async (width, height, phone) => {
		expect.assertions(2);
		await page.viewport(width, height);

		const probe = document.createElement('div');
		probe.className = 'md:hidden';
		document.body.append(probe);
		const styledAsPhone = getComputedStyle(probe).display !== 'none';
		probe.className = 'max-md:hidden';
		const hiddenOnPhone = getComputedStyle(probe).display === 'none';
		probe.remove();

		expect([styledAsPhone, hiddenOnPhone]).toEqual([phone, phone]);
		await expect.poll(() => isPhone.current).toBe(phone);
	});
});
