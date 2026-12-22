import { onTestFinished } from 'bun:test';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Handler } from '../../../../../kernel/call/call.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { createSystem, realKernel } from '../../../../system/composition.ts';
import type { Core } from '../../../composition.ts';

// value: every memory a proof opened, closed after it, and every folder it made, removed then.
const closing: (() => Promise<void>)[] = [];
const made: string[] = [];

// invariant: each test that makes one ends with this. A hook of this module would run for the first file that imports
// it alone, and leave what every later file made.
async function tidied(): Promise<void> {
    for (const closed of closing.splice(0)) {
        await closed();
    }
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
}

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: a folder of the proof's own, removed after it.
export function scratch(name: string): string {
    const temporary = realpathSync(tmpdir());
    const folder = mkdtempSync(join(temporary, `${name}-`));
    made.push(folder);
    onTestFinished(tidied);
    return folder;
}

// value: the door to the files of a home, opened by the system beside the folder of the engine's state in it.
export async function doorOf(home: string): ReturnType<ReturnType<typeof createSystem>['opened']> {
    return await createSystem(kernel).opened(join(home, '.local/state/spwn-next'), home);
}

export type Run = (...args: readonly string[]) => Promise<readonly [number, string, string]>;

// invariant: the engine's memory is opened in a folder of the proof's own and closed after it, and the engine is asked
// as the command line asks it.
export async function opened(
    core: Core,
): Promise<{ readonly calls: readonly Handler[]; readonly run: Run }> {
    const folder = scratch('engine');
    const state = join(folder, 'state');
    const told = await createSystem(kernel).opened(state, folder);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    const held = await told.local.held(state);
    if (typeof held === 'string') {
        throw new TypeError(held);
    }
    closing.push(await core.remember(held, told.local.uid));
    const program = new Program({ calls: core.calls, name: 'spwn' });
    return {
        calls: core.calls,
        run: async (...args) => {
            const [exit, answered, refused] = await program.told(background(), args);
            return [exit, answered.trim(), refused] as const;
        },
    };
}

const remembering = new WeakSet<Core>();

// value: an engine whose memory is opened once, however many calls a proof asks of it: whether a part is on is read
// there, and a part whose switch cannot be read is not run.
export async function awake(core: Core): Promise<Core> {
    if (!remembering.has(core)) {
        remembering.add(core);
        await opened(core);
    }
    return core;
}
