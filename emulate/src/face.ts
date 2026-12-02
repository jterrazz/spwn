import { kitOf } from './attested.ts';
import type { Folder } from './data.ts';
import type { SystemDefinition } from './define.ts';
import { systemOf } from './systems.ts';
import { world as opened } from './world.ts';
import type { World } from './world.ts';

export { guest, guestMarker, pinned, unclosed } from './world.ts';
export type { Settled, World } from './world.ts';

// value: what a world of fake programs is opened with: the package's data its answers are held to, the module of
// stand-ins a proof declares, the files of its home, and whether only the proof's own scripts run it.

export interface WorldOptions {
    readonly data: Folder;
    readonly declared?: string;
    readonly ground?: Readonly<Record<string, string>>;
    readonly scripted?: boolean;
}

// value: the PATH face: one world of a system's fake programs, for an engine built to ship (`./shim`).

export async function world(definition: SystemDefinition, options: WorldOptions): Promise<World> {
    const { data, ...rest } = options;
    return await opened(systemOf(definition).heldTo(kitOf(data)), rest);
}
