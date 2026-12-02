import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { realKernel } from '@spwn/core/engine/system';

import type { Call, KernelCase, Laid } from './case.ts';
import { refusedName } from './case.ts';

type Kernel = ReturnType<typeof realKernel>;
type Door = Extract<Awaited<ReturnType<Kernel['boot']['load']>>, { door: unknown }>['door'];
type Child = Extract<Awaited<ReturnType<Kernel['spawn']>>, { value: unknown }>['value'];

// value: the programs a case may start: the system's own, named whole, the one place a case names a path from the root.
const programs = ['/bin/sh', '/bin/pwd', '/bin/sleep', '/usr/bin/env'];

// value: what a run of one case holds: the kernel, its door, the folder it stands in, held by its descriptor, and what
// each call kept under its name.
type Run = {
    readonly door: Door;
    readonly held: number;
    readonly kept: Map<string, unknown>;
    readonly kernel: Kernel;
    readonly root: string;
};

// invariant: a tier C run ends the process through no kernel exit: a case never asks for one.
const ending = (code: number): never => {
    throw new Error(`a kernel case asked the process to end with ${String(code)}`);
};

function lay(at: string, tree: Readonly<Record<string, Laid>>): void {
    for (const [name, laid] of Object.entries(tree)) {
        const refused = refusedName(name);
        if (refused !== undefined || name.includes('/')) {
            throw new Error(refused ?? `${name}: a tree is laid one name at a time`);
        }
        const path = join(at, name);
        if ('file' in laid) {
            writeFileSync(path, laid.file);
        } else if ('folder' in laid) {
            mkdirSync(path);
            lay(path, laid.folder);
        } else {
            symlinkSync(laid.link, path);
        }
    }
}

async function loaded(kernel: Kernel, beside: string): Promise<Door> {
    const carried = await kernel.boot.carried();
    const path = join(beside, 'door');
    const fd = await kernel.boot.openExclusive(path, 0o600);
    if ('errno' in carried || 'errno' in fd) {
        throw new Error('the door this program carries could not be written');
    }
    await kernel.boot.write(fd.value, carried.value.bytes, 0);
    const told = await kernel.boot.load(fd.value, path);
    await kernel.boot.close(fd.value);
    await kernel.boot.rm(path);
    if (!('door' in told)) {
        throw new Error(`the door did not load: ${JSON.stringify(told)}`);
    }
    return told.door;
}

function text(call: Call, key: string): string {
    const told = call[key];
    if (typeof told !== 'string') {
        throw new TypeError(`${call.verb}: ${key} is text`);
    }
    return told;
}

// value: a name of the case's folder, refused before the kernel when it is from the root or climbs.
function named(call: Call, key: string): string {
    const name = text(call, key);
    const refused = refusedName(name);
    if (refused !== undefined) {
        throw new Error(refused);
    }
    return name;
}

function pathOf(run: Run, call: Call, key: string): string {
    return join(run.root, named(call, key));
}

function flags(run: Run, call: Call, key: string): number {
    const told = call[key] ?? [];
    if (!Array.isArray(told)) {
        throw new TypeError(`${call.verb}: ${key} is a list of the system's names`);
    }
    return told.reduce<number>((all, name) => all + Number(Reflect.get(run.door.constants, String(name))), 0);
}

function number(call: Call, key: string, otherwise?: number): number {
    const told = call[key] ?? otherwise;
    if (typeof told !== 'number') {
        throw new TypeError(`${call.verb}: ${key} is a number`);
    }
    return told;
}

// value: a descriptor a call names: one an earlier call kept, or the folder the case stands in when none is named.
function fd(run: Run, call: Call, key = 'fd'): number {
    const alias = call[key];
    if (alias === undefined) {
        return run.held;
    }
    const kept = run.kept.get(String(alias));
    if (typeof kept !== 'number') {
        throw new TypeError(`${call.verb}: ${String(alias)} names no descriptor kept`);
    }
    return kept;
}

function child(run: Run, call: Call): Child {
    const kept = run.kept.get(text(call, 'child'));
    if (typeof kept !== 'object' || kept === null || !('pid' in kept)) {
        throw new TypeError(`${call.verb}: ${text(call, 'child')} names no program started`);
    }
    return kept as Child;
}

// value: a process a call names: a program an earlier call started, or a number.
function pid(run: Run, call: Call): number {
    const told = call.pid;
    if (typeof told === 'number') {
        return told;
    }
    const started = child(run, { ...call, child: told });
    return call.group === true ? -started.pid : started.pid;
}

async function drained(next: () => Promise<Uint8Array | undefined>): Promise<string> {
    const chunks: Uint8Array[] = [];
    for (let chunk = await next(); chunk !== undefined; chunk = await next()) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}

type Verb = (run: Run, call: Call) => Promise<unknown>;

const doorVerbs: Readonly<Record<string, Verb>> = {
    close: async (run, call) => await run.door.close(fd(run, call)),
    dup: async (run, call) => await run.door.dup(fd(run, call)),
    fstatat: async (run, call) =>
        await run.door.fstatat(fd(run, call, 'dir'), named(call, 'name'), flags(run, call, 'flags')),
    getpgid: async (run, call) => await run.door.getpgid(pid(run, call)),
    getsid: async (run, call) => await run.door.getsid(pid(run, call)),
    linkat: async (run, call) =>
        await run.door.linkat(fd(run, call, 'dir'), named(call, 'from'), named(call, 'to')),
    openat: async (run, call) =>
        await run.door.openat(
            fd(run, call, 'dir'),
            named(call, 'name'),
            flags(run, call, 'flags'),
            number(call, 'mode', 0),
        ),
    readlinkat: async (run, call) =>
        await run.door.readlinkat(fd(run, call, 'dir'), named(call, 'name')),
    symlinkat: async (run, call) =>
        await run.door.symlinkat(fd(run, call, 'dir'), named(call, 'name'), named(call, 'target')),
};

const bootVerbs: Readonly<Record<string, Verb>> = {
    fchmod: async (run, call) => await run.kernel.boot.fchmod(fd(run, call), number(call, 'mode')),
    fstat: async (run, call) => await run.kernel.boot.fstat(fd(run, call)),
    fsync: async (run, call) => await run.kernel.boot.fsync(fd(run, call)),
    openFile: async (run, call) => await run.kernel.boot.openFile(pathOf(run, call, 'path')),
    read: async (run, call) => {
        const told = await run.kernel.boot.read(fd(run, call), number(call, 'count'));
        return 'errno' in told ? told : { text: Buffer.from(told.value).toString('utf8') };
    },
    realpath: async (run, call) => {
        const told = await run.kernel.boot.realpath(pathOf(run, call, 'path'));
        return 'errno' in told ? told : { value: told.value.replace(run.root, '$root') };
    },
    stat: async (run, call) => await run.kernel.boot.stat(pathOf(run, call, 'path')),
    write: async (run, call) =>
        await run.kernel.boot.write(
            fd(run, call),
            new TextEncoder().encode(text(call, 'text')),
            number(call, 'at', 0),
        ),
};

function program(call: Call): string {
    const told = call.program;
    if (typeof told === 'string' && programs.includes(told)) {
        return told;
    }
    if (typeof told === 'string' && !told.startsWith('/')) {
        return told;
    }
    throw new Error(`${String(told)}: a case starts the system's own programs alone`);
}

const processVerbs: Readonly<Record<string, Verb>> = {
    input: async (run, call) => {
        const started = child(run, call);
        const wrote = await started.write(new TextEncoder().encode(text(call, 'text')));
        started.end();
        return wrote;
    },
    isatty: async (run, call) => await run.kernel.isatty(fd(run, call)),
    kill: async (run, call) => {
        const signal = call.signal ?? 0;
        if (signal !== 0 && signal !== 'SIGINT' && signal !== 'SIGKILL' && signal !== 'SIGTERM') {
            throw new TypeError(`kill: ${String(signal)} is no signal a case sends`);
        }
        return await run.kernel.kill(pid(run, call), signal);
    },
    spawn: async (run, call) => {
        const folder = call.folder === undefined ? undefined : pathOf(run, call, 'folder');
        const told = await run.kernel.spawn({
            args: Array.isArray(call.args) ? call.args.map(String) : [],
            environment: (call.environment ?? {}) as Readonly<Record<string, string>>,
            folder,
            program: call.under === undefined ? program(call) : pathOf(run, call, 'under'),
            session: call.session === true,
            streams: 'piped',
        });
        return 'errno' in told ? told : { value: told.value };
    },
    wait: async (run, call) => {
        const started = child(run, call);
        const [output, errors, exit] = await Promise.all([
            drained(started.output),
            drained(started.errors),
            started.exited,
        ]);
        return { value: { errors, exit, output } };
    },
};

const verbs: Readonly<Record<string, Verb>> = { ...doorVerbs, ...bootVerbs, ...processVerbs };

// invariant: an answer is held to what the case says of it: an errno by its name, text and numbers exactly, an object
// by the keys the case names alone, `$root` as the case's folder and `{ pidOf: <name> }` as that program's process.
function matches(run: Run, actual: unknown, said: unknown): boolean {
    if (typeof said === 'string') {
        return actual === said.replaceAll('$root', run.root);
    }
    if (Array.isArray(said)) {
        return (
            Array.isArray(actual) &&
            actual.length === said.length &&
            said.every((each, at) => matches(run, actual[at], each))
        );
    }
    if (typeof said !== 'object' || said === null) {
        return actual === said || (said === null && actual === undefined);
    }
    if ('pidOf' in said) {
        return actual === child(run, { child: said.pidOf, verb: 'pidOf' }).pid;
    }
    return (
        typeof actual === 'object' &&
        actual !== null &&
        Object.entries(said).every(([key, value]) => matches(run, Reflect.get(actual, key), value))
    );
}

function judged(run: Run, call: Call, told: unknown): string | undefined {
    const said = call.answer;
    if (said === undefined) {
        return undefined;
    }
    const errno =
        typeof told === 'object' && told !== null && 'errno' in told ? Number(told.errno) : undefined;
    const answered =
        errno === undefined ? told : { errno: run.kernel.named(errno) };
    return matches(run, answered, said)
        ? undefined
        : `${call.verb}: the real kernel answered ${JSON.stringify(answered, (_key, value: unknown) => (typeof value === 'bigint' ? String(value) : value))}, the case says ${JSON.stringify(said)}`;
}

async function called(run: Run, call: Call): Promise<string | undefined> {
    const verb = verbs[call.verb];
    if (verb === undefined) {
        return `${call.verb}: no verb of the kernel`;
    }
    const told = await verb(run, call);
    if (call.as !== undefined && typeof told === 'object' && told !== null && 'value' in told) {
        run.kept.set(call.as, told.value);
    }
    return judged(run, call, told);
}

function ended(run: Run): void {
    for (const kept of run.kept.values()) {
        if (typeof kept === 'object' && kept !== null && 'pid' in kept) {
            try {
                process.kill((kept as Child).pid, 'SIGKILL');
            } catch {
                continue;
            }
        }
    }
}

// value: a case run on the real kernel in a temporary folder of its own, short as a socket's path must be: every
// disagreement between the case and the real answer, the first first; none when the kernel answered as the case says.
export async function runKernelCase(laid: KernelCase): Promise<readonly string[]> {
    const root = realpathSync(mkdtempSync('/tmp/spwn-c-'));
    const beside = realpathSync(mkdtempSync('/tmp/spwn-d-'));
    const kernel = realKernel(ending);
    const found: string[] = [];
    let run: Run | undefined;
    try {
        lay(root, laid.given.tree);
        const door = await loaded(kernel, beside);
        const held = await kernel.boot.openFolder(root);
        run = { door, held: 'value' in held ? held.value : -1, kept: new Map(), kernel, root };
        for (const call of laid.calls) {
            const wrong = await called(run, call);
            if (wrong !== undefined) {
                found.push(wrong);
            }
        }
        const names = (await kernel.boot.readdir(root));
        if (laid.then !== undefined && !matches(run, 'value' in names ? names.value.toSorted() : names, laid.then.names)) {
            found.push(`the folder holds ${JSON.stringify(names)}, the case says ${JSON.stringify(laid.then.names)}`);
        }
    } finally {
        if (run !== undefined) {
            ended(run);
        }
        rmSync(root, { force: true, recursive: true });
        rmSync(beside, { force: true, recursive: true });
    }
    return found;
}
