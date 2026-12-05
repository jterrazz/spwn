import { example } from '@spwn/extensions/example';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { adapted, on as placedOn } from '../../../../../../extension/adapter.ts';
import { defineCall } from '../../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../../extension/extension.ts';
import type { Extension } from '../../../../../../extension/extension.ts';
import type { Key } from '../../../../../../extension/key.ts';
import type { Handler } from '../../../../../../kernel/call/call.ts';
import { Program } from '../../../../../../kernel/command/command.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../../kernel/schema/schema.ts';
import { noMachine, notGranted } from '../../../../../host/host.ts';
import { createSystem, realKernel } from '../../../../../system/composition.ts';
import { over } from '../../../../composition.ts';
import type { Core, Spaces } from '../../../../composition.ts';

// value: whether a probe is on for the machine it is asked of, as its handle says.
const turned = wire.document('', { on: wire.bool() });

// value: the file that decided in place of the switch an extension turned for itself, empty when none did.
const owned = wire.document('', { file: wire.text() });

const asked = {
    answers: turned,
    errors: [],
    example: 'probe turned dev',
    inputs: {},
    mark: 'reads',
    name: 'probe.turned',
    summary: 'Say whether the probe is on for a machine.',
} as const;

// value: a probe that answers, for the machine it is asked of, whether it is on there, as its handle says.
function probe(): Extension {
    return {
        calls: [
            defineCall({
                declaration: asked,
                run: async (context, machine) => ({ on: await machine.turnedOn(context) }),
                command: { on: 'machine', refuses: [] },
            }),
        ],
        name: 'probe',
        space: machineSpace,
        summary: 'A part of the proofs that says whether it is on.',
    };
}

const chosenTurned = {
    ...asked,
    example: 'chosen turned --on dev',
    name: 'chosen.turned',
    summary: 'Say whether the chosen probe is on for a machine.',
} as const;

const chosenEnable = {
    answers: owned,
    confirm: () => ({ consequence: 'the machine, which the probe now reaches' }),
    errors: [],
    example: 'chosen enable --on dev',
    inputs: {},
    mark: 'confirm',
    name: 'chosen.enable',
    summary: 'Turn the chosen probe on for a machine.',
} as const;

// value: a probe off on every machine until its owner turns it on there, which turns its own switch once the name of
// the machine is typed again, and answers the file that decides in its place.
function chosen(): Extension {
    return {
        calls: [
            defineCall({
                declaration: chosenTurned,
                run: async (context, machine) => ({
                    on: await machine.turnedOn(context),
                }),
                command: { on: 'machine', refuses: [] },
            }),
            defineCall({
                declaration: chosenEnable,
                run: async (context, machine) => ({
                    file: await machine.turn(context, true),
                }),
                command: {
                    names: true,
                    on: 'machine',
                    question: {
                        detail: 'The probe reaches the machine.',
                        loses: 'Nothing.',
                        title: 'Turn the probe on?',
                    },
                    refuses: [],
                },
            }),
        ],
        name: 'chosen',
        opt: true,
        space: machineSpace,
        summary: 'A part of the proofs that is off until it is turned on.',
    };
}

const reached = {
    ...asked,
    answers: wire.document('', { output: wire.text() }),
    errors: [notGranted],
    example: 'reach run dev',
    name: 'reach.run',
    summary: 'Run a command on a machine, granted nothing.',
} as const;

// value: a part granted nothing, off until it is turned on, that runs a command on the machine it is asked of.
function reach(): Extension {
    return {
        calls: [
            defineCall({
                declaration: reached,
                run: async (context, machine) => {
                    const ran = await machine.run(context, 'uname');
                    return { output: ran.output };
                },
                command: { on: 'machine', refuses: [] },
            }),
        ],
        name: 'reach',
        opt: true,
        space: machineSpace,
        summary: 'A part of the proofs granted nothing.',
    };
}

// value: a part of This Mac alone, whose one job does nothing.
function local(): Extension {
    return {
        adapters: [adapted('power', [placedOn('macos.host')])],
        jobs: [{ name: 'tick', run: async () => await Promise.resolve() }],
        name: 'local',
        space: machineSpace,
        summary: 'A part of the proofs that runs on This Mac alone.',
    };
}

// value: what the watcher did, in its order: `check <machine>` for a check read, `job <machine>` for a job run, and
// `leaves <machine>` for what it let go.
export const watched: string[] = [];

// value: a part that holds something alive on a machine: its check and its job each write down that they ran, and it
// lets go what it holds as its switch turns off there.
function watcher(): Extension {
    return {
        checks: [
            {
                name: 'watching',
                read: async (_context, machine) => {
                    watched.push(`check ${machine.name()}`);
                    return await Promise.resolve([
                        { repair: 'look at it', says: `${machine.name()} is watched` },
                    ]);
                },
            },
        ],
        jobs: [
            {
                every: 2,
                name: 'watch',
                run: async (_context, machine) => {
                    watched.push(`job ${machine.name()}`);
                    await Promise.resolve();
                },
            },
        ],
        leaves: async (_context, machine) => {
            watched.push(`leaves ${machine.name()}`);
            await Promise.resolve();
        },
        name: 'watcher',
        space: machineSpace,
        summary: 'A part of the proofs that holds something alive on a machine.',
    };
}

// value: one machine, `dev`, and what the file it follows declares: nothing when `follows` is empty.
export type Ground = { follows: string; declared: string };

export type Run = (...args: readonly string[]) => Promise<readonly [number, string, string]>;

// value: every memory a proof opened, closed after it, and every folder it made, removed then.
const opened: (() => Promise<void>)[] = [];
const made: string[] = [];

afterEach(async () => {
    for (const closed of opened.splice(0)) {
        await closed();
    }
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the space the proofs hand the engine: one machine, `dev`, and the file it follows as the ground says.
function spacesOf(on: Ground, keys: (given: readonly Key[]) => void): Spaces {
    return {
        declared: () => async (_context, _machine, key) =>
            await Promise.resolve(
                on.follows === '' || key !== 'extensions'
                    ? (['', '', on.follows !== ''] as const)
                    : ([on.follows, on.declared, true] as const),
            ),
        fleet: () => ({
            locate: async (_context, name) => {
                if (name !== 'dev') {
                    throw noMachine.of(name);
                }
                await Promise.resolve();
            },
            names: async () => await Promise.resolve(['dev']),
        }),
        parts: (given) => {
            keys(given.keys);
            return [];
        },
    };
}

// invariant: the engine is composed over the specimen, the probe and the chosen probe, its memory opened in a folder
// of the proof's own, and asked as the command line asks it.
export async function composed(on: Ground): Promise<{
    readonly beats: Core['beats'];
    readonly calls: readonly Handler[];
    readonly key: () => Key;
    readonly run: Run;
}> {
    let keys: readonly Key[] = [];
    const core = over(
        { started: { pid: 0, since: '', socket: '' } },
        spacesOf(on, (given) => {
            keys = given;
        }),
        example(),
        probe(),
        chosen(),
        reach(),
        local(),
        watcher(),
    );
    watched.splice(0);
    const temporary = realpathSync(tmpdir());
    const scratch = mkdtempSync(join(temporary, 'switches-'));
    made.push(scratch);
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
    const context = background();
    return {
        beats: core.beats,
        calls: core.calls,
        key: () => {
            const found = keys.find((one) => one.name === 'extensions');
            if (found === undefined) {
                throw new Error('the engine gives no key `extensions` to the file');
            }
            return found;
        },
        run: async (...args) => {
            const [exit, answered, refused] = await program.told(context, args);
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
