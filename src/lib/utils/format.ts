/**
 * Format utilities for consistent number display
 */

/**
 * Format a count for display — exact number with thousands separators.
 *
 * The locale is fixed: the page is rendered on the server and again in the browser, and a
 * locale-dependent separator would differ between the two.
 */
export function formatCount(count: number): string {
	return count.toLocaleString('en-US');
}

/**
 * Format a number with a maximum digit count. If exceeded, compact it (k/M/B).
 */
export function formatCountMaxDigits(count: number, maxDigits = 4): string {
	const absValue = Math.abs(count);
	if (absValue < 10 ** maxDigits) {
		return count.toLocaleString('en-US');
	}

	const units = [
		{ value: 1_000_000_000, suffix: 'B' },
		{ value: 1_000_000, suffix: 'M' },
		{ value: 1_000, suffix: 'k' }
	];

	for (const [index, unit] of units.entries()) {
		if (absValue < unit.value) continue;
		const compact = Number((count / unit.value).toFixed(1));
		// 999,950 rounds to 1000.0k: say 1M instead.
		const larger = Math.abs(compact) >= 1000 ? units[index - 1] : undefined;
		return larger
			? `${Number((count / larger.value).toFixed(1))}${larger.suffix}`
			: `${compact}${unit.suffix}`;
	}

	return count.toLocaleString('en-US');
}
