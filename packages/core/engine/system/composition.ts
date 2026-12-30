import type { Context } from '../../kernel/confirmation/context.ts';
import type {
    Clone as Cloning,
    Copies,
    Judge,
    Marked,
    Standing,
    Git as Typed,
} from './contract/git.ts';
import type { Door, Kernel, Signal } from './contract/kernel.ts';
import type { Runner as Runs, System } from './contract/local.ts';
import type { Guard, GuestRun, Pipes, Root, RootPort } from './contract/root.ts';
import type { Signatures } from './contract/signatures.ts';
import type { Attended as Attends, Sessions as Read } from './contract/terminal.ts';
import { account as accountOf } from './internal/application/account.ts';
import { Attended } from './internal/application/attended.ts';
import { Chosen } from './internal/application/chosen.ts';
import { Clone as Cloned } from './internal/application/clone.ts';
import { Git } from './internal/application/git.ts';
import { Installs } from './internal/application/installs.ts';
import { asked as askedOf } from './internal/application/root/asked.ts';
import { childProcess, rootPlan as served } from './internal/application/root/child.ts';
import { Guest } from './internal/application/root/guest.ts';
import type { Bounding } from './internal/application/root/guest.ts';
import { Held } from './internal/application/root/held.ts';
import { Host } from './internal/application/root/host.ts';
import { startOf as started } from './internal/application/root/started.ts';
import {
    asks as asksOf,
    confined as confinedOf,
    escalates as escalatesOf,
} from './internal/application/root/steps.ts';
import { Runner } from './internal/application/runner.ts';
import { Sessions } from './internal/application/sessions.ts';
import { Codesign } from './internal/application/signatures.ts';
import { typing } from './internal/application/typing.ts';
import { booted } from './internal/infrastructure/local/booted.ts';
import { looked } from './internal/infrastructure/local/housed.ts';
import { aside, opened, standing } from './internal/infrastructure/local/local.ts';
import { markOf as marked, settledOf, textOf } from './internal/infrastructure/local/marked.ts';
import { guardDigest } from './internal/infrastructure/local/sums.ts';

export { counts, realKernel } from './internal/infrastructure/local/kernel.ts';
export type { Tally } from './internal/domain/counts.ts';
export type { Ending } from './internal/infrastructure/local/kernel.ts';
export { errNoGit } from './internal/application/chosen.ts';
export { errAddress, errCommit, errCopy } from './internal/application/git.ts';
export { errForeign, errNoClone, verbs } from './internal/application/clone.ts';
export { errForged } from './internal/application/descent.ts';
export type { Entry, Judge, Standing } from './contract/git.ts';
export type { Cloning as Clone };
export type { Files } from './contract/files.ts';
export {
    changed,
    link,
    noFile,
    noFolder,
    notAFile,
    taken,
    twoNames,
    unsigned,
} from './contract/errors.ts';
export type { Signatures } from './contract/signatures.ts';

// invariant: the system is built over the kernel it is handed, and the one kernel this brick ships is the real one:
// the folders of the state judged and the door loaded from them, by the local adapter alone; the programs run, and a
// program installed read, by the brick's policy over that kernel's verbs. A shipped program names the real kernel at
// its composition root, handing it the way its process ends; nothing chooses another at run time.
export function createSystem(kernel: Kernel): System {
    return {
        installs: new Installs(kernel),
        looked: async (where) => await looked(kernel, where),
        opened: async (state, home) => await opened(kernel, state, home),
        programs: new Runner(kernel),
        sessions: sessions(kernel, async () => await aside(kernel)),
        standing: async (state, home) => await standing(kernel, state, home),
        typing: async () =>
            await typing(kernel, async () => await aside(kernel), new Runner(kernel)),
    };
}

// value: the programs of this computer run at the terminal of this process, through the one door.
export function terminal(kernel: Kernel): Attends {
    return new Attended(kernel);
}

// value: the sessions of the terminals of this computer, read through the one door, asked for when it is needed.
export function sessions(kernel: Kernel, door: () => Promise<Pick<Door, 'getsid'>>): Read {
    return new Sessions(kernel, door, async () => await booted(kernel, new Runner(kernel)));
}

// value: the home the system's list of users gives the account this process runs as, whatever HOME says; empty when
// the list names none.
export async function account(door: Door): Promise<string> {
    return await accountOf(door);
}

// value: root in a guest, by `sudo -n` over the machine's own run, only where the record the host keeps of the machine
// says Spwn made it, each step bounded by the clock it is handed.
export function guest(
    name: string,
    made: boolean,
    run: GuestRun | undefined,
    clock: Bounding,
): RootPort {
    return new Guest(name, made, run, clock);
}

// value: the start of the child of one plan: the program its words name, given nothing of the engine's environment,
// its question and its answers on its two pipes.
export function startOf(kernel: Kernel, argv: readonly string[]): ReturnType<typeof started> {
    return started(kernel, argv);
}

// invariant: root on the hosts of one engine is held by one plan at a time: every host it makes shares one hold, made
// here, once per composition, never by a module of its own. On this host, the child of a plan is this same program,
// `internal root-plan`, started for that plan alone; a host made of a start starts the child that start names.
export function createRoot(kernel: Kernel): Root {
    const held = new Held();
    return {
        guest: (name, made, run) => new Guest(name, made, run, kernel.clock),
        host: (askpass) =>
            new Host(
                held,
                started(kernel, [kernel.self.executable, 'internal', 'root-plan']),
                askpass,
            ),
        hostOf: (start, askpass) => new Host(held, start, askpass),
    };
}

// value: the process `internal root-plan` of this computer: the child of one plan, reading the engine on its input and
// answering on its output, each step under the guard beside this program held to the digest the build fixed, which
// gives the rights back however it ends, a signal included.
export async function rootPlan(kernel: Kernel): Promise<void> {
    await served(kernel, guardDigest());
}

// value: the child of one plan over the programs and the guard it is handed, ended by the signal `signals` settles
// with, if any.
export async function serveRoot(
    child: { readonly context: Context; readonly guard: Guard; readonly programs: Runs },
    pipes: Pipes,
    signals: Promise<Signal> | undefined,
): Promise<void> {
    await childProcess(child, pipes, signals);
}

// value: whether a word is the question of the rights of a plan, as sudo hands it to the program that asks the owner.
export function asksRoot(word: string): boolean {
    return asksOf(word);
}

// value: the question of the rights of a plan asked of the owner of this Mac, by a dialog macOS draws, and what he
// typed, which is sudo's to read; nothing when he refused, did not answer in time, or no dialog could be drawn.
export async function rootAsked(
    kernel: Kernel,
    context: Context,
    question: string,
): Promise<string | undefined> {
    return await askedOf(new Runner(kernel), context, question);
}

// value: whether a program reaches root by itself, which only an admin step may run, through the port of root.
export function escalates(program: string): boolean {
    return escalatesOf(program);
}

// value: the words of a command that is no admin step, confined on a Mac by macOS's own sandbox so that nothing it
// starts reaches root or draws a password dialog: `/usr/bin/sandbox-exec` and its profile before them.
export function confined(argv: readonly string[]): readonly string[] {
    return confinedOf(argv);
}

// value: git, run by the runner it is handed as a typed program: found on path, with home as its home, never looking
// for a repository above the folder of its copies, and none of the owner's configuration, attributes, hooks or prompts;
// the lock a run cut short left in a copy is taken away through the files below that folder.
export function git(runner: Runs, path: string, home: string, copies: Copies): Typed {
    return new Git(runner, path, home, copies);
}

// value: the programs of this computer with git chosen on a Mac as every script of Spwn chooses it, so Apple's stand-in
// is never run; on any other system, the programs as they are. The choice is kept while the marks it is handed stand,
// and made before each run with none.
export function chosen(runner: Runs, platform: NodeJS.Platform, mark?: Marked): Runs {
    return platform === 'darwin' ? new Chosen(runner, mark) : runner;
}

// value: the mark of a path of this computer over a kernel, read with no program.
export function markOf(kernel: Pick<Kernel, 'boot'>): Marked {
    return marked(kernel.boot);
}

// value: git in a clone the owner keeps, run by the runner it is handed as a read-only typed program of three verbs,
// each run after the clone is judged by the judge it is handed.
export function clone(runner: Runs, path: string, home: string, judge: Judge): Cloning {
    return new Cloned(runner, path, home, judge);
}

// value: the judge of a clone over a kernel: what stands at a path read with no link followed, the real path of a
// path, and the user the kernel runs as; no clone lies under one of the folders refused.
export function judgeOf(
    kernel: Pick<Kernel, 'boot' | 'clock' | 'self'>,
    refused: readonly string[],
): Judge {
    return {
        real: async (path): Promise<string | undefined> => {
            const told = await kernel.boot.realpath(path);
            return 'value' in told ? told.value : undefined;
        },
        refused,
        settled: settledOf(kernel.boot, kernel.clock),
        stand: async (path): Promise<Standing | undefined> => {
            const told = await kernel.boot.lstat(path);
            return 'value' in told
                ? { kind: told.value.kind, mode: told.value.mode, uid: told.value.uid }
                : undefined;
        },
        text: textOf(kernel.boot),
        uid: kernel.self.uid,
    };
}

// value: codesign of macOS, run by the runner it is handed as a typed program: the signature of code verified strictly,
// then its team read.
export function codesign(runner: Runs): Signatures {
    return new Codesign(runner);
}
