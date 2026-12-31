import type { Context } from '../../../kernel/confirmation/context.ts';
import type { Command } from './local.ts';

// value: the one door a program is run through at the terminal of the person who typed the command: an editor he types
// in until he closes it. The program is found as a run finds it, on the PATH of its environment alone, and handed that
// environment alone; it reads and writes this process's own terminal, in its process group, so what the person types
// reaches it and a signal from the terminal reaches it as it reaches this process, and nothing it says is kept. It
// answers once the program ended: a program that ran is its exit status, whatever it is; a failure thrown is a program
// that could not run, or ended by a signal.
export type Attended = { readonly attend: (context: Context, command: Command) => Promise<number> };

// value: the session of a terminal a process runs in: the start of the computer it was opened in, the id of its session,
// which every process of that terminal shares, a subshell included, and the device of the terminal that controls it. The
// system gives the ids and the devices again from the first at each start, so no two are one without it.
export type Session = { readonly booted: string; readonly device: bigint; readonly id: number };

// value: the sessions of the terminals of this computer, read through the one door. `here` is the session this process
// runs in, found when its standard input or its stream of errors is a terminal, read in that order; a process with
// neither, run from a pipe or by a service, is in none, and one in a terminal the system says no numbers of is refused. A session runs while the process that leads it does; one whose
// leader ended is gone. `booted` is this start of the computer: a session of another one is gone. `numbers` is `here`
// with no start, which the system may still say when it does not say its start.
export type Sessions = {
    readonly alive: (id: number) => Promise<boolean>;
    readonly booted: () => Promise<string>;
    readonly here: () => Promise<Session | undefined>;
    readonly numbers: () => Promise<Omit<Session, 'booted'> | undefined>;
};

// value: what a person types at the terminal of this process: the letting go of all that was typed and not read yet, a
// line not ended among it, until nothing more comes, which answers whether anything did, and the next line typed, empty
// when the input ends before the line does.
export type Keys = {
    readonly dropped: () => Promise<boolean>;
    readonly line: () => Promise<string>;
};
