import { isDeepStrictEqual } from 'node:util';

import type { Measured } from './measure.ts';

// invariant: the two hosts keep a single set of parts, labels and frame widths.
// value: Core Text and FreeType place glyphs differently, which can move the next row.
type Reference = Measured & { readonly linux?: Readonly<Record<string, number>> };

function geometry(value: Measured) {
    return { ...value.flat, 'size.h': value.size.height };
}

/** The exact coordinates for the host, including subpixel differences. */
export function forHost({ linux, ...base }: Reference, host: string): Measured {
    if (host !== 'linux' || linux === undefined) {
        return base;
    }
    const { 'size.h': height = base.size.height, ...positions } = linux;
    return { ...base, flat: { ...base.flat, ...positions }, size: { ...base.size, height } };
}

/** Update only the recording host. Adding parts or changing copy starts in the Mac app. */
export function withLayout(previous: Reference, measurement: Measured, host: string): Reference {
    const base = host === 'linux' ? forHost(previous, 'darwin') : measurement;
    const other = host === 'linux' ? measurement : forHost(previous, 'linux');
    if (host === 'linux') {
        if (base.text !== other.text || !isDeepStrictEqual(base.words, other.words)) {
            throw new Error('Review changed words in the Mac window first.');
        }
        if (
            base.size.width !== other.size.width ||
            !isDeepStrictEqual(
                Object.keys(base.flat).toSorted(),
                Object.keys(other.flat).toSorted(),
            )
        ) {
            throw new Error('Review changed parts and widths in the Mac window first.');
        }
    }
    const common: Record<string, number> = geometry(base);
    const linux = Object.fromEntries(
        Object.entries(geometry(other)).filter(
            ([key, value]) => Object.hasOwn(common, key) && common[key] !== value,
        ),
    );
    return Object.keys(linux).length > 0 ? { ...base, linux } : base;
}
