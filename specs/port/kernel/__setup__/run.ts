import { realKernel } from '@spwn/core/engine/system';
import type { Call, KernelCase, KernelSystem } from '@spwn/specs/systems/kernel';
import { answerFor, isRecord, matches, refusedName } from '@spwn/specs/systems/kernel';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { apart, listed } from './apart.ts';
import { lay, loaded } from './ground.ts';
import type { Door, Kernel } from './ground.ts';

type Child = Extract<Awaited<ReturnType<Kernel['spawn']>>, { value: unknown }>['value'];

// value: the programs a case may start: the system's own, named whole, the one place a case names a path from the root.
const programs = new Set(['/bin/pwd', '/bin/sh', '/bin/sleep', '/usr/bin/env']);

// value: a kernel a case runs on: the kernel, its door, the folder the case stands in and its descriptor, the words its
// answers are read with, and the system whose answers it is held to.
export type Grounded = {
    readonly door: Door;
    readonly held: number;
    readonly kernel: Kernel;
    readonly root: string;
    readonly system: KernelSystem;
    readonly words: Readonly<Record<string, string>>;
};

// value: what a run of one case holds: its kernel, and what each call kept under its name.
type Run = Grounded & { readonly kept: Map<string, unknown> };

const ending = (code: number): never => {
    throw new Error(`a kernel case asked the process to end with ${String(code)}`);
};

// value: the system this process runs on, as a case says it.
export const hostSystem: KernelSystem = process.platform === 'darwin' ? 'darwin' : 'linux';

function text(call: Call, key: string): string {
    const told = call[key];
    if (typeof told !== 'string') {
        throw new TypeError(`${call.verb}: ${key} is text`);
    }
    return told;
}

// value: a name of the case's folder, refused before the kernel when it is from the root or climbs.
function named(call: Call, key: string): string {
    const refused = refusedName(text(call, key));
    if (refused !== undefined) {
        throw new Error(refused);
    }
    return text(call, key);
}

function number(call: Call, key: string, otherwise?: number): number {
    const told = call[key] ?? otherwise;
    if (typeof told !== 'number') {
        throw new TypeError(`${call.verb}: ${key} is a number`);
    }
    return told;
}

function flags(run: Run, call: Call): number {
    const told = call.flags ?? [];
    return (Array.isArray(told) ? told : []).reduce<number>(
        (all, name) => all + Number(Reflect.get(run.door.constants, String(name))),
        0,
    );
}

// value: a descriptor a call names: one an earlier call kept, or the folder the case stands in when none is named.
function fd(run: Run, call: Call, key = 'fd'): number {
    const kept = call[key] === undefined ? run.held : run.kept.get(text(call, key));
    if (typeof kept !== 'number') {
        throw new TypeError(`${call.verb}: ${key} names no descriptor kept`);
    }
    return kept;
}

function isChild(kept: unknown): kept is Child {
    return isRecord(kept) && typeof kept.pid === 'number' && 'exited' in kept;
}

function child(run: Run, name: unknown): Child {
    const kept = run.kept.get(String(name));
    if (!isChild(kept)) {
        throw new TypeError(`${JSON.stringify(name)} names no program started`);
    }
    return kept;
}

// value: a process a call names: a number, or a program an earlier call started, its group when the call says so.
function pid(run: Run, call: Call): number {
    if (typeof call.pid === 'number') {
        return call.pid;
    }
    const started = child(run, call.pid);
    return call.group === true ? -started.pid : started.pid;
}

async function drained(next: () => Promise<Uint8Array | undefined>): Promise<string> {
    const chunks: Uint8Array[] = [];
    for (let chunk = await next(); chunk !== undefined; chunk = await next()) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}

function program(run: Run, call: Call): string {
    if (call.under !== undefined) {
        return join(run.root, named(call, 'under'));
    }
    const told = text(call, 'program');
    if (!told.startsWith('/') || programs.has(told)) {
        return told;
    }
    throw new Error(`${told}: a case starts the system's own programs alone`);
}

function environment(call: Call): Readonly<Record<string, string>> {
    const given = isRecord(call.environment) ? Object.entries(call.environment) : [];
    return Object.fromEntries(given.map(([key, value]) => [key, String(value)]));
}

type Verb = (run: Run, call: Call) => Promise<unknown>;

const verbs: Readonly<Record<string, Verb>> = {
    close: async (run, call) => await run.door.close(fd(run, call)),
    dup: async (run, call) => await run.door.dup(fd(run, call)),
    fchmod: async (run, call) => await run.kernel.boot.fchmod(fd(run, call), number(call, 'mode')),
    fchmodat: async (run, call) =>
        await run.door.fchmodat(fd(run, call, 'dir'), named(call, 'name'), number(call, 'mode')),
    flock: async (run, call) => await run.door.flock(fd(run, call), flags(run, call)),
    fstat: async (run, call) => await run.kernel.boot.fstat(fd(run, call)),
    fstatat: async (run, call) =>
        await run.door.fstatat(fd(run, call, 'dir'), named(call, 'name'), flags(run, call)),
    fsync: async (run, call) => await run.kernel.boot.fsync(fd(run, call)),
    getpgid: async (run, call) => await run.door.getpgid(pid(run, call)),
    getpwuid: async (run) => await run.door.getpwuid(),
    getsid: async (run, call) => await run.door.getsid(pid(run, call)),
    input: async (run, call) => {
        const started = child(run, call.child);
        const wrote = await started.write(new TextEncoder().encode(text(call, 'text')));
        await started.end();
        return wrote;
    },
    isatty: async (run, call) => await run.kernel.isatty(fd(run, call)),
    kill: async (run, call) => {
        const signal = call.signal ?? 0;
        if (signal !== 0 && signal !== 'SIGINT' && signal !== 'SIGKILL' && signal !== 'SIGTERM') {
            throw new TypeError(`kill: ${JSON.stringify(signal)} is no signal a case sends`);
        }
        return await run.kernel.kill(pid(run, call), signal);
    },
    linkat: async (run, call) =>
        await run.door.linkat(fd(run, call, 'dir'), named(call, 'from'), named(call, 'to')),
    lstat: async (run, call) => await run.kernel.boot.lstat(join(run.root, named(call, 'path'))),
    mkdirat: async (run, call) =>
        await run.door.mkdirat(fd(run, call, 'dir'), named(call, 'name'), number(call, 'mode')),
    openat: async (run, call) =>
        await run.door.openat(
            fd(run, call, 'dir'),
            named(call, 'name'),
            flags(run, call),
            number(call, 'mode', 0),
        ),
    openFile: async (run, call) =>
        await run.kernel.boot.openFile(join(run.root, named(call, 'path'))),
    openFolder: async (run, call) =>
        await run.kernel.boot.openFolder(join(run.root, named(call, 'path'))),
    read: async (run, call) => {
        const told = await run.kernel.boot.read(fd(run, call), number(call, 'count'));
        return 'errno' in told ? told : { text: Buffer.from(told.value).toString('utf8') };
    },
    readdir: async (run, call) => {
        const told = await run.door.readdir(fd(run, call));
        return 'errno' in told ? told : { value: told.value.toSorted() };
    },
    readlinkat: async (run, call) =>
        await run.door.readlinkat(fd(run, call, 'dir'), named(call, 'name')),
    realpath: async (run, call) =>
        await run.kernel.boot.realpath(join(run.root, named(call, 'path'))),
    renameat: async (run, call) =>
        await run.door.renameat(
            fd(run, call, 'dir'),
            named(call, 'from'),
            named(call, 'to'),
            flags(run, call),
        ),
    spawn: async (run, call) =>
        await run.kernel.spawn({
            args: Array.isArray(call.args) ? call.args.map(String) : [],
            environment: environment(call),
            ...(call.folder === undefined ? {} : { folder: join(run.root, named(call, 'folder')) }),
            program: program(run, call),
            session: call.session === true,
            streams: 'piped',
        }),
    stat: async (run, call) => await run.kernel.boot.stat(join(run.root, named(call, 'path'))),
    symlinkat: async (run, call) =>
        await run.door.symlinkat(fd(run, call, 'dir'), named(call, 'name'), named(call, 'target')),
    unlinkat: async (run, call) =>
        await run.door.unlinkat(fd(run, call, 'dir'), named(call, 'name'), flags(run, call)),
    wait: async (run, call) => {
        const started = child(run, call.child);
        const [output, errors, exit] = await Promise.all([
            drained(started.output),
            drained(started.errors),
            started.exited,
        ]);
        return { value: { errors, exit, output } };
    },
    write: async (run, call) =>
        await run.kernel.boot.write(
            fd(run, call),
            new TextEncoder().encode(text(call, 'text')),
            number(call, 'at', 0),
        ),
};

function said(told: unknown): string {
    return JSON.stringify(told, (_key, value: unknown) =>
        typeof value === 'bigint' ? String(value) : value,
    );
}

async function called(run: Run, call: Call, at: number): Promise<string | undefined> {
    const verb = verbs[call.verb];
    if (verb === undefined) {
        return `${call.verb}: no verb of the kernel`;
    }
    const told = await verb(run, call);
    if (call.as !== undefined && isRecord(told) && 'value' in told) {
        run.kept.set(call.as, told.value);
    }
    const answered =
        isRecord(told) && typeof told.errno === 'number'
            ? { errno: run.kernel.named(told.errno) }
            : told;
    const expected = answerFor(call.answer, run.system);
    const right =
        expected === undefined ||
        matches(answered, expected, run.words, (name) => child(run, name).pid);
    return right
        ? undefined
        : `call ${String(at + 1)}, ${call.verb}: the kernel answered ${said(answered)}, the case says ${said(expected)}`;
}

async function ended(run: Run): Promise<void> {
    await Promise.all(
        [...run.kept.values()]
            .filter(isChild)
            .map(async (kept) => await run.kernel.kill(kept.pid, 'SIGKILL')),
    );
}

async function holds(run: Run, path: string): Promise<string> {
    const opened = await run.kernel.boot.openFile(join(run.root, path));
    if ('errno' in opened) {
        return `errno ${run.kernel.named(opened.errno)}`;
    }
    const read = await run.kernel.boot.read(opened.value, 65_536);
    await run.kernel.boot.close(opened.value);
    return 'errno' in read ? `errno ${run.kernel.named(read.errno)}` : Buffer.from(read.value).toString('utf8');
}

async function listedAt(run: Run, path: string): Promise<unknown> {
    const names = await run.kernel.boot.readdir(path === '.' ? run.root : join(run.root, path));
    return 'value' in names ? names.value.toSorted() : { errno: run.kernel.named(names.errno) };
}

// value: what a case's calls and its tree after them disagree with, the first first; none when the kernel answered as
// the case says.
async function ran(run: Run, laid: KernelCase): Promise<readonly string[]> {
    const found: string[] = [];
    for (const [at, call] of laid.calls.entries()) {
        const wrong = await called(run, call, at);
        if (wrong !== undefined) {
            found.push(wrong);
        }
    }
    const folders = { ...(laid.after === undefined ? {} : { '.': laid.after }), ...laid.folders };
    for (const [path, names] of Object.entries(folders)) {
        const holds = await listedAt(run, path);
        if (!matches(holds, names, run.words, () => -1)) {
            found.push(`${path} holds ${said(holds)}, the case says ${said(names)}`);
        }
    }
    for (const [path, expected] of Object.entries(laid.texts)) {
        const actual = await holds(run, path);
        if (actual !== expected) {
            found.push(`${path} holds ${said(actual)}, the case says ${said(expected)}`);
        }
    }
    return found;
}

// value: a case run on a kernel already grounded: every disagreement, the first first.
export async function runOn(grounded: Grounded, laid: KernelCase): Promise<readonly string[]> {
    const run: Run = { ...grounded, kept: new Map() };
    try {
        return await ran(run, laid);
    } finally {
        await ended(run);
    }
}

// value: a case run in this process on the real kernel, in a temporary folder of its own, short as a socket's path
// must be: every disagreement between the case and the real answer, the first first; none when the kernel answered as
// the case says.
export async function runKernelCaseHere(laid: KernelCase): Promise<readonly string[]> {
    const root = realpathSync(mkdtempSync('/tmp/spwn-c-'));
    const beside = realpathSync(mkdtempSync('/tmp/spwn-d-'));
    const kernel = realKernel(ending);
    try {
        lay(root, laid.tree);
        const door = await loaded(kernel, beside);
        const held = await kernel.boot.openFolder(root);
        const words = { $root: root, ...listed() };
        return await runOn(
            { door, held: 'value' in held ? held.value : -1, kernel, root, system: hostSystem, words },
            laid,
        );
    } finally {
        Bun.spawnSync(['chmod', '-R', 'u+rwx', root]);
        rmSync(root, { force: true, recursive: true });
        rmSync(beside, { force: true, recursive: true });
    }
}

// value: a case run on the real kernel, in a process of its own, the program `alone` names, when the case says the
// environment it runs in.
export async function runKernelCase(laid: KernelCase, alone: string): Promise<readonly string[]> {
    return laid.environment === undefined
        ? await runKernelCaseHere(laid)
        : await apart(laid, laid.environment, alone);
}
