import type { Plans, Reads } from '../../../kernel/call/call.ts';
import { failed, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { noMachine, unreachable } from '../../host/modes.ts';
import { noExtension } from './extensions.ts';
import { busy, interrupted } from './status.ts';

// value: one line the engine wrote while it ran: when, the part of the program it is about, `engine` for its own life,
// and what it says.
export type Line = { readonly at: string; readonly from: string; readonly says: string };

const quitInput = {
    'stop-machines': {
        help: 'stop every running machine first, its disk kept',
        how: 'switch',
    },
} as const;

// value: what quitting did to the machines: the ones it stopped first, when that was asked; every other machine is
// left as it is, and a plain quit lists none.
// `again` is there only when the engine comes back by itself, and says how to close Spwn for good.
export type Quit = { readonly again?: string; readonly stopped: readonly string[] };

export const machinesUnread = new Mode({
    code: 'engine.machines-unread',
    repair: 'run doctor, which says whether the program that runs the machines answers, then quit again',
    type: failed,
    when: 'the machines could not be listed, so none was stopped and Spwn stays open',
});

export const machineKept = new Mode({
    code: 'engine.machine-kept',
    repair: 'stop it by what refused it, or quit without --stop-machines',
    type: refused,
    when: 'this machine refused to stop, so it was not stopped and Spwn stays open',
});

export const quitOf: Plans<typeof quitInput, Quit> = {
    answers: wire.document('Quit', {
        again: wire.sometimes(wire.text()),
        stopped: wire.list(wire.text()),
    }),
    confirm: (input) => ({
        consequence:
            input['stop-machines'] === ''
                ? 'Spwn closes, and what it shares from this Mac ends with it, while its machines keep running'
                : 'every running machine stops, its disk kept, and stays stopped until you start it, then Spwn closes, and what it shares from this Mac ends with it',
    }),
    errors: [machinesUnread, machineKept, noMachine, unreachable, busy],
    example: 'quit --stop-machines --yes',
    inputs: quitInput,
    mark: 'plans',
    name: 'engine.quit',
    scope: 'never',
    summary:
        'Close Spwn: its engine ends once every call it took has answered, and the machines that run keep running unless it is asked to stop them first.',
};

export const unfitApp = new Mode({
    code: 'engine.unfit-app',
    repair: 'wait until the new app is copied whole, or put it in /Applications again, then restart Spwn again',
    type: refused,
    when: 'the app was replaced by one that cannot open as it is, so nothing was restarted and Spwn goes on as it was',
});

// value: the engine as it comes back: the same process, which the parent that holds it never sees end.
export type Restart = { readonly pid: number };

export const restartOf: Plans<Readonly<Record<never, never>>, Restart> = {
    answers: wire.document('Restart', { again: wire.sometimes(wire.text()), pid: wire.number() }),
    errors: [busy, unfitApp],
    example: 'restart',
    inputs: {},
    mark: 'plans',
    name: 'engine.restart',
    scope: 'never',
    summary:
        'Close and open Spwn again: every call it took answers first, then its engine starts again in the same process, and the machines that run keep running. Where the app was replaced since it opened, the app itself opens again, as the new one, once nothing it does runs.',
};

// value: what the log of the engine is read for: how many lines from its end, how far back, and the part that wrote
// them.
const logsInput = {
    follow: { help: 'keep printing new lines until Ctrl-C', how: 'switch', short: 'f' },
    lines: {
        help: 'how many lines from the end, 50 when not given; 0 is every line',
        how: 'flag',
        short: 'n',
    },
    since: {
        help: 'only the lines newer than that: a number then m, h or d, as 30m, 2h or 7d',
        how: 'flag',
    },
    extension: { help: 'only the lines one extension wrote, by its name', how: 'flag' },
} as const;

export type Logs = { readonly lines: readonly Line[] };

export const badLines = new Mode({
    code: 'engine.bad-lines',
    repair: 'give --lines a whole number, 0 for every line',
    type: refused,
    when: 'the number of lines is not a whole number from 0',
});

export const badSince = new Mode({
    code: 'engine.bad-since',
    repair: 'give --since a duration such as 30m, 2h or 7d',
    type: refused,
    when: 'how far back is not a number followed by m, h or d',
});

export const logsUnread = new Mode({
    code: 'engine.logs-unread',
    repair: "run doctor, which says what stands at the place of Spwn's state and how to repair it",
    type: failed,
    when: 'the log Spwn writes could not be read from a folder of its own',
});

const line = wire.document('Line', { at: wire.text(), from: wire.text(), says: wire.text() });

export const logsOf: Reads<typeof logsInput, Logs> = {
    answers: wire.document('Logs', { lines: wire.list(line) }),
    errors: [noExtension, badLines, badSince, logsUnread, interrupted],
    example: 'logs --since 1h --lines 20 --follow',
    inputs: logsInput,
    mark: 'reads',
    name: 'engine.logs',
    scope: 'never',
    summary:
        'Print what Spwn itself wrote while it ran, newest last, read from its own folder whether it is open or not, and the lines it writes next while it follows.',
};

// value: one thing that keeps Spwn from working on this Mac, with how to repair it, its fields in the order Go writes
// them.
export type Finding = { readonly check: string; readonly says: string; readonly repair: string };

// value: what is wrong, one finding per check that failed: none when Spwn can work here; and a note of what is no fault
// and only asks to wait.
export type Doctor = { readonly findings: readonly Finding[]; readonly note?: string };

// value: what doctor judges that only its caller knows: the folders the caller's terminal searches for a program, as
// its PATH holds them. The command line sends its own.
const doctorInput = {
    path: {
        help: 'the folders a terminal searches for programs, as its PATH holds them; the command line sends its own',
        how: 'flag',
    },
} as const;

const finding = wire.document('Finding', {
    check: wire.text(),
    says: wire.text(),
    repair: wire.text(),
});

export const doctorOf: Reads<typeof doctorInput, Doctor> = {
    answers: wire.document('Doctor', {
        findings: wire.list(finding),
        note: wire.sometimes(wire.text()),
    }),
    errors: [],
    example: 'doctor --json',
    inputs: doctorInput,
    mark: 'reads',
    name: 'engine.doctor',
    scope: 'never',
    summary:
        'Check that Spwn can work on this Mac, open or not: what is wrong is said with its repair, and the checks that need Spwn open are named when it is not.',
};
