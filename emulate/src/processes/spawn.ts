import type { Files } from '../fs/files.ts';
import { RefusalError } from '../fs/refusal.ts';
import type { Actor } from '../fs/types.ts';
import { placeOf } from '../kernel/boot.ts';
import { capacity, Pipe } from './pipe.ts';
import { modelled } from './programs.ts';
import type { Modelled, Running } from './programs.ts';
import { scripted } from './scripts.ts';
import { unproven, unwaited } from './table.ts';
import type { Ending, Exit, Feed, Proc, Processes } from './table.ts';

// value: a program to start, as the kernel's contract says it.
export interface Spawn {
    readonly args: readonly string[];
    readonly environment: Readonly<Record<string, string>>;
    readonly folder?: string;
    readonly program: string;
    readonly session: boolean;
    readonly streams: 'attended' | 'piped';
}

// value: a program started, as the kernel's contract says it.
export interface Child {
    readonly close: () => Promise<void>;
    readonly end: () => Promise<void>;
    readonly errors: () => Promise<Uint8Array | undefined>;
    readonly exited: Promise<Exit>;
    readonly output: () => Promise<Uint8Array | undefined>;
    readonly pid: number;
    readonly write: (bytes: Uint8Array) => Promise<{ readonly value: number }>;
}

// value: who starts a program: the machine's files and processes, the user it acts as, and its own process.
export interface Starter {
    readonly actor: Actor;
    readonly files: Files;
    readonly processes: Processes;
    readonly self: { readonly pgid: number; readonly pid: number; readonly sid: number };
}

const encoder = new TextEncoder();

// invariant: a process ended parks every step it would take next for ever, so nothing it would still read, say or
// start reaches the machine.
async function parked<Value>(proc: Proc, step: () => Promise<Value>): Promise<Value> {
    if (!proc.alive) {
        await Promise.withResolvers<never>().promise;
    }
    const told = await step();
    if (!proc.alive) {
        await Promise.withResolvers<never>().promise;
    }
    return told;
}

// value: the folder a program runs in, from the root, its links resolved; refused when no case proved its answer: a
// folder its user may not enter or search.
function folderOf(starter: Starter, folder: string | undefined): string | undefined {
    if (folder === undefined) {
        return undefined;
    }
    try {
        const found = starter.files.walk(starter.files.state.root, folder, true, starter.actor);
        if (
            starter.files.inode(found.inode).kind === 'folder' &&
            starter.files.may(found.inode, starter.actor, 1)
        ) {
            return placeOf(starter.files, found.inode);
        }
    } catch (error) {
        if (!(error instanceof RefusalError)) {
            throw error;
        }
    }
    return unproven(`a start in ${folder}, which is no folder its user may enter and search`);
}

// invariant: a program is absent only from a folder whose files the machine holds: one its account laid or made,
// never root's; a folder made for root on the way to a laid one, such as /usr/local/bin, may hold any program on the
// real system, so a start there is refused.
function absentFrom(starter: Starter, program: string): 'absent' {
    try {
        const { folder } = starter.files.parentOf(starter.files.state.root, program, starter.actor);
        if (starter.files.inode(folder).uid !== 0) {
            return 'absent';
        }
    } catch (error) {
        if (!(error instanceof RefusalError)) {
            throw error;
        }
    }
    return unproven(`a start of ${program}, under a folder whose files the machine does not hold`);
}

// invariant: a walk refused by a file on its way is ENOTDIR, and by a folder its user may not search EACCES, each by
// its branch (spawn/a-walk-refused-on-its-way-answers-its-number); any other refusal of the walk no case proves.
function walkedTo(starter: Starter, program: string): number | 'absent' {
    try {
        return starter.files.walk(starter.files.state.root, program, true, starter.actor).inode;
    } catch (error) {
        if (!(error instanceof RefusalError)) {
            throw error;
        }
        if (error.errno === 'ENOENT') {
            return absentFrom(starter, program);
        }
        if (error.errno === 'ENOTDIR' || error.errno === 'EACCES') {
            starter.processes.took(error.errno === 'ENOTDIR' ? 'spawn/ENOTDIR' : 'spawn/EACCES');
            throw error;
        }
        return unproven(`a start of ${program}, its walk refused ${error.errno}`);
    }
}

// invariant: a program the machine has no model of is absent when nothing holds its path under a folder the machine
// holds; a file laid there that its user may read and run, and whose text is a script a kernel case proves, runs as
// that script; anything else is refused: a file at that path runs as nobody has proven.
function modelOf(starter: Starter, program: string): 'absent' | Modelled {
    const model = modelled.get(program);
    if (model !== undefined) {
        return model;
    }
    const found = walkedTo(starter, program);
    if (found === 'absent') {
        return found;
    }
    const file = starter.files.inode(found);
    const { actor, files } = starter;
    const script =
        file.kind === 'file' && files.may(found, actor, 4) && files.may(found, actor, 1)
            ? scripted(file.bytes)
            : undefined;
    if (script === undefined) {
        return unproven(`a start of ${program}, which the machine has no model of`);
    }
    starter.processes.took('spawn/laid');
    return script;
}

interface Streams {
    readonly errors: Pipe;
    readonly input: Pipe;
    readonly output: Pipe;
}

// value: what a process is born with: its words, its environment, its folder, its group and session or its own,
// what it runs, the kernel process that started it, its streams and its feed.
interface Given {
    readonly args: readonly string[];
    readonly environment: Readonly<Record<string, string>>;
    readonly feed: Feed;
    readonly folder: string | undefined;
    readonly label: string;
    readonly pgid: 'own' | number;
    readonly sid: 'own' | number;
    readonly starter: number | undefined;
    readonly streams: Streams;
}

// invariant: a model's end is its process's, by its exit code; a model that throws, a refusal above all, ends it with
// that failure, which whoever reads its end is thrown, so the refusal reaches the proof.
async function lived(proc: Proc, model: Modelled, running: Running): Promise<void> {
    try {
        proc.end({ code: await model(running) });
    } catch (error) {
        proc.fail(error);
    }
}

// value: a process born to run a model, in a group, its streams the ones it is handed; its end comes with the
// model's, or with a signal.
function ran(starter: Starter, model: Modelled, given: Given): Proc {
    const pid = starter.processes.number();
    const proc = starter.processes.born({
        feed: given.feed,
        gid: starter.actor.gid,
        label: given.label,
        pgid: given.pgid === 'own' ? pid : given.pgid,
        pid,
        sid: given.sid === 'own' ? pid : given.sid,
        starter: given.starter,
        uid: starter.actor.uid,
        writes: [given.streams.output, given.streams.errors],
    });
    void lived(proc, model, runningOf(starter, proc, given));
    return proc;
}

// value: what a model running in a process is handed: every step it takes parked for ever once the process ended.
function runningOf(starter: Starter, proc: Proc, given: Given): Running {
    const { processes } = starter;
    const { errors, input, output } = given.streams;
    const { pid } = proc;
    const waiter = processes.waiterOf(proc);
    return {
        args: given.args,
        complain: async (text) => {
            await parked(proc, async () => {
                await errors.write(encoder.encode(text), waiter);
            });
        },
        environment: given.environment,
        folder: given.folder,
        pgid: proc.pgid,
        pid,
        raise: async (signal) => {
            proc.end({ signal });
            return await Promise.withResolvers<never>().promise;
        },
        read: async () => await parked(proc, async () => await input.read(waiter)),
        say: async (bytes) => {
            await parked(proc, async () => {
                await output.write(
                    typeof bytes === 'string' ? encoder.encode(bytes) : bytes,
                    waiter,
                );
            });
        },
        sleep: async (seconds) => {
            await parked(proc, async () => {
                await processes.sleep(proc, starter.files.state.clock + seconds * 1000);
            });
        },
        start: async (program, args) => {
            const next = modelled.get(program) ?? unproven(`a start of ${program} by a model`);
            output.opened();
            errors.opened();
            const started = ran(starter, next, {
                ...given,
                args,
                label: [program, ...args].join(' '),
                pgid: proc.pgid,
                sid: proc.sid,
                starter: undefined,
            });
            const exit = await parked(proc, async () => await started.waited(waiter));
            return 'code' in exit ? exit.code : 128;
        },
    };
}

// invariant: the end of a program, as its starter reads it: each read of the end of a program still alive is a wait
// of the program that drives the machine until it next calls the machine, so the time may jump while that program
// waits for nothing else, and a read it goes on from waits for nothing. Once the end a read was handed came, the
// program is reaped: a number then names nothing.
function exitedOf(processes: Processes, proc: Proc): () => Promise<Exit> {
    let asked: Promise<Exit> | undefined;
    return async () => {
        if (proc.alive) {
            processes.scheduler.endRead(proc.pid);
        }
        asked ??= (async () => {
            try {
                return await proc.waited(unwaited);
            } finally {
                proc.reaped = true;
            }
        })();
        return await asked;
    };
}

// invariant: a start is handed no NUL byte: the real runtime refuses it in a way no case proves.
function nulHanded(spawn: Spawn): boolean {
    return [spawn.program, ...spawn.args, ...Object.entries(spawn.environment).flat()].some(
        (each) => each.includes('\u0000'),
    );
}

// value: the label a process is known by: the path of its program and its words.
function labelOf(spawn: Spawn, model: Modelled): string {
    return modelled.get(spawn.program) === model
        ? [spawn.program, ...spawn.args].join(' ')
        : spawn.program;
}

function childOf(starter: Starter, proc: Proc, streams: Streams): Child {
    const { scheduler } = starter.processes;
    const { feed } = proc;
    let ended = false;
    const exited = exitedOf(starter.processes, proc);
    const read = async (pipe: Pipe): Promise<Uint8Array | undefined> => {
        scheduler.called();
        const chunk = await pipe.read(scheduler.driver());
        feed.unread = false;
        return chunk;
    };
    return {
        close: async () => {
            scheduler.called();
            starter.processes.took('child/closed');
            streams.output.unread();
            streams.errors.unread();
            await Promise.resolve();
        },
        end: async () => {
            scheduler.called();
            if (!ended) {
                ended = true;
                streams.input.closed();
            }
            await Promise.resolve();
        },
        errors: async () => await read(streams.errors),
        get exited(): Promise<Exit> {
            return exited();
        },
        output: async () => await read(streams.output),
        pid: proc.pid,
        write: async (bytes) => {
            scheduler.called();
            if (bytes.length === 0) {
                return await Promise.resolve({ value: 0 });
            }
            if (ended || !proc.alive) {
                unproven('a write to a program whose input ended, or that ended');
            }
            if (streams.input.held + bytes.length > capacity) {
                unproven('a write past 64 KiB its program has not read');
            }
            feed.unread = true;
            streams.input.put(bytes);
            return await Promise.resolve({ value: bytes.length });
        },
    };
}

// value: a program started over the machine's processes, by its path from the root, as the real kernel's start
// answers it.
export function spawned(starter: Starter, spawn: Spawn): 'absent' | Child {
    const unwritable = Object.keys(spawn.environment).some(
        (name) => name === '' || name.includes('='),
    );
    if (unwritable || !spawn.program.startsWith('/') || spawn.folder?.startsWith('/') === false) {
        starter.processes.took('spawn/EINVAL');
        throw new RefusalError('EINVAL');
    }
    if (nulHanded(spawn)) {
        unproven('a start handed a NUL byte');
    }
    if (spawn.streams !== 'piped') {
        unproven('a start at the terminal');
    }
    const folder = folderOf(starter, spawn.folder);
    const model = modelOf(starter, spawn.program);
    if (model === 'absent') {
        return 'absent';
    }
    const streams = { errors: new Pipe(1), input: new Pipe(1), output: new Pipe(1) };
    const proc = ran(starter, model, {
        args: spawn.args,
        environment: { ...spawn.environment },
        feed: { unread: false },
        folder,
        label: labelOf(spawn, model),
        pgid: spawn.session ? 'own' : starter.self.pgid,
        sid: spawn.session ? 'own' : starter.self.sid,
        starter: starter.self.pid,
        streams,
    });
    return childOf(starter, proc, streams);
}

// invariant: a signal a kernel case proves ends every program the machine models it reaches.
export function signalled(proc: Proc, signal: Ending): void {
    proc.end({ signal });
}
