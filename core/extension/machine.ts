import type { Context } from '../kernel/confirmation/context.ts';
import type { Step, Values } from './vocabulary.ts';

// value: the name of the computer the program runs on, listed first among the machines it runs. No machine can take
// it: a machine's name has no capital and no space.
export const thisMac = 'This Mac';

export type Ran = {
    readonly output: string;
    readonly exit: number;
};

export type Entry = {
    readonly name: string;
    readonly document: string;
};

// value: what the released Spwn still holds on a machine before Spwn Next replaces it there. A machine it does not
// hold says nothing of it.
export class Released {
    // value: the openings of the labels of the jobs it owns there, its engine's among them.
    readonly labels: readonly string[];
    // value: whether the table of Tailscale the machine serves from is the released Spwn's to write: This Mac's, which
    // it shares with Spwn Next, and the one of each machine it runs. No part writes it.
    readonly tailnet: boolean;

    constructor(given: { readonly labels?: readonly string[]; readonly tailnet?: boolean } = {}) {
        this.labels = [...(given.labels ?? [])];
        this.tailnet = given.tailnet ?? false;
    }

    // invariant: a job is the released Spwn's when its label opens with an opening it owns, in any case of either.
    owns(label: string): boolean {
        return this.labels.some((opening) => lowered(label).startsWith(lowered(opening)));
    }
}

// invariant: a character is lowered alone, never by the word around it, and a dotted capital I is an `i`, as Go does.
function lowered(text: string): string {
    return Array.from(text, (one) =>
        one.codePointAt(0) === 0x1_30 ? 'i' : one.toLowerCase(),
    ).join('');
}

// value: the files of a home, each named by a clean path below it, never absolute and never climbing: what is outside
// the home is never reached, and no link is followed on the way.
export type Home = {
    // invariant: whether a folder is there; a link at it or on its way is refused, never a folder, and a file there is
    // none.
    readonly holds: (context: Context, folder: string) => Promise<boolean>;
    // invariant: a folder is made with every folder on its way that is not there; one there is kept as it is.
    readonly make: (context: Context, folder: string) => Promise<void>;
    // invariant: the folder goes with everything under it, or nothing goes, and a failure midway leaves nothing at its
    // name; a link under it goes as a name and what it names is never reached, and a folder on another disk or a file
    // of another account under it refuses it before anything goes.
    readonly erase: (context: Context, folder: string) => Promise<void>;
    // invariant: no file is lost: each is copied, held to the sum of its source, and landed at to where nothing is, in
    // one rename; only then the source goes, a file changed since kept. Until it lands, an interruption included, the
    // source is whole. A link or a file of a second name under from refuses it before anything is copied.
    readonly move: (context: Context, from: string, to: string) => Promise<void>;
    // invariant: the bytes of a plain file below the home, read with no program run, and false when nothing has that
    // name; a link on its way, a file of a second name and a file past 64 KiB are refused.
    readonly read: (context: Context, file: string) => Promise<readonly [Uint8Array, boolean]>;
    // invariant: the clean path below the home of a whole path a tool's settings name, so an extension moves to where
    // a tool keeps its files and never names that place itself; the home itself, a path outside it, and one that is
    // not whole and clean are none, and one in a folder another program keeps in the home is refused. `make`, `erase`
    // and `move` refuse it too, so nothing of another program's folder changes.
    readonly within: (context: Context, path: string) => Promise<readonly [string, boolean]>;
};

// value: a plan of admin steps an extension declares, as the manifest of a plugin says `needs: sudo`: the steps that
// set what it needs, and the steps that take them back. The extension never holds nor runs one of them: it names the
// plan through its handle, and the engine alone runs its steps, through the one port of root. Each step claims root
// and runs a program by its bare name, never one that reaches root by itself.
export type AdminPlan = {
    // invariant: lowercase words joined by `-`, once in the extension.
    readonly name: string;
    // invariant: one step at least, run in order once the plan is authorized.
    readonly does: readonly Step[];
    // value: the steps that take back what `does` set, run as the plan ends once its steps ran; none takes nothing
    // back.
    readonly undo?: readonly Step[];
};

// value: a plan the engine was authorized to run as root, which it holds for the extension until its end.
export type Rooted = {
    // invariant: the engine runs the plan's steps as root, in order, once: a step that could not run, or answered a
    // status other than 0, stops the plan and rejects.
    readonly run: (context: Context) => Promise<void>;
    // invariant: once the steps were run, whatever they answered, the engine runs the steps that take them back, then
    // gives the authorization back; once ended, nothing runs as root by it, and ending it again does nothing.
    readonly end: (context: Context) => Promise<void>;
};

// value: the machine a handler is called for, and the only way an extension reaches one.
export type Machine = {
    readonly name: () => string;
    // invariant: a command that ran and failed is an answer, with its exit status; a rejection is a command that
    // could not run.
    readonly run: (context: Context, ...command: readonly string[]) => Promise<Ran>;
    // invariant: the entries of a kind this extension declares, the project's own before the ones it ships.
    readonly entries: (context: Context, kind: string) => Promise<readonly Entry[]>;
    // invariant: the values of the section this extension declares, and of no other.
    readonly configuration: () => Values;
    // invariant: a document is added last to a history this extension declares, for this machine alone; past what
    // the history keeps, the oldest is forgotten.
    readonly remember: (context: Context, history: string, document: string) => Promise<void>;
    // invariant: the documents of a history this extension declares, for this machine, the oldest first.
    readonly history: (context: Context, history: string) => Promise<readonly string[]>;
    // invariant: whether this extension is on for this machine, read in one order: the line the file the machine
    // follows writes for it, then the switch its owner turned, then its default: on, or off for an extension marked
    // `opt`.
    readonly turnedOn: (context: Context) => Promise<boolean>;
    // invariant: the switch of this extension for this machine is turned, one record of the engine's memory, and
    // nothing the extension holds is reached. When the file the machine follows names the extension under
    // `extensions:`, the file wins: nothing is written, and the file's name is answered, for the extension to refuse
    // in its own words.
    readonly turn: (context: Context, on: boolean) => Promise<string>;
    // invariant: the process the engine runs as when it runs on this machine, which a program run here may watch so
    // that it ends with the engine however the engine ends; 0 on a machine the engine does not run on.
    readonly engine: () => number;
    // invariant: whether the machine is a virtual machine a Mac runs, which sleeps and wakes with that Mac: every
    // machine of the fleet but `This Mac`, the computer the engine runs on.
    readonly guest: () => boolean;
    // invariant: what the released Spwn still holds on this machine, handed by the adapter that reads its machines:
    // on This Mac and on every machine the released Spwn runs, until Spwn Next replaces it there; nothing on a machine
    // Spwn Next made. A part acts on none of it.
    readonly released: () => Released;
    // invariant: the files of the machine's home, through the one door of the files of a computer, to an extension
    // that declares the grant `host-files`. Only This Mac's home is reached so; every other machine refuses, and its
    // files are reached by its commands.
    readonly home: (context: Context) => Promise<Home>;
    // invariant: the plan of that name the extension declares in `admin`, its steps and the steps that take them back
    // all named before any runs: the engine asks the one port of root once for them all. A refusal rejects, and
    // nothing ran as root.
    readonly root: (context: Context, plan: string) => Promise<Rooted>;
    // invariant: the plain file name, right under a folder of the home this extension names in `home`, read through
    // the one door of files: no link is followed on its way, a file of a second name is refused, and a file not there
    // is refused. A machine whose files the engine holds no door to refuses.
    readonly read: (context: Context, folder: string, name: string) => Promise<Uint8Array>;
    // invariant: the plain file name, right under a folder of the home this extension names in `home`, removed
    // through the one door of files, as it was read just before: no link is followed on its way, nothing but a plain
    // file of one name is removed, and a file not there is refused, never a removal.
    readonly remove: (context: Context, folder: string, name: string) => Promise<void>;
    // invariant: whether a program is at an absolute path of the machine, its links followed, read through the one
    // door and never run. A machine whose files the engine holds no door to refuses.
    readonly installed: (context: Context, path: string) => Promise<boolean>;
};
