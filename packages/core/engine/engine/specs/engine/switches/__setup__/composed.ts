import { example } from '@spwn/extensions/example';
import { onTestFinished } from 'bun:test';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Extension } from '../../../../../../extension/extension.ts';
import type { Key } from '../../../../../../extension/key.ts';
import { thisMac } from '../../../../../../extension/machine.ts';
import type { Handler } from '../../../../../../kernel/call/call.ts';
import { Program } from '../../../../../../kernel/command/command.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { noMachine } from '../../../../../host/host.ts';
import { createSystem, realKernel } from '../../../../../system/composition.ts';
import { over } from '../../../../composition.ts';
import type { Core, Spaces } from '../../../../composition.ts';
import { chosen, local, probe, reach } from './parts.ts';
import { holds, watched, watcher } from './watcher.ts';

// value: one machine, `dev`, and what the file it follows declares: nothing when `follows` is empty.
export type Ground = { follows: string; declared: string; stopped?: boolean };

export type Run = (...args: readonly string[]) => Promise<readonly [number, string, string]>;

// value: every memory a proof opened, closed after it, and every folder it made, removed then.
const opened: (() => Promise<void>)[] = [];
const made: string[] = [];

// invariant: each test that makes one ends with this. A hook of this module would run for the first file that imports
// it alone, and leave what every later file made.
async function tidied(): Promise<void> {
    for (const closed of opened.splice(0)) {
        await closed();
    }
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
}

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the keys of a file and the lines of the overview, as the engine hands them to a space.
type Handed = Pick<Parameters<NonNullable<Spaces['parts']>>[0], 'briefs' | 'keys'>;

// value: the space the proofs hand the engine: one machine, `dev`, This Mac found beside it, and the file it follows
// as the ground says.
function spacesOf(on: Ground, handed: (given: Handed) => void): Spaces {
    return {
        declared: () => async (_context, _machine, key) => {
            if (on.declared === 'gone' && key === 'extensions') {
                throw new Error('the file is gone');
            }
            return await Promise.resolve(
                on.follows === '' || key !== 'extensions'
                    ? (['', '', on.follows !== ''] as const)
                    : ([on.follows, on.declared, true] as const),
            );
        },
        fleet: () => ({
            locate: async (_context, name) => {
                if (name.toLowerCase() !== 'dev' && name !== thisMac) {
                    throw noMachine.of(name);
                }
                return await Promise.resolve(name === thisMac ? name : 'dev');
            },
            listed: async () => await Promise.resolve([thisMac, 'dev']),
            names: async () => await Promise.resolve(['dev']),
            stopped: async () => await Promise.resolve(on.stopped === true),
        }),
        parts: (given) => {
            handed(given);
            return [];
        },
    };
}

// invariant: the engine is composed over the specimen, the probe and the chosen probe, its memory opened in a folder
// of the proof's own, and asked as the command line asks it; `more` are the parts a proof adds.
export async function composed(
    on: Ground,
    ...more: readonly Extension[]
): Promise<{
    readonly beats: Core['beats'];
    readonly briefs: () => Handed['briefs'];
    readonly calls: readonly Handler[];
    readonly key: () => Key;
    readonly run: Run;
}> {
    let handed: Handed = { briefs: [], keys: [] };
    const core = over(
        { releasing: ['holder.guard'], started: { pid: 0, since: '', socket: '' } },
        spacesOf(on, (given) => {
            handed = given;
        }),
        example(),
        probe(),
        chosen(),
        reach(),
        local(),
        watcher(),
        ...more,
    );
    watched.splice(0);
    holds(false);
    const temporary = realpathSync(tmpdir());
    const scratch = mkdtempSync(join(temporary, 'switches-'));
    made.push(scratch);
    onTestFinished(tidied);
    const state = join(scratch, 'state');
    const told = await createSystem(kernel).opened(state, scratch);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    const folder = await told.local.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    opened.push(await core.remember(folder, told.local.uid));
    const program = new Program({ calls: core.calls, name: 'spwn' });
    return {
        beats: core.beats,
        briefs: () => handed.briefs,
        calls: core.calls,
        key: () => {
            const found = handed.keys.find((one) => one.name === 'extensions');
            if (found === undefined) {
                throw new Error('the engine gives no key `extensions` to the file');
            }
            return found;
        },
        run: async (...args) => {
            const [exit, answered, refused] = await program.told(background(), args);
            return [exit, answered.trim(), refused] as const;
        },
    };
}

// value: what a command answered, its exit, its answer and its refusal, as one value.
export async function toldOf(
    run: Run,
    ...args: readonly string[]
): Promise<readonly [number, string, string]> {
    const [exit, answered, refused] = await run(...args);
    return [exit, answered, refused];
}

// value: the answer of a command alone.
export async function answerOf(run: Run, ...args: readonly string[]): Promise<string> {
    const [, answered] = await run(...args);
    return answered;
}

// value: the memory as `memory dump` answers it.
export async function dumped(run: Run): Promise<string> {
    return await answerOf(run, 'memory', 'dump');
}

const keyed = /"key":"(?<key>[^"]*)"/gu;

// value: the keys of the rows a dump holds, in its order.
export function keysOf(dump: string): readonly string[] {
    return [...dump.matchAll(keyed)].map((one) => one.groups?.key ?? '');
}

// value: whether the tree lists the page on a machine.
export async function listedOn(run: Run, page: string): Promise<boolean> {
    const [exit, answered, refused] = await run('navigation', 'read');
    if (exit !== 0) {
        throw new Error(`navigation read: exit ${String(exit)}, refused ${refused}`);
    }
    return answered.includes(`"page":"${page}"`);
}
