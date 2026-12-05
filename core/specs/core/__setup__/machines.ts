import type { Machine } from '@spwn/test/double';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { compose } from '../../../core.ts';
import type { Besides, Grounds } from '../../../core.ts';
import { Anchor } from '../../../engine/device/specs/device/__setup__/anchor.adapter.ts';
import { Key } from '../../../engine/device/specs/device/__setup__/key.ts';
import { Presence } from '../../../engine/device/specs/device/__setup__/presence.ts';
import type { Core, Given, World } from '../../../engine/engine/composition.ts';
import { createSystem, realKernel } from '../../../engine/system/composition.ts';
import type { Kernel } from '../../../engine/system/contract/kernel.ts';
import type { Installed, Runner, System } from '../../../engine/system/contract/local.ts';
import type { Extension } from '../../../extension/extension.ts';
import type { Handler } from '../../../kernel/call/call.ts';
import { Program } from '../../../kernel/command/command.ts';
import { leaf } from '../../../kernel/configuration/place.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import type { Row, Shelf } from '../../../kernel/record/record.ts';
import { marker } from '../../../machine/machine/composition.ts';
import { guestsOf, lay, placed, plant } from './laid.ts';
import type { Laid } from './laid.ts';
import { moving, tartOf } from './tart.ts';
import type { Guests, Seen } from './tart.ts';

// value: every memory a proof opened, closed after it, every folder it made, removed then, and the runs of `tart` the
// double of each of its fleets did not answer.
const closing: (() => Promise<void>)[] = [];
const made: string[] = [];
const unheard: (readonly string[])[] = [];

// invariant: what every file of proofs over a fleet runs after each proof, registered in that file: a hook of this
// module would be bound to the first file that loads it alone. The memories are closed and the folders removed first,
// then the proof fails if the double of `tart` was asked a run it did not answer.
export async function released(): Promise<void> {
    for (const closed of closing.splice(0).toReversed()) {
        await closed();
    }
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
    const left = unheard.splice(0).flat();
    if (left.length > 0) {
        throw new Error(`the double of tart was asked runs it did not answer: ${left.join('; ')}`);
    }
}

// value: what a proof ends with, before the memories opened before it are closed.
export function ending(end: () => Promise<void> | void): void {
    closing.push(async () => {
        await end();
    });
}

const real = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

const system = createSystem(real);

// value: what a proof saw the composed core reach of this Mac: each part of the kernel its one root is made over, and
// each folder the grounds were asked to open.
export type Spied = {
    readonly folders: string[];
    readonly kernel: string[];
};

// value: a core of the proofs over machines that answer: composed as the shipped engine composes it, its own `tart` the
// emulator's double on a Mac of its systems, behind the owner's marker unless the proof says the home holds none, its
// memory open and the doors of its devices a Mac's; the command line that asks it, the shelf of its memory, the
// folders it runs in, what it reached of this Mac, the key of its device, every run of `tart` and each one the double
// did not answer.
export type Fleet = {
    readonly asked: readonly (readonly string[])[];
    readonly calls: readonly Handler[];
    readonly core: Core;
    readonly double: Machine;
    readonly home: string;
    readonly key: Key;
    readonly project: string;
    readonly rows: () => Promise<readonly Row[]>;
    readonly run: (...args: readonly string[]) => Promise<readonly [number, string, string]>;
    readonly shelf: Shelf;
    readonly spied: Spied;
    readonly state: string;
    readonly unanswered: string[];
};

// value: a folder of the proof's own, removed after it.
export function scratch(name: string): string {
    const temporary = realpathSync(tmpdir());
    const folder = mkdtempSync(join(temporary, `${name}-`));
    made.push(folder);
    return folder;
}

// value: the system the composition root hands, its installs and its programs those of the emulator's Mac.
function systemOf(found: Installed, programs: Runner): System {
    return {
        installs: {
            installed: async (_context, path) =>
                await Promise.resolve(path === found.path ? found : undefined),
        },
        looked: async (where) => await system.looked(where),
        opened: async (state, home) => await system.opened(state, home),
        programs,
        standing: async (state, home) => await system.standing(state, home),
    };
}

type Local = Extract<Awaited<ReturnType<typeof system.opened>>, { local: unknown }>['local'];

// invariant: every part of the kernel the core reaches is seen, and its clock is the one the proof moves where it does.
function watched(kernel: Kernel, seen: string[], moved: Kernel['clock']): Kernel {
    return new Proxy(kernel, {
        get: (target, key, receiver): unknown => {
            seen.push(String(key));
            return key === 'clock' ? moved : Reflect.get(target, key, receiver);
        },
    });
}

// value: what a proof lays beside its machines: parts, rows planted, fields of the world, the guests the double cannot
// stand, what the program composes beside the core over the files of the project and what the engine gives it, a home
// that holds no marker, whether this computer is a Mac, and a span in milliseconds: once a guest holds a command, the
// proof moves the kernel's clock past every wait longer than it.
export type Options = {
    readonly besides?: (project: Grounds['project']['files'], given: Given) => Besides;
    readonly extensions?: readonly Extension[];
    readonly guests?: Guests;
    readonly mac?: boolean;
    readonly passes?: number;
    readonly planted?: readonly Row[];
    readonly unmarked?: boolean;
    readonly world?: Partial<World>;
};

// value: the grounds of a proof in a home of its own, its data, state and project folders made, the kernel its root is
// made over and the folders it opens spied, and the program's besides those the proof hands, asked for the shelf too.
async function groundsOf(
    home: string,
    local: Local,
    parts: {
        readonly besides: Options['besides'];
        readonly kept: (given: Given) => void;
        readonly clock: Kernel['clock'];
        readonly spied: Spied;
        readonly system: System;
    },
): Promise<Grounds> {
    const project = join(home, 'project');
    mkdirSync(project);
    const files = await local.files(project);
    return {
        beside: (given) => {
            parts.kept(given);
            return parts.besides?.(files, given) ?? {};
        },
        data: join(home, leaf),
        folder: async (root) => {
            parts.spied.folders.push(root);
            return await local.files(root);
        },
        home: {
            homed: async () => ({ account: '', files: await local.files(home), path: home }),
            path: home,
        },
        hosting: {
            on: 'darwin',
            wait: async () => {
                await Promise.resolve();
            },
        },
        kernel: watched(real, parts.spied.kernel, parts.clock),
        project: { files, path: project },
        self: '/usr/bin/true',
        state: join(home, 'state'),
        system: parts.system,
    };
}

// value: the home of a proof opened as the shipped engine opens its own: the door of its files, and its state folder
// held.
async function openedIn(home: string): Promise<{
    readonly held: Parameters<Core['remember']>[0];
    readonly local: Local;
}> {
    const state = join(home, 'state');
    const opened = await system.opened(state, home);
    if ('refused' in opened) {
        throw new Error(opened.refused);
    }
    const held = await opened.local.held(state);
    if (typeof held === 'string') {
        throw new TypeError(held);
    }
    return { held, local: opened.local };
}

// value: what a proof sees of the engine's own `tart`, its runs the double did not answer kept for the end of the proof,
// and the moment a guest first holds a command.
function seeing(): { readonly holding: Promise<boolean>; readonly seen: Seen } {
    const holding = Promise.withResolvers<boolean>();
    const holds = (): void => {
        holding.resolve(true);
    };
    const seen: Seen = { asked: [], ending: [], holds, unanswered: [] };
    unheard.push(seen.unanswered);
    return { holding: holding.promise, seen };
}

// invariant: the core is composed over the real kernel, its own `tart` the emulator's double on a Mac holding a guest
// for each machine laid, the running ones held by a run of `tart`, in a home of the proof's own that holds the owner's
// marker unless the proof says none; the memory holds the record of each machine laid as Spwn's, and the rows a proof
// plants before any call.
export async function fleet(laid: readonly Laid[], options: Options = {}): Promise<Fleet> {
    const home = scratch('fleet');
    if (options.unmarked !== true) {
        lay(join(home, marker), '');
    }
    const data = join(home, leaf);
    const found = placed(data);
    const double = guestsOf(data, laid);
    const { holding, seen } = seeing();
    const spied: Spied = { folders: [], kernel: [] };
    const { held, local } = await openedIn(home);
    const given: { shelf?: Shelf } = {};
    const place = { binary: found.path, guests: join(data, 'vms') };
    const grounds = await groundsOf(home, local, {
        besides: options.besides,
        kept: (handed) => {
            given.shelf = handed.shelf;
        },
        clock:
            options.passes === undefined ? real.clock : moving(real.clock, options.passes, holding),
        spied,
        system: systemOf(found, tartOf(double, place, seen, options.guests)),
    });
    const key = new Key();
    const core = compose(
        {
            clock: { now: () => new Date('2026-11-30T00:00:00Z') },
            devices: { anchor: new Anchor(), key, presence: new Presence() },
            started: { pid: 0, since: '', socket: '' },
            ...options.world,
        },
        options.mac === true ? { ...grounds, mac: true } : grounds,
        ...(options.extensions ?? []),
    );
    closing.push(await core.remember(held, local.uid));
    ending(() => {
        for (const ended of seen.ending.splice(0)) {
            ended();
        }
    });
    const shelf = await plant(given.shelf, laid, options.planted ?? []);
    spied.folders.splice(0);
    spied.kernel.splice(0);
    return {
        ...asking(core, shelf),
        asked: seen.asked,
        double,
        home,
        key,
        project: join(home, 'project'),
        spied,
        state: join(home, 'state'),
        unanswered: seen.unanswered,
    };
}

// value: how a proof asks the core it composed: its calls, its command line, and the rows of its memory.
function asking(
    core: Core,
    shelf: Shelf,
): Pick<Fleet, 'calls' | 'core' | 'rows' | 'run' | 'shelf'> {
    const program = new Program({ calls: core.calls, name: 'spwn' });
    return {
        calls: core.calls,
        core,
        rows: async () => await shelf.all(background()),
        run: async (...args) => {
            const [exit, out, refused] = await program.told(background(), args);
            return [exit, out.trim(), refused] as const;
        },
        shelf,
    };
}
