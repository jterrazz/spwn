import type { realKernel } from '@spwn/core/engine/system';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Program } from '@spwn/core/kernel/command/command';
import { door, socket } from '@spwn/core/kernel/configuration/place';
import { dialled } from '@spwn/engine/dialled';
import { join } from 'node:path';

import { UnopenedError } from '../../../application/gateway/engine.ts';
import type { Desktop, Engine } from '../../../application/gateway/engine.ts';
import { Socket } from './engine.ts';
import type { Bound } from './engine.ts';
import { patient } from './patient.ts';

type Asked = {
    readonly bound: Bound;
    readonly kernel: Kernel;
    readonly listing: readonly Handler[];
    readonly place: string;
    readonly program: Program;
};

type Kernel = Pick<ReturnType<typeof realKernel>, 'boot' | 'self'>;

// invariant: this computer is a guest of a Mac only when the socket of a door stands in its folder, both its user's
// alone. The folder is no sign by itself: an engine keeps its own native library under that name on every computer.
async function inGuest(kernel: Kernel, place: string): Promise<boolean> {
    if (place === '') {
        return false;
    }
    const ours = async (path: string, kind: string, mode: number): Promise<boolean> => {
        const looked = await kernel.boot.lstat(path);
        return (
            'value' in looked &&
            looked.value.kind === kind &&
            looked.value.uid === kernel.self.uid &&
            looked.value.mode % 0o1000 === mode
        );
    };
    const folder = join(place, door);
    return (
        (await ours(folder, 'folder', 0o700)) && (await ours(join(folder, socket), 'socket', 0o600))
    );
}

// value: the app of a guest, which is on its Mac: nothing in the guest opens it.
const onTheMac: Desktop = {
    open: async () => {
        await Promise.reject(
            new UnopenedError('Spwn runs on the Mac of this machine', 'open Spwn on the Mac'),
        );
    },
};

// value: the engine of this home, asked through its socket below the place of the program's state, its answers read by
// the program that declares them; a home with no place has none. In a guest it is the engine of its Mac, asked through
// the door alone, and one that says nothing is given up on.
function engineAt(given: Asked, guest: boolean): Socket {
    const { bound, kernel, listing, place, program } = given;
    return new Socket({
        bound,
        ...(guest ? patient(dialled) : {}),
        listing,
        look: async (path) => {
            const looked = await kernel.boot.lstat(path);
            return 'value' in looked ? looked.value : undefined;
        },
        path: place === '' ? '' : join(place, ...(guest ? [door] : []), socket),
        program,
        uid: kernel.self.uid,
    });
}

// value: what a command typed here asks, and whether here is a guest. On a Mac it is the engine, what answers without
// it and the app; in a guest the engine of its Mac alone, since a guest never starts an engine nor opens an app.
export async function askedHere(
    given: Asked,
    onMac: { readonly alone: Engine; readonly desktop: Desktop },
): Promise<{
    readonly guest: boolean;
    readonly ports: { readonly alone?: Engine; readonly desktop: Desktop; readonly engine: Socket };
}> {
    const guest = await inGuest(given.kernel, given.place);
    const beside = guest ? { desktop: onTheMac } : onMac;
    return { guest, ports: { ...beside, engine: engineAt(given, guest) } };
}
