import { noFile, noFolder } from '../../../../engine/system/contract/errors.ts';
import type { Files, Seen } from '../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { config, declared, knownHosts, own, undeclared } from '../domain/ssh.ts';
import type { Places, Reachable } from '../domain/ssh.ts';
import { is } from './packed.ts';

// value: the files of Spwn's own ssh, by their names in the folder of the program's state, and the most bytes one of
// them is read at.
export const sshFolder = 'ssh';
export const configFile = 'ssh/config';
export const includedFile = 'ssh/included';
export const knownFile = 'ssh/known_hosts';
export const deviceFile = 'ssh/device.pub';
const most = 1024 * 1024;

const encoder = new TextEncoder();

// value: what Spwn's own ssh files are written from: the machines its records pin, the owner's own ssh
// configuration, this Mac's device key's public line, empty when there is none, and where the files lie.
export type Spelled = {
    readonly device: string;
    readonly his: string;
    readonly machines: readonly Reachable[];
    readonly places: Places;
};

function same(one: Uint8Array, other: Uint8Array): boolean {
    return one.length === other.length && one.every((byte, at) => byte === other[at]);
}

async function rewritten(
    context: Context,
    state: Files,
    name: string,
    text: string,
): Promise<void> {
    const data = encoder.encode(text);
    let seen: Seen = { sum: '', there: false };
    try {
        const got = await state.read(context, name, most);
        if (same(got.bytes, data)) {
            return;
        }
        ({ seen } = got);
    } catch (error) {
        if (!is(error, noFile) && !is(error, noFolder)) {
            throw error;
        }
    }
    await state.write(context, name, { data, mode: 0o600, seen });
}

// invariant: Spwn's own configuration, the one the owner's `Include` reads, its known hosts and the device key's
// public file are written from the records alone, each machine by the host key its record pins, in the folder `ssh`
// of the program's state, closed to others, each file 0600, and only a file whose bytes change is written. A folder or
// a file already there keeps its mode through a write, so each is tightened at every spell, the folder before its
// files: one left loose is closed again, and one that is a link is refused, what it names left as it was. Spwn's own
// configuration holds a block for every machine pinned and ends closed, so a name with no block is dialed nowhere; the
// one his `Include` reads holds none for a name his own file declares, so his own ssh keeps his settings for it.
export async function spell(context: Context, state: Files, given: Spelled): Promise<void> {
    const kept = undeclared(given.machines, declared(given.his), given.places.hosts);
    await state.private(context, sshFolder);
    await state.tighten(context, sshFolder);
    const files: readonly (readonly [string, string])[] = [
        [configFile, own(given.machines, given.places)],
        [includedFile, config(kept, given.places)],
        [knownFile, knownHosts(given.machines)],
        [deviceFile, given.device === '' ? '' : `${given.device}\n`],
    ];
    for (const [name, text] of files) {
        await rewritten(context, state, name, text);
        await state.tighten(context, name);
    }
}
