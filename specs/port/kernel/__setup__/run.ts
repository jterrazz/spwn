import { realKernel } from '@spwn/core/engine/system';
import type { Call, KernelCase, Laid } from '@spwn/specs/systems/kernel';
import { isRecord, matches, refusedName } from '@spwn/specs/systems/kernel';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Kernel = ReturnType<typeof realKernel>;
type Door = Extract<Awaited<ReturnType<Kernel['boot']['load']>>, { door: unknown }>['door'];
type Child = Extract<Awaited<ReturnType<Kernel['spawn']>>, { value: unknown }>['value'];

// value: the programs a case may start: the system's own, named whole, the one place a case names a path from the root.
const programs = new Set(['/bin/pwd', '/bin/sh', '/bin/sleep', '/usr/bin/env']);

// value: what a run of one case holds: the kernel, its door, the folder it stands in, held by its descriptor, and what
// each call kept under its name.
type Run = {
    readonly door: Door;
    readonly held: number;
    readonly kept: Map<string, unknown>;
    readonly kernel: Kernel;
    readonly root: string;
};

const ending = (code: number): never => {
    throw new Error(`a kernel case asked the process to end with ${String(code)}`);
};

function lay(at: string, tree: Readonly<Record<string, Laid>>): void {
    for (const [name, laid] of Object.entries(tree)) {
        const refused =
            refusedName(name) ??
            (name.includes('/') ? `${name}: laid one name at a time` : undefined);
        if (refused !== undefined) {
            throw new Error(refused);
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
    const written = await kernel.boot.openExclusive(path, 0o600);
    if ('errno' in carried || 'errno' in written) {
        throw new Error('the door this program carries could not be written');
    }
    await kernel.boot.write(written.value, carried.value.bytes, 0);
    const told = await kernel.boot.load(written.value, path);
    await kernel.boot.close(written.value);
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
    fstat: async (run, call) => await run.kernel.boot.fstat(fd(run, call)),
    fstatat: async (run, call) =>
        await run.door.fstatat(fd(run, call, 'dir'), named(call, 'name'), flags(run, call)),
    fsync: async (run, call) => await run.kernel.boot.fsync(fd(run, call)),
    getpgid: async (run, call) => await run.door.getpgid(pid(run, call)),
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
    openat: async (run, call) =>
        await run.door.openat(
            fd(run, call, 'dir'),
            named(call, 'name'),
            flags(run, call),
            number(call, 'mode', 0),
        ),
    openFile: async (run, call) =>
        await run.kernel.boot.openFile(join(run.root, named(call, 'path'))),
    read: async (run, call) => {
        const told = await run.kernel.boot.read(fd(run, call), number(call, 'count'));
        return 'errno' in told ? told : { text: Buffer.from(told.value).toString('utf8') };
    },
    readlinkat: async (run, call) =>
        await run.door.readlinkat(fd(run, call, 'dir'), named(call, 'name')),
    realpath: async (run, call) =>
        await run.kernel.boot.realpath(join(run.root, named(call, 'path'))),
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

async function called(run: Run, call: Call): Promise<string | undefined> {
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
    const right =
        call.answer === undefined ||
        matches(answered, call.answer, run.root, (name) => child(run, name).pid);
    return right
        ? undefined
        : `${call.verb}: the real kernel answered ${said(answered)}, the case says ${said(call.answer)}`;
}

async function ended(run: Run): Promise<void> {
    await Promise.all(
        [...run.kept.values()]
            .filter(isChild)
            .map(async (kept) => await run.kernel.kill(kept.pid, 'SIGKILL')),
    );
}

async function ran(run: Run, laid: KernelCase): Promise<readonly string[]> {
    const found: string[] = [];
    for (const call of laid.calls) {
        const wrong = await called(run, call);
        if (wrong !== undefined) {
            found.push(wrong);
        }
    }
    const names = await run.kernel.boot.readdir(run.root);
    const holds = 'value' in names ? names.value.toSorted() : names;
    if (laid.after !== undefined && !matches(holds, laid.after, run.root, () => -1)) {
        found.push(`the folder holds ${said(holds)}, the case says ${said(laid.after)}`);
    }
    return found;
}

// value: a case run on the real kernel in a temporary folder of its own, short as a socket's path must be: every
// disagreement between the case and the real answer, the first first; none when the kernel answered as the case says.
export async function runKernelCase(laid: KernelCase): Promise<readonly string[]> {
    const root = realpathSync(mkdtempSync('/tmp/spwn-c-'));
    const beside = realpathSync(mkdtempSync('/tmp/spwn-d-'));
    const kernel = realKernel(ending);
    const kept = new Map<string, unknown>();
    try {
        lay(root, laid.tree);
        const door = await loaded(kernel, beside);
        const held = await kernel.boot.openFolder(root);
        const run = { door, held: 'value' in held ? held.value : -1, kept, kernel, root };
        try {
            return await ran(run, laid);
        } finally {
            await ended(run);
        }
    } finally {
        rmSync(root, { force: true, recursive: true });
        rmSync(beside, { force: true, recursive: true });
    }
}
