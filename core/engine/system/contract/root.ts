import type { Context } from '../../../kernel/confirmation/context.ts';
import type { Command, Ran } from './local.ts';

// value: one admin step of a plan, as the owner approves it: its words, and the command it runs as root, exactly.
export type Admin = { readonly command: Command; readonly does: string };

// value: an authorization held for one plan. A command runs as root and asks nothing: one that would ask fails, and
// nothing asks a second time; a command that is not one of the plan's admin steps, word for word, is refused and nothing
// runs. Its end gives the authorization back, whatever the plan did; once ended, nothing runs as root by it, and ending
// it again does nothing.
export type Authorized = {
    readonly end: (context: Context) => Promise<void>;
    readonly run: (context: Context, command: Command) => Promise<Ran>;
};

// value: the one door a run as root goes through: one authorization for the admin steps of one plan, asked once before
// the first of them runs, and ended with the plan. The steps are every admin step of the plan, named before any runs,
// each with the words a person approves and the exact command run as root; a refusal is a failure thrown, and nothing
// has run as root.
export type RootPort = {
    readonly authorize: (context: Context, steps: readonly Admin[]) => Promise<Authorized>;
};

// value: the end of a pipe a process writes to: bytes written whole, in order, and its closing, after which the reader
// reads nothing more.
export type Writer = {
    readonly close: () => Promise<void>;
    readonly write: (bytes: Uint8Array) => Promise<void>;
};

// value: the end of a pipe a process reads: the next bytes, nothing once the writer closed it.
export type Reader = { readonly read: () => Promise<Uint8Array | undefined> };

// value: the child of one plan, as the engine holds it: what it is written, what it answers, and its end, which fails
// when the child says it could not give the rights back.
export type Child = { readonly in: Writer; readonly out: Reader; readonly wait: () => Promise<void> };

// value: what starts the child of one plan.
export type Start = (context: Context) => Promise<Child>;

// value: a guest's own run of a command's words, over the machine's own way in.
export type GuestRun = (context: Context, argv: readonly string[]) => Promise<Ran>;

// value: the signals that end the child of a plan, as Go names them in what it says: an interrupt, a termination and a
// hang-up of the terminal it was started from.
export type Ending = 'SIGHUP' | 'SIGINT' | 'SIGTERM';
