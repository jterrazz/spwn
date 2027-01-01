import { login } from '@spwn/core';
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
import { loginThrough } from './through.ts';

type Asked = {
    readonly bound: Bound;
    readonly guest: boolean;
    readonly kernel: Kernel;
    readonly listing: readonly Handler[];
    readonly place: string;
    readonly program: Program;
};

type Kernel = Pick<ReturnType<typeof realKernel>, 'boot' | 'self'>;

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
// the door alone, and one that says nothing is given up on. Both sockets are dialled only when `trusted` allows them.
function engineAt(given: Asked): Socket {
    const { bound, guest, kernel, listing, place, program } = given;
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

// value: what a command typed here asks. On a Mac it is the engine, what answers without it and the app; in a guest the
// engine of its Mac alone, whether its door is there or not, and never an engine or an app of the guest's own; and the ssh
// that enters a machine from here, which in a guest goes through that door.
export function askedHere(
    given: Asked,
    onMac: { readonly alone: Engine; readonly desktop: Desktop },
): {
    readonly alone?: Engine;
    readonly desktop: Desktop;
    readonly engine: Socket;
    readonly login: typeof login;
} {
    const { guest, kernel, place } = given;
    const beside = guest
        ? { desktop: onTheMac, login: loginThrough(place, kernel.self.executable) }
        : { ...onMac, login };
    return { ...beside, engine: engineAt(given) };
}
