import type { Files } from '../fs/files.ts';
import type { Actor } from '../fs/inodes.ts';
import { RefusalError } from '../fs/refusal.ts';
import { placeOf } from '../kernel/boot.ts';
import { childOf } from './child.ts';
import type { Child, Streams } from './child.ts';
import { Pipe } from './pipe.ts';
import { doubled } from './programs.ts';
import type { Doubled, Handed, Running } from './programs.ts';
import { refused } from './table.ts';
import type { Ending, Proc, Processes } from './table.ts';

// value: a program to start, as the kernel's contract says it.
export interface Spawn {
    readonly args: readonly string[];
    readonly environment: Readonly<Record<string, string>>;
    readonly folder?: string;
    readonly onto?: string;
    readonly program: string;
    readonly session: boolean;
    readonly streams: 'attended' | 'piped';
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
    return refused(`a start in ${folder}, which is no folder its user may enter and search`);
}

// invariant: a program the machine has no double of is absent only when nothing holds its path under a folder the
// machine holds: one its account laid or made, never root's; anything else is refused, a file laid there above all:
// the emulated kernel runs no shell and no script.
function absent(starter: Starter, program: string): 'absent' {
    try {
        starter.files.walk(starter.files.state.root, program, true, starter.actor);
    } catch (error) {
        if (!(error instanceof RefusalError)) {
            throw error;
        }
        if (error.errno === 'ENOENT' && held(starter, program)) {
            return 'absent';
        }
    }
    return refused(`a start of ${program}, which the machine has no double of`);
}

// value: whether the folder a path names its last name in is one the machine holds: its account's, never root's.
function held(starter: Starter, program: string): boolean {
    try {
        const { folder } = starter.files.parentOf(starter.files.state.root, program, starter.actor);
        return starter.files.inode(folder).uid !== 0;
    } catch (error) {
        if (!(error instanceof RefusalError)) {
            throw error;
        }
        return false;
    }
}

// value: what a process is born with: its words, its environment, its folder, its group and session or its own,
// its streams and its feed.
interface Given {
    readonly args: readonly string[];
    readonly environment: Readonly<Record<string, string>>;
    readonly folder: string | undefined;
    readonly label: string;
    readonly pgid: 'own' | number;
    readonly sid: 'own' | number;
    readonly streams: Streams;
}

// invariant: a double's end is its process's, by its exit code; a double that throws, a refusal above all, ends it with
// that failure, which whoever reads its end is thrown, so the refusal reaches the proof.
async function lived(proc: Proc, double: Doubled, running: Running): Promise<void> {
    try {
        proc.end({ code: await double.run(running) });
    } catch (error) {
        proc.fail(error);
    }
}

// value: what a double running in a process is handed: every step it takes parked for ever once the process ended.
function runningOf(starter: Starter, proc: Proc, given: Given): Running {
    const { processes } = starter;
    const { input, output } = given.streams;
    const waiter = processes.waiterOf(proc);
    return {
        args: given.args,
        environment: given.environment,
        folder: given.folder,
        read: async () => await parked(proc, async () => await input.read(waiter)),
        say: async (bytes) => {
            await parked(proc, async () => {
                await Promise.resolve();
                output.put(typeof bytes === 'string' ? encoder.encode(bytes) : bytes);
            });
        },
        sleep: async (seconds) => {
            await parked(proc, async () => {
                await processes.sleep(proc, starter.files.state.clock + seconds * 1000);
            });
        },
    };
}

// value: whether two environments name the same variables at the same values, in any order.
function sameEnvironment(
    one: Readonly<Record<string, string>>,
    other: Readonly<Record<string, string>>,
): boolean {
    const names = Object.keys(one);
    return (
        names.length === Object.keys(other).length &&
        names.every((name) => Object.hasOwn(other, name) && other[name] === one[name])
    );
}

// invariant: a doubled program starts only on a start a kernel case hands it exactly: its words one for one, its
// environment whole, a folder when the case gives one, a session of its own when the case says so; any other word,
// variable or size is refused, never guessed.
function handedOf(double: Doubled, spawn: Spawn): Handed {
    const found = double.handed.find(
        (each) =>
            each.args.length === spawn.args.length &&
            each.args.every((word, at) => spawn.args[at] === word) &&
            sameEnvironment(each.environment, spawn.environment) &&
            each.folder === (spawn.folder !== undefined) &&
            spawn.onto === undefined &&
            each.session === spawn.session,
    );
    return (
        found ??
        refused(
            `a start of ${spawn.program} with words, an environment, a folder or a session no kernel case hands it`,
        )
    );
}

// value: a program started over the machine's processes, by its path from the root, in a folder from the root when it
// is given one, as the real kernel's start answers it: a program or a folder named otherwise is refused before the
// system is asked (spawn/a-program-not-named-from-the-root-or-not-there-is-refused, spawn/a-folder-not-named-from-the-
// root-is-refused).
export function spawned(starter: Starter, spawn: Spawn): 'absent' | Child {
    if (!spawn.program.startsWith('/') || spawn.folder?.startsWith('/') === false) {
        starter.processes.took('spawn/EINVAL');
        throw new RefusalError('EINVAL');
    }
    if (spawn.streams !== 'piped') {
        refused('a start at the terminal');
    }
    const double = doubled.get(spawn.program);
    if (double === undefined) {
        return absent(starter, spawn.program);
    }
    const handed = handedOf(double, spawn);
    const folder = folderOf(starter, spawn.folder);
    const streams = { errors: new Pipe(1), input: new Pipe(1), output: new Pipe(1) };
    const pid = starter.processes.number();
    const given: Given = {
        args: spawn.args,
        environment: { ...spawn.environment },
        folder,
        label: [spawn.program, ...spawn.args].join(' '),
        pgid: spawn.session ? 'own' : starter.self.pgid,
        sid: spawn.session ? 'own' : starter.self.sid,
        streams,
    };
    const proc = starter.processes.born({
        feed: { unread: false },
        gid: starter.actor.gid,
        label: given.label,
        pgid: given.pgid === 'own' ? pid : given.pgid,
        pid,
        sid: given.sid === 'own' ? pid : given.sid,
        starter: starter.self.pid,
        uid: starter.actor.uid,
        writes: [streams.output, streams.errors],
    });
    void lived(proc, double, runningOf(starter, proc, given));
    return childOf(starter.processes, proc, streams, handed.inputs);
}

// invariant: a signal a kernel case proves ends every program the machine doubles it reaches.
export function signalled(proc: Proc, signal: Ending): void {
    proc.end({ signal });
}
