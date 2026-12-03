import { packageData } from '@spwn/test/data';
import { composeMachine, defineSeed, macos } from '@spwn/test/double';
import type { Machine } from '@spwn/test/double';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { compose } from '../../../core.ts';
import type { Grounds } from '../../../core.ts';
import type { Core, Given, World } from '../../../engine/engine/composition.ts';
import { createSystem, realKernel } from '../../../engine/system/composition.ts';
import type { Installed, Runner, System } from '../../../engine/system/contract/local.ts';
import type { Extension } from '../../../extension/extension.ts';
import type { Handler } from '../../../kernel/call/call.ts';
import { Program } from '../../../kernel/command/command.ts';
import { leaf } from '../../../kernel/configuration/place.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import type { Row, Shelf } from '../../../kernel/record/record.ts';
import { marker } from '../../../machine/machine/composition.ts';
import { tartOf } from './tart.ts';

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

// value: the first bytes of a program of a Mac, which the engine's own `tart` is held to on the system it runs on.
const macho = [0xcf, 0xfa, 0xed, 0xfe];

// value: a machine of the proofs: its name, whether its guest runs, and whether the engine's memory holds the record
// that Spwn made it.
export type Laid = {
    readonly name: string;
    readonly recorded?: boolean;
    readonly running: boolean;
};

// value: a core of the proofs over machines that answer: composed as the shipped engine composes it, its own `tart` the
// emulator's double on a Mac of its systems behind the owner's marker, its memory open; the command line that asks
// it, the shelf of its memory, the folders it runs in, and every run of `tart` the double did not answer.
export type Fleet = {
    readonly asked: readonly (readonly string[])[];
    readonly calls: readonly Handler[];
    readonly core: Core;
    readonly double: Machine;
    readonly home: string;
    readonly project: string;
    readonly rows: () => Promise<readonly Row[]>;
    readonly run: (...args: readonly string[]) => Promise<readonly [number, string, string]>;
    readonly shelf: Shelf;
    readonly unanswered: string[];
};

function scratch(name: string): string {
    const temporary = realpathSync(tmpdir());
    const folder = mkdtempSync(join(temporary, `${name}-`));
    made.push(folder);
    return folder;
}

function lay(at: string, bytes: string | Uint8Array): void {
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, bytes);
}

// value: the engine's own `tart` placed as an install leaves it: its program, a Mac's, owned by the engine's account
// and closed to others, and the sum recorded beside it.
function placed(data: string): Installed {
    const bytes = new Uint8Array([...macho, 0, 0, 0, 0]);
    const sum = createHash('sha256').update(bytes).digest('hex');
    lay(join(data, 'tart/tart.app/Contents/MacOS/tart'), bytes);
    lay(join(data, 'tart/tart.sum'), `${sum}\n`);
    return {
        file: { dev: 1n, ino: 2n },
        folder: { dev: 1n, ino: 3n },
        folderOwner: 'self',
        folderPermissions: 0o755,
        head: new Uint8Array(macho),
        owner: 'self',
        path: join(data, 'tart/tart.app/Contents/MacOS/tart'),
        permissions: 0o755,
    };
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
    };
}

type Local = Extract<Awaited<ReturnType<typeof system.opened>>, { local: unknown }>['local'];

// value: the grounds of a proof in a home of its own that holds the owner's marker, its data, state and project
// folders made, and the program's besides asked for the shelf alone.
async function groundsOf(
    home: string,
    local: Local,
    parts: { readonly kept: (given: Given) => void; readonly system: System },
): Promise<Grounds> {
    const data = join(home, leaf);
    const project = join(home, 'project');
    mkdirSync(project);
    return {
        beside: (given) => {
            parts.kept(given);
            return {};
        },
        data,
        folder: async (root) => await local.files(root),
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
        kernel: real,
        project: { files: await local.files(project), path: project },
        self: '/usr/bin/true',
        state: join(home, 'state'),
        system: parts.system,
    };
}

const encoder = new TextEncoder();

// value: the record of a machine Spwn made, as the machine brick keeps it.
function recordOf(name: string): Uint8Array {
    return encoder.encode(
        JSON.stringify({
            image: 'base',
            kind: 'machine-record',
            made: '2026-11-30T00:00:00Z',
            name,
            system: 'linux',
        }),
    );
}

// invariant: the core is composed over the real kernel, its own `tart` the emulator's double on a Mac holding a guest
// for each machine laid, the running ones held by a run of `tart`, in a home of the proof's own that holds the owner's
// marker; the memory holds the record of each machine laid as Spwn's, and the rows a proof plants before any call.
export async function fleet(
    laid: readonly Laid[],
    options: {
        readonly extensions?: readonly Extension[];
        readonly planted?: readonly Row[];
        readonly world?: Partial<World>;
    } = {},
): Promise<Fleet> {
    const home = scratch('fleet');
    lay(join(home, marker), '');
    const data = join(home, leaf);
    const found = placed(data);
    const double = guestsOf(data, laid);
    const seen = { asked: [] as string[][], unanswered: [] as string[] };
    const state = join(home, 'state');
    const opened = await system.opened(state, home);
    if ('refused' in opened) {
        throw new Error(opened.refused);
    }
    const given: { shelf?: Shelf } = {};
    const runner = tartOf(double, { binary: found.path, guests: join(data, 'vms') }, seen);
    const grounds = await groundsOf(home, opened.local, {
        kept: (handed) => {
            given.shelf = handed.shelf;
        },
        system: systemOf(found, runner),
    });
    const core = compose(
        {
            clock: { now: () => new Date('2026-11-30T00:00:00Z') },
            started: { pid: 0, since: '', socket: '' },
            ...options.world,
        },
        grounds,
        ...(options.extensions ?? []),
    );
    const held = await opened.local.held(state);
    if (typeof held === 'string') {
        throw new TypeError(held);
    }
    closing.push(await core.remember(held, opened.local.uid));
    const shelf = await plant(given.shelf, laid, options.planted ?? []);
    const program = new Program({ calls: core.calls, name: 'spwn' });
    return {
        ...seen,
        calls: core.calls,
        core,
        double,
        home,
        project: join(home, 'project'),
        rows: async () => await shelf.all(background()),
        run: async (...args) => {
            const [exit, out, refused] = await program.told(background(), args);
            return [exit, out.trim(), refused] as const;
        },
        shelf,
    };
}

// value: the double of `tart` on a Mac of the emulator, holding a guest of each machine laid, the running ones held by
// a run of `tart`; each guest's configuration laid in the engine's folder of guests too, where the engine reads it.
function guestsOf(data: string, laid: readonly Laid[]): Machine {
    const configs = laid.map((one) => [`.tart/vms/${one.name}/config.json`, '{}\n'] as const);
    for (const one of laid) {
        lay(join(data, 'vms', one.name, 'config.json'), '{}\n');
    }
    const seed = defineSeed({ files: Object.fromEntries(configs) });
    const double = composeMachine(macos, { data: packageData(), seeds: [seed] });
    for (const one of laid.filter((guest) => guest.running)) {
        double.serve({ env: { MACHINE: one.name }, process: 'held', program: 'tart' });
    }
    return double;
}

// invariant: the rows are planted through the shelf of the memory the core opened: the record of each machine laid
// as Spwn's, unless the proof says it has none, then each row the proof hands.
async function plant(
    shelf: Shelf | undefined,
    laid: readonly Laid[],
    planted: readonly Row[],
): Promise<Shelf> {
    if (shelf === undefined) {
        throw new TypeError('the program was never asked its besides');
    }
    const context = background();
    for (const one of laid.filter((guest) => guest.recorded !== false)) {
        await shelf.put(context, 'machine.machines', one.name, recordOf(one.name));
    }
    for (const row of planted) {
        await shelf.put(context, row.store, row.key, row.document);
    }
    return shelf;
}
