import { MediaQuery } from 'svelte/reactivity';

/**
 * Below Tailwind's `md`, the width at which the layout switches between phone and desktop. For
 * the few places where the two differ in structure; anything CSS can express uses `md:`.
 */
export const isPhone = new MediaQuery('not all and (min-width: 768px)', false);
