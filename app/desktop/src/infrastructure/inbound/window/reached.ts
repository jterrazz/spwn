import type { Action } from '@spwn/core/extension/display';

import type { EngineLine } from '../../../application/gateway/engine.ts';
import type { Ran, Shell } from '../../../application/gateway/shell.ts';
import type { Begin } from '../../../application/gateway/work.ts';
import { commanded } from './commanded.ts';
import { called } from './formed.ts';

/**
 * What the window says of the last declared button pressed: nothing yet; or what its call became, `done` or
 * `refused`, in the engine's sentence.
 */
export type Told = {
    readonly says: string;
    readonly state: 'done' | 'none' | 'refused';
};

/** A declared button that makes a call. */
export type Calling = Extract<Action, { readonly kind: 'call' }>;

/**
 * One command asked on a machine in its own sheet: the `machine`, what was `typed` last, whether it is `running` and
 * what it `says` meanwhile, and what the last one run became, `ran`, or why it was refused before it ran.
 */
export type Commanding = {
    readonly machine: string;
    readonly ran: Ran | undefined;
    readonly running: boolean;
    readonly says?: string;
    readonly typed: string;
};

/** What waits `ms` milliseconds, then does `then`. */
export type Later = (ms: number, then: () => void) => void;

/** The wait of the window itself, the timer of its page. */
export function waited(ms: number, then: () => void): void {
    globalThis.setTimeout(then, ms);
}

/** Who is told each change of a desk: added to the watchers, and removed by what it returns. */
export function watcher(watching: Set<() => void>): (told: () => void) => () => void {
    return (told) => {
        watching.add(told);
        return () => {
            watching.delete(told);
        };
    };
}

// value: what of the desk a machine reached reads and changes: the line, the calls pending, what was said, the
// value: command asked.
type Reachable = {
    readonly command: Commanding | undefined;
    readonly line: EngineLine;
    readonly pending: readonly string[];
    readonly told: Told;
};

/** What the desk holds, how it holds the next, what it begins, and what it waits on. */
export type Holding<Held extends Reachable> = {
    readonly begin: Begin;
    readonly hold: (next: Held) => void;
    readonly later: Later;
    readonly now: () => Held;
};

// value: what is said of a declared button before any is pressed.
export const SILENT: Told = { says: '', state: 'none' };

// value: how long what a call became is said once it is done, before it leaves; a refusal stays until the next act or
// value: until it is dismissed (QA-REAL part 3, R13).
export const DONE_FOR = 6000;

// value: the calls of a machine the window makes through the process's own command line, never through the engine:
// value: a terminal on it and one command there (plan amendment 140 (c)).
const TERMINAL = 'machines.ssh';
const EXEC = 'machines.exec';

// invariant: what a call became is held; once done, it leaves after `DONE_FOR`, unless something else was said since.
export function telling<Held extends Reachable>(
    { hold, later, now }: Holding<Held>,
    told: Told,
): void {
    hold({ ...now(), told });
    if (told.state === 'done') {
        later(DONE_FOR, () => {
            if (now().told === told) {
                hold({ ...now(), told: SILENT });
            }
        });
    }
}

// invariant: a machine is reached through the shell only on an engine, never in the demo, and only by a call made on
// invariant: a machine the shell can reach; any other call is the engine's.
function reachOf(
    action: Calling,
    line: EngineLine,
    shell: Shell,
): 'command' | 'terminal' | undefined {
    if (action.target === undefined || line.state === 'demo') {
        return undefined;
    }
    if (action.call === TERMINAL && shell.terminal !== undefined) {
        return 'terminal';
    }
    return action.call === EXEC && shell.exec !== undefined ? 'command' : undefined;
}

// invariant: a terminal is pending from its press to the process's answer, then said in the window's words.
async function opening<Held extends Reachable>(
    terminal: NonNullable<Shell['terminal']>,
    action: Calling,
    holding: Holding<Held>,
): Promise<void> {
    const name = called(action);
    const machine = action.target ?? '';
    holding.hold({ ...holding.now(), pending: [...holding.now().pending, name], told: SILENT });
    const reached = await terminal(machine);
    const pending = holding.now().pending.filter((each) => each !== name);
    holding.hold({ ...holding.now(), pending });
    telling(
        holding,
        reached.state === 'done'
            ? { says: `A terminal opens on ${machine}.`, state: 'done' }
            : { says: `No terminal opened on ${machine}: ${reached.why}`, state: 'refused' },
    );
}

// invariant: a terminal on a machine is opened through the shell at once, and a command on one is asked in its own
// invariant: sheet; whether the press was one of the two is answered, so the desk makes any other call itself.
export function reaching<Held extends Reachable>(
    action: Calling,
    holding: Holding<Held>,
    shell: Shell,
): boolean {
    const reach = reachOf(action, holding.now().line, shell);
    const { terminal } = shell;
    if (reach === 'terminal' && terminal !== undefined) {
        holding.begin(async () => {
            await opening(terminal, action, holding);
        });
        return true;
    }
    if (reach === 'command') {
        holding.hold({
            ...holding.now(),
            command: { machine: action.target ?? '', ran: undefined, running: false, typed: '' },
            told: SILENT,
        });
        return true;
    }
    return false;
}

// value: the calls of the window that start a machine, while which a command on it waits.
const STARTS = ['machines.start', 'machines.restart'];

// value: whether the window's start of a machine is pending.
function starting(pending: readonly string[], machine: string): boolean {
    return STARTS.some((call) => pending.includes(`${call}:${machine}`));
}

// invariant: a wait for a start ends once the window's start of the machine is answered, whatever it became; who
// invariant: watches the desk is told every change, and is removed once the wait ended.
async function started<Held extends Reachable>(
    holding: Holding<Held>,
    watch: (told: () => void) => () => void,
    machine: string,
): Promise<void> {
    if (!starting(holding.now().pending, machine)) {
        return;
    }
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const unwatch = watch(() => {
        if (!starting(holding.now().pending, machine)) {
            resolve(undefined);
        }
    });
    await promise;
    unwatch();
}

// invariant: a command is run only as the words it is cut into, one at a time per sheet; a command that cannot be cut
// invariant: is refused in the sheet before anything runs; leaving the sheet runs nothing, and what is running is let
// invariant: run to its end, unseen. It is never run in silence: the sheet says at once that it runs, or, while the
// invariant: window's start of its machine is pending, that the machine is starting, and the command runs once that
// invariant: start is answered; a machine that did not come up refuses it in the command line's own words
// invariant: (QA-FINAL-B's F4).
export function commanding<Held extends Reachable>(
    exec: Shell['exec'],
    holding: Holding<Held>,
    watch: (told: () => void) => () => void,
): (typed: string | undefined) => void {
    return (typed) => {
        const { command } = holding.now();
        if (typed === undefined || exec === undefined) {
            holding.hold({ ...holding.now(), command: undefined });
            return;
        }
        if (command === undefined || command.running) {
            return;
        }
        const cut = commanded(typed);
        if (cut.state === 'refused') {
            holding.hold({ ...holding.now(), command: { ...command, ran: cut, typed } });
            return;
        }
        const { machine } = command;
        const says = starting(holding.now().pending, machine)
            ? `${machine} is starting: the command runs once it is up.`
            : `Running on ${machine}…`;
        holding.hold({
            ...holding.now(),
            command: { machine, ran: undefined, running: true, says, typed },
        });
        holding.begin(async () => {
            await started(holding, watch, machine);
            const asked = holding.now().command;
            if (asked?.machine !== machine || !asked.running) {
                return;
            }
            holding.hold({
                ...holding.now(),
                command: { ...asked, says: `Running on ${machine}…` },
            });
            const ran = await exec(machine, cut.words);
            const now = holding.now().command;
            if (now?.machine === machine && now.running) {
                holding.hold({
                    ...holding.now(),
                    command: { machine, ran, running: false, typed: now.typed },
                });
            }
        });
    };
}

// invariant: what was said leaves when it is dismissed; nothing said is left as it is.
export function dismissing<Held extends Reachable>({ hold, now }: Holding<Held>): () => void {
    return () => {
        if (now().told.state !== 'none') {
            hold({ ...now(), told: SILENT });
        }
    };
}
