import { realKernel } from '@spwn/core/engine/system';
import type { Runner } from '@spwn/core/engine/system/contract';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { join } from 'node:path';

import { anew, composing, placesOf } from '../../shipped.ts';
import { local } from './ground.ts';

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// invariant: the Mac fleet uses the supplied runner for every program. The world has no real Mac services.
export async function shipped(home: string, mac?: Runner) {
    const shipping = { cwd: home, executable: join(home, 'spwn-next'), home, kernel, mac: false };
    const made = anew(shipping);
    const programs = mac ?? made.system.programs;
    const core = await composing(
        mac === undefined ? shipping : { ...shipping, mac: true, cwd: '/' },
        { ...made, system: { ...made.system, programs } },
        { ...made.world, programs },
        Promise.resolve([]),
    );
    if (core instanceof FailureError) {
        throw core;
    }
    const { state } = placesOf(home);
    const opened = await local(home, state);
    const folder = await opened.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    return { core, keep: made.keep, forget: await core.remember(folder, opened.uid) };
}
