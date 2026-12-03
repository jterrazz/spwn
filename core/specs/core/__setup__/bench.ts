import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { compose } from '../../../core.ts';
import type { Grounds } from '../../../core.ts';
import { admitting, presenting } from '../../../engine/device/contract/presented.ts';
import type { Core, World } from '../../../engine/engine/composition.ts';
import { peered } from '../../../engine/engine/internal/application/peers.ts';
import { createSystem, realKernel } from '../../../engine/system/composition.ts';
import type { Kernel } from '../../../engine/system/contract/kernel.ts';
import type { Extension } from '../../../extension/extension.ts';
import type { Handler } from '../../../kernel/call/call.ts';
import { Program } from '../../../kernel/command/command.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import type { Context } from '../../../kernel/confirmation/context.ts';
import { from } from '../../../kernel/failure/mode.ts';

// value: every memory a proof opened, closed after it, and every folder it made, removed then.
const closing: (() => Promise<void>)[] = [];
const made: string[] = [];

afterEach(async () => {
    for (const closed of closing.splice(0)) {
        await closed();
    }
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const real = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

const system = createSystem(real);

// value: the device line a paired Mac of the proofs presents.
export const device =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z';

// value: the row of the book that paired Mac was admitted for, on every channel.
const paired = {
    channels: [],
    fingerprint: 'SHA256:proof',
    name: 'mini',
    paired: '1970-01-01T00:00:00Z',
};

// value: what a proof saw the composed core reach: each part of the kernel root is made over, each part of the system
// the hypervisor is opened on, and each folder the grounds were asked to open.
export type Spied = {
    readonly folders: string[];
    readonly kernel: string[];
    readonly system: string[];
};

// value: a core of the proofs: composed as the shipped engine composes it over folders of its own, its memory open; the
// command line that asks it, each of its calls asked at This Mac or by a paired Mac through the door's two refusals,
// and what it reached.
export type Bench = {
    readonly calls: readonly Handler[];
    readonly core: Core;
    readonly far: (name: string, input: unknown) => Promise<string>;
    readonly home: string;
    readonly run: (...args: readonly string[]) => Promise<readonly [number, string, string]>;
    readonly spied: Spied;
    readonly state: string;
};

// value: a folder of the proof's own, removed after it.
export function scratch(name: string): string {
    const temporary = realpathSync(tmpdir());
    const folder = mkdtempSync(join(temporary, `${name}-`));
    made.push(folder);
    return folder;
}

function watched<Watched extends object>(watching: Watched, seen: string[]): Watched {
    return new Proxy(watching, {
        get: (target, key, receiver): unknown => {
            seen.push(String(key));
            return Reflect.get(target, key, receiver);
        },
    });
}

// value: what a call answered, or the code it failed with.
export async function answered(asked: Promise<unknown>): Promise<string> {
    try {
        return JSON.stringify(await asked);
    } catch (error) {
        return from(error).mode.code;
    }
}

// value: a call asked by a paired Mac, as the link's door asks it: a call not marked far, and a far call whose input
// names a path of the Mac that answers, are `link.local` before it runs.
export async function askedFar(
    calls: readonly Handler[],
    context: Context,
    name: string,
    input: unknown,
): Promise<string> {
    const handler = calls.find((one) => one.meta().name === name);
    if (handler === undefined) {
        throw new Error(`no call ${name}`);
    }
    const admitted = admitting(presenting(context, device), paired);
    return await answered(peered(handler).invoke(admitted, JSON.stringify(input)));
}

type Local = Extract<Awaited<ReturnType<typeof system.opened>>, { local: unknown }>['local'];

// value: the grounds of a proof in a home of its own: its data and project folders made, the folders it opens, the
// kernel and the system it is handed spied.
async function groundsOf(home: string, local: Local, spied: Spied): Promise<Grounds> {
    const data = join(home, 'data');
    const project = join(home, 'project');
    mkdirSync(data);
    mkdirSync(project);
    const kernel: Kernel = watched(real, spied.kernel);
    return {
        data,
        folder: async (root) => {
            spied.folders.push(root);
            return await local.files(root);
        },
        home: {
            homed: async () => ({ account: '', files: await local.files(home), path: home }),
            path: home,
        },
        hosting: {
            on: 'linux',
            wait: async () => {
                await Promise.resolve();
            },
        },
        kernel,
        project: { files: await local.files(project), path: project },
        self: '/usr/bin/true',
        state: join(home, 'state'),
        system: watched(system, spied.system),
    };
}

// invariant: the core is composed over the real kernel and system as the shipped engine composes them, in folders of
// the proof's own: a home with no marker, so no hypervisor is ever opened, the data, the state and the project.
export async function bench(
    extensions: readonly Extension[] = [],
    world: Partial<World> = {},
): Promise<Bench> {
    const home = scratch('core');
    const state = join(home, 'state');
    const opened = await system.opened(state, home);
    if ('refused' in opened) {
        throw new Error(opened.refused);
    }
    const spied: Spied = { folders: [], kernel: [], system: [] };
    const grounds = await groundsOf(home, opened.local, spied);
    const core = compose(
        { clock: { now: () => new Date(0) }, started: { pid: 0, since: '', socket: '' }, ...world },
        grounds,
        ...extensions,
    );
    const held = await opened.local.held(state);
    if (typeof held === 'string') {
        throw new TypeError(held);
    }
    closing.push(await core.remember(held, opened.local.uid));
    const program = new Program({ calls: core.calls, name: 'spwn' });
    return {
        calls: core.calls,
        core,
        far: async (name, input) => await askedFar(core.calls, background(), name, input),
        home,
        run: async (...args) => {
            const [exit, out, refused] = await program.told(background(), args);
            return [exit, out.trim(), refused] as const;
        },
        spied,
        state,
    };
}
