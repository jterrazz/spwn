import { packageData } from '@spwn/test/data';
import { composeMachine, defineSeed, macos } from '@spwn/test/double';
import type { Machine } from '@spwn/test/double';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Installed } from '../../../engine/system/contract/local.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import type { Row, Shelf } from '../../../kernel/record/record.ts';

// value: the first bytes of a program of a Mac, which the engine's own `tart` is held to on the system it runs on.
const macho = [0xcf, 0xfa, 0xed, 0xfe];

// value: a machine of the proofs: its name, whether its guest runs, whether the engine's memory holds the record
// that Spwn made it, and whether the double holds its configuration whole, as `tart` wrote one, so it can be cloned;
// its record names the image `base` of Linux unless the proof names `macos`, the image a lockdown is declared by, or
// a registry's by digest when it is a build guest; and the creation of the machine that made it, none for the owner's.
export type Laid = {
    readonly built?: boolean;
    readonly by?: string;
    readonly ephemeral?: boolean;
    readonly image?: 'base' | 'macos';
    readonly name: string;
    readonly recorded?: boolean;
    readonly running: boolean;
    readonly whole?: boolean;
};

// value: a configuration `tart` wrote, the one the emulator's own cases of `tart` lay.
const written = join(
    import.meta.dir,
    '../../../../test/systems/programs/tart/cases/__fixtures__/one/.tart/vms/zeta/config.json',
);

export function lay(at: string, bytes: string | Uint8Array): void {
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, bytes);
}

// value: the engine's own `tart` placed as an install leaves it: its program, a Mac's, owned by the engine's account
// and closed to others, and the sum recorded beside it.
export function placed(data: string): Installed {
    const bytes = new Uint8Array([...macho, 0, 0, 0, 0]);
    const sum = createHash('sha256').update(bytes).digest('hex');
    lay(join(data, 'tart/tart.app/Contents/MacOS/tart'), bytes);
    lay(join(data, 'tart/tart.sum'), `${sum}\n`);
    return {
        file: { dev: 1n, ino: 2n },
        folder: { dev: 1n, ino: 3n },
        folderOwner: 'self',
        folderPermissions: 0o755,
        head: new Uint8Array(macho),
        owner: 'self',
        path: join(data, 'tart/tart.app/Contents/MacOS/tart'),
        permissions: 0o755,
    };
}

const nonce = new Uint8Array(32).fill(7);

// value: the identity of a guest laid in the engine's folder of guests, as the engine kept it when it made that guest.
function identityIn(data: string, name: string): string {
    const folder = join(data, 'vms/vms', name);
    const directory = statSync(folder, { bigint: true });
    const disk = statSync(join(folder, 'disk.img'), { bigint: true });
    const sum = createHash('sha256').update(nonce).digest('hex');
    return [sum, directory.dev, directory.ino, disk.dev, disk.ino, disk.birthtimeNs].join('/');
}

// value: the double of `tart` on a Mac of the emulator, holding a guest of each machine laid, the running ones held by
// a run of `tart`; each guest's configuration laid in the engine's folder of guests too, where the engine reads it.
export function guestsOf(data: string, laid: readonly Laid[]): Machine {
    const configs = laid.map(
        (one) =>
            [
                `.tart/vms/${one.name}/config.json`,
                one.whole === true ? readFileSync(written, 'utf8') : '{}\n',
            ] as const,
    );
    for (const one of laid) {
        lay(join(data, 'vms', one.name, 'config.json'), '{}\n');
        lay(join(data, 'vms/vms', one.name, 'disk.img'), '');
        lay(join(data, 'vms/vms', one.name, '.spwn-guest'), nonce);
    }
    const seed = defineSeed({ files: Object.fromEntries(configs) });
    const double = composeMachine(macos, { data: packageData(), seeds: [seed] });
    for (const one of laid.filter((guest) => guest.running)) {
        double.serve({ env: { MACHINE: one.name }, process: 'held', program: 'tart' });
    }
    return double;
}

const encoder = new TextEncoder();

// value: the record of a machine Spwn made, as the machine brick keeps it.
function recordOf(one: Laid, guest: string): Uint8Array {
    const image = one.image ?? 'base';
    return encoder.encode(
        JSON.stringify({
            ...(one.by === undefined ? {} : { by: one.by, by_name: 'dev' }),
            ...(one.ephemeral === true ? { ephemeral: true } : {}),
            guest,
            id: one.name,
            image:
                one.built === true ? `ghcr.io/cirruslabs/ubuntu@sha256:${'2'.repeat(64)}` : image,
            kind: 'machine-record',
            made: '2026-11-30T00:00:00Z',
            name: one.name,
            system: image === 'macos' ? 'macos' : 'linux',
        }),
    );
}

// invariant: the rows are planted through the shelf of the memory the core opened: the record of each machine laid
// as Spwn's, unless the proof says it has none, then each row the proof hands.
export async function plant(
    shelf: Shelf | undefined,
    data: string,
    laid: readonly Laid[],
    planted: readonly Row[],
): Promise<Shelf> {
    if (shelf === undefined) {
        throw new TypeError('the program was never asked its besides');
    }
    const context = background();
    for (const one of laid.filter((guest) => guest.recorded !== false)) {
        await shelf.put(
            context,
            'machine.machines',
            one.name,
            recordOf(one, identityIn(data, one.name)),
        );
    }
    for (const row of planted) {
        await shelf.put(context, row.store, row.key, row.document);
    }
    return shelf;
}
