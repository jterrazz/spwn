import type { Call, KernelSystem } from '@spwn/test/kernel';
import { folderGiven, isRecord, refusedName } from '@spwn/test/kernel';
import { join } from 'node:path';

import type { Door, Kernel } from './ground.ts';

type Child = Extract<Awaited<ReturnType<Kernel['spawn']>>, { value: unknown }>['value'];

// value: the programs a case may start: the system's own, named whole, the one place a case names a path from the root.
const programs = new Set(['/bin/cat', '/bin/pwd', '/bin/sh', '/bin/sleep', '/usr/bin/env']);

type Listener = Extract<Awaited<ReturnType<Kernel['listen']>>, { value: unknown }>['value'];
type Dialled = Extract<Awaited<ReturnType<Kernel['dial']>>, { value: unknown }>['value'];

export function isListener(kept: unknown): kept is Listener {
    return isRecord(kept) && typeof kept.accept === 'function' && typeof kept.stop === 'function';
}

export function isDialled(kept: unknown): kept is Dialled {
    return isRecord(kept) && typeof kept.end === 'function' && !('exited' in kept);
}

function listener(run: Run, name: unknown): Listener {
    const kept = run.kept.get(String(name));
    if (!isListener(kept)) {
        throw new TypeError(`${JSON.stringify(name)} names no socket listened on`);
    }
    return kept;
}

function dialled(run: Run, name: unknown): Dialled {
    const kept = run.kept.get(String(name));
    if (!isDialled(kept)) {
        throw new TypeError(`${JSON.stringify(name)} names no socket dialled`);
    }
    return kept;
}

// value: a kernel a case runs on: the kernel, its door, the folder the case stands in and its descriptor, the words its
// answers are read with, the system whose answers it is held to, and, for the emulated kernel, the branches its answers
// went through so far.
export type Grounded = {
    readonly door: Door;
    readonly held: number;
    readonly kernel: Kernel;
    readonly root: string;
    readonly system: KernelSystem;
    readonly taken?: () => readonly string[];
    readonly words: Readonly<Record<string, string>>;
};

// value: what a run of one case holds: its kernel, and what each call kept under its name.
export type Run = Grounded & { readonly kept: Map<string, unknown> };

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

export function isChild(kept: unknown): kept is Child {
    return isRecord(kept) && typeof kept.pid === 'number' && 'exited' in kept;
}

export function child(run: Run, name: unknown): Child {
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

export const verbs: Readonly<Record<string, Verb>> = {
    accept: async (run, call) => {
        const connection = await listener(run, call.listener).accept();
        connection?.close();
        return connection === undefined ? { value: null } : { value: {} };
    },
    bootClose: async (run, call) => await run.kernel.boot.close(fd(run, call)),
    bootReaddir: async (run, call) => {
        const told = await run.kernel.boot.readdir(join(run.root, named(call, 'path')));
        return 'errno' in told ? told : { value: told.value.toSorted() };
    },
    chmod: async (run, call) =>
        await run.kernel.boot.chmod(join(run.root, named(call, 'path')), number(call, 'mode')),
    close: async (run, call) => await run.door.close(fd(run, call)),
    dial: async (run, call) => await run.kernel.dial(join(run.root, named(call, 'path'))),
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
    heard: async (run, call) => {
        const started = child(run, call.child);
        const wanted = text(call, 'text');
        let told = '';
        while (told.length < wanted.length) {
            const chunk = await started.output();
            if (chunk === undefined) {
                break;
            }
            told += Buffer.from(chunk).toString('utf8');
        }
        return { value: told };
    },
    hush: async (run, call) => {
        await child(run, call.child).close();
        return { value: null };
    },
    hangup: async (run, call) => {
        dialled(run, call.dialled).end();
        return await Promise.resolve({ value: null });
    },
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
    listen: async (run, call) =>
        await run.kernel.listen(
            fd(run, call, 'dir'),
            named(call, 'name'),
            number(call, 'mode', 0o600),
        ),
    lstat: async (run, call) => await run.kernel.boot.lstat(join(run.root, named(call, 'path'))),
    mkdir: async (run, call) =>
        await run.kernel.boot.mkdir(join(run.root, named(call, 'path')), number(call, 'mode')),
    mkdirat: async (run, call) =>
        await run.door.mkdirat(fd(run, call, 'dir'), named(call, 'name'), number(call, 'mode')),
    openat: async (run, call) =>
        await run.door.openat(
            fd(run, call, 'dir'),
            named(call, 'name'),
            flags(run, call),
            number(call, 'mode', 0),
        ),
    openExclusive: async (run, call) =>
        await run.kernel.boot.openExclusive(
            join(run.root, named(call, 'path')),
            number(call, 'mode'),
        ),
    openFile: async (run, call) =>
        await run.kernel.boot.openFile(join(run.root, named(call, 'path'))),
    openFolder: async (run, call) =>
        await run.kernel.boot.openFolder(join(run.root, named(call, 'path'))),
    read: async (run, call) => {
        const at = call.at === undefined ? undefined : number(call, 'at');
        const count = number(call, 'count');
        const told = await run.kernel.boot.read(fd(run, call), count, undefined, at);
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
    rm: async (run, call) => await run.kernel.boot.rm(join(run.root, named(call, 'path'))),
    spawn: async (run, call) =>
        await run.kernel.spawn({
            args: Array.isArray(call.args) ? call.args.map(String) : [],
            environment: environment(call),
            ...folderGiven(call, run.root),
            program: program(run, call),
            session: call.session === true,
            streams: 'piped',
        }),
    said: async (run, call) => {
        const started = child(run, call.child);
        const [output, errors] = await Promise.all([
            drained(started.output),
            drained(started.errors),
        ]);
        return { value: { errors, output } };
    },
    stop: async (run, call) => {
        listener(run, call.listener).stop();
        return await Promise.resolve({ value: null });
    },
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
