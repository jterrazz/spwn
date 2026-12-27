import type { Context } from '../../../kernel/confirmation/context.ts';
import type { Value } from '../../../kernel/secret/value.ts';
import type { Command, Ran } from './local.ts';

// value: one admin step of a plan, as the owner approves it: its words, and the command it runs as root, exactly.
export type Admin = { readonly command: Command; readonly does: string };

// value: an authorization held for one plan. A command runs as root and asks nothing: one that would ask fails, and
// nothing asks a second time; a command that is not one of the plan's admin steps, word for word and with the very input
// that step holds, is refused and nothing runs. Its end gives the authorization back, whatever the plan did; once ended, nothing runs as root by it, and ending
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

// value: the two pipes the child of a plan speaks on: what the engine writes it, and where it answers.
export type Pipes = { readonly input: Reader; readonly output: Writer };

// value: the child of one plan, as the engine holds it: what it is written, what it answers, and its end, which fails
// when the child says it could not give the rights back.
export type Child = {
    readonly in: Writer;
    readonly out: Reader;
    readonly wait: () => Promise<void>;
};

// value: what starts the child of one plan.
export type Start = (context: Context) => Promise<Child>;

// value: root on the hosts of one engine, whose plans hold it one at a time: on this host, its child of a plan this same
// program, or a host whose child of a plan its start starts; each asks the owner through the program `askpass` names.
// And root in a guest, by `sudo -n` over the machine's own run where the record the host keeps says Spwn made it, each
// step bounded by the engine's clock.
export type Root = {
    readonly guest: (name: string, made: boolean, run: GuestRun | undefined) => RootPort;
    readonly host: (askpass: string) => RootPort;
    readonly hostOf: (start: Start | undefined, askpass: string) => RootPort;
};

// value: the guard the child of a plan runs every confirmed step under: its absolute path, resolved by the child from
// its own program and never handed by the engine; whether its bytes are the ones the build fixed, asked before each
// sudo; and the program a step names, resolved from the root before it runs as root.
export type Guard = {
    readonly checked: () => Promise<boolean>;
    readonly path: string;
    readonly resolved: (command: Command) => Promise<string>;
};

// value: a guest's own run of a command's words, and the input it is handed, over the machine's own way in.
export type GuestRun = (context: Context, argv: readonly string[], input?: Value) => Promise<Ran>;
