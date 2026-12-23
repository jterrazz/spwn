import { holdingOf } from './attested.ts';
import { bin as opened } from './bin.ts';
import type { Bin } from './bin.ts';
import type { Folder } from './data.ts';
import type { SystemDefinition } from './define.ts';
import { systemOf } from './systems.ts';

export { guest, guestMarker, onRunner, pinned, unclosed } from './bin.ts';
export type { Bin, Settled } from './bin.ts';

// value: what a bin of emulated programs is opened with: the package's data its answers are held to, the module of
// stand-ins a proof declares, the files of its home, and whether only the proof's own scripts run it.

export interface BinOptions {
    readonly data: Folder;
    readonly declared?: string;
    readonly ground?: Readonly<Record<string, string>>;
    readonly scripted?: boolean;
}

// value: the PATH face: one bin of a system's emulated programs, for an engine built to ship (`./bin`).

export async function bin(definition: SystemDefinition, options: BinOptions): Promise<Bin> {
    const { data, ...rest } = options;
    return await opened(systemOf(definition).heldTo(holdingOf(data)), rest);
}
