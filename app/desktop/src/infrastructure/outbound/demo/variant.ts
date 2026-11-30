/**
 * How the demo answers: `drawn`, every page with its document; `loading`, no page read yet; `empty`, every
 * page read and holding nothing; `failed`, no page answered in time; `refusing`, every page drawn and every call
 * refused.
 */
export type Variant = 'drawn' | 'empty' | 'failed' | 'loading' | 'refusing';

/** The variants of the demo, by name. */
export const VARIANTS: readonly Variant[] = ['drawn', 'empty', 'failed', 'loading', 'refusing'];
