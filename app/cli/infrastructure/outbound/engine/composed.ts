import type { realKernel } from '@spwn/core/engine/system';
import type { Handler } from '@spwn/core/kernel/call/call';
import type { Program } from '@spwn/core/kernel/command/command';
import { socket } from '@spwn/core/kernel/configuration/place';
import { join } from 'node:path';

import { Socket } from './engine.ts';
import type { Bound } from './engine.ts';

// value: the engine of this home, asked through its socket below the place of the program's state, its answers read by
// the program that declares them; a home with no place has none.
export function engineAt(given: {
    readonly bound: Bound;
    readonly kernel: Pick<ReturnType<typeof realKernel>, 'boot' | 'self'>;
    readonly listing: readonly Handler[];
    readonly place: string;
    readonly program: Program;
}): Socket {
    const { bound, kernel, listing, place, program } = given;
    return new Socket({
        bound,
        listing,
        look: async (path) => {
            const looked = await kernel.boot.lstat(path);
            return 'value' in looked ? looked.value : undefined;
        },
        path: place === '' ? '' : join(place, socket),
        program,
        uid: kernel.self.uid,
    });
}
