import type { Context } from '@spwn/core/kernel/confirmation/context';

import { fileOf, judged, references } from '../domain/layout.ts';
import { named, resolved } from '../domain/name.ts';
import type { Place, Sources } from './gateway/gateways.ts';
import { titled } from './listing.ts';
import { found } from './reading.ts';
import { sumOf } from './touching.ts';

// value: one file of the Library as whoever shows a composition is handed it: what it is, where it lies and whether it
// may be written, and the files it names, whole.
export type Piece = {
    readonly kind: string;
    readonly name: string;
    readonly names: readonly string[];
    readonly path?: string;
    readonly source: string;
    readonly sum: string;
    readonly summary: string;
    readonly title: string;
    readonly writable: boolean;
};

// value: whether the owner may write a file: none of a source at an address, and every one whose door says nothing.
async function mayWrite(context: Context, place: Place | undefined, file: string) {
    return place !== undefined && ((await place.writable?.(context, file)) ?? true);
}

export async function pieceOf(sources: Sources, context: Context, written: string): Promise<Piece> {
    const { entry, name, pinned, raw } = await found(sources, context, written);
    const { base, kind } = entry;
    const { summary, title } = judged(kind, raw);
    const said = titled(sources, { name: name.listed() }, { base, kind, title });
    return {
        kind: kind.word,
        name: name.toString(),
        names: references(raw).flatMap((one) => {
            try {
                return [resolved(named(one), name.source).toString()];
            } catch {
                return [];
            }
        }),
        ...(pinned.place === undefined ? {} : { path: pinned.place.where(fileOf(entry)) }),
        source: name.listed(),
        sum: sumOf(raw),
        summary,
        title: said.title ?? base,
        writable: await mayWrite(context, pinned.place, fileOf(entry)),
    };
}
