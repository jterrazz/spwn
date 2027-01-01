import type { Extension } from '../../../../extension/extension.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Home, Machine, Upheld } from '../../../../extension/machine.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import type { Section } from '../../../../kernel/configuration/configuration.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Found } from '../../../../kernel/confirmation/known.ts';
import type { Button } from '../../../../kernel/page/button.ts';
import type { Document } from '../../../../kernel/page/page.ts';
import type { Carry, Shelf, Store } from '../../../../kernel/record/record.ts';
import type { Mark } from '../../../../kernel/secret/mark.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import type { Folders } from '../../../facts/composition.ts';
import type { Found as Wanting } from '../../../findings/composition.ts';
import type { Need } from '../../../findings/contract/findings.ts';
import type { Here } from '../../../host/host.ts';
import type { Admin } from '../../../system/contract/root.ts';
import type { Broken, Left, Preparing } from './doctor.ts';
import type { Scopes } from './gate.ts';
import type { Port, Fleet as Reached } from './handle.ts';
import type { List } from './lists.ts';
import type { Looking } from './looked.ts';
import type { Briefed } from './pages.ts';
import type { Declared } from './switches.ts';

// value: whether Spwn made the machine of that name, as the record the engine of this Mac keeps of it says.
export type Made = (context: Context, machine: string) => Promise<boolean>;

// value: what answers each connection a machine makes at its door, for the machine the engine read on this Mac, and by
// which of its three sockets it came.
export type Doored = (
    context: Context,
    answer: (
        context: Context,
        connection: {
            readonly close: () => void;
            readonly carries?: () => () => void;
            readonly drained: () => Promise<void>;
            readonly read: () => Promise<Uint8Array | undefined>;
            readonly write: (bytes: Uint8Array) => void;
        },
        caller: { readonly creation: string; readonly id: string },
        way: 'agent' | 'engine' | 'pipe',
    ) => void,
) => Promise<void>;

// value: whether a host key, its line `ssh-ed25519` then its key, is pinned for a machine of this Mac.
export type Pinned = (context: Context, hostKey: string) => Promise<boolean>;

// value: a work done once after the engine opened, telling what it did; false asks for it again.
export type Settle = (context: Context, tell: (said: string) => void) => Promise<boolean>;

// value: what keeps machines running, as the machinery gives it: a look at them, handed whether a part keeps one; how one is
// kept, said wanted running first when asked; and what one that is stopped and should run needs of its owner.
export type Upholding = {
    readonly down: (context: Context, machine: string) => Promise<readonly Wanting[]>;
    readonly tick: (
        context: Context,
        asks: (context: Context, machine: string) => Promise<boolean>,
        tell: (said: string) => void,
    ) => Promise<void>;
    readonly upheld: (
        context: Context,
        machine: string,
        keep: boolean,
    ) => Promise<Omit<Upheld, 'asked'>>;
};

// value: the machines, as the machinery gives them to the engine: the calls that answer for them, the names of the ones that
// are there, whether one is there, a command run on one, whether Spwn made one, the page of the place of one, and the
// owner's ssh files written again as the engine opens. An error it answers is already one a person can read; what it
// does not give, no machine answers, and no machine is one Spwn made.
export type Fleet = Partial<Reached> & {
    // value: the public machine a word names. Build guests are visible only through the internal lookup.
    readonly resolve?: (context: Context, machine: string) => Promise<Found>;
    readonly calls?: readonly Handler[];
    readonly looking?: Looking;
    readonly wake?: () => void;
    // value: by the name of a read, what tells it that what it reads changed with no act of Spwn, while it is watched.
    readonly folders?: Folders | undefined;
    // value: the creation of the machine a word names, its id, an `@`, then when its record was written, which every
    // record the engine keeps about it is keyed by; none keys each by the word.
    readonly creation?: (context: Context, machine: string) => Promise<string>;
    readonly made?: Made;
    // value: whether the guest of a machine is proved to be the one Spwn made, which nothing but proof says; none proves none.
    readonly proved?: Made;
    readonly names?: (context: Context) => Promise<readonly string[]>;
    // value: the names the tree lists the machines by, which may name one no other reader of the names meets, or
    // refuse where the names are none; the names when it gives none.
    readonly listed?: (context: Context) => Promise<readonly string[]>;
    // value: the machines the tree names whatever the names answer, beside a refusal of the others; none when it
    // gives none.
    readonly here?: readonly string[];
    // value: the button that would change why the machines could not be listed, judged from the error they were
    // refused with by the one file that names the bricks; none knows none.
    readonly remedy?: (error: unknown) => Button | undefined;
    // value: what keeps the machines running that a part keeps so; none keeps none.
    readonly upholding?: Upholding;
    // value: whether a host key is pinned for a machine of this Mac, which the agent of the owner's ssh asks before it
    // keeps a binding; none says no host key is.
    readonly pinned?: Pinned;
    // value: begins to answer at the door of each machine, and ends with the context; none opens none.
    readonly doors?: Doored | undefined;
    readonly place?: (context: Context, machine: string) => Promise<Document>;
    readonly spell?: (context: Context) => Promise<void>;
    // value: what an engine that died left halfway, settled once this one answers; false when it cannot be tried now, so
    // it is asked again. None has nothing to settle.
    readonly settle?: Settle;
    // value: what of it Spwn could not settle by itself, each with its way out; none says nothing is left.
    readonly left?: Left;
    // value: why what runs the machines cannot run them, by its name, its state and its repair; none knows of none.
    readonly broken?: Broken;
    // value: what is said while what runs the machines is still being put in place; none knows of no such moment.
    readonly preparing?: Preparing;
    // value: a machine stopped, its disk kept, answering whether it ran; none stops none, and says no machine is there.
    readonly stop?: (context: Context, machine: string) => Promise<boolean>;
    // value: whether a machine is stopped now, so nothing is read on it while it is; none says no machine is.
    readonly stopped?: (context: Context, machine: string) => Promise<boolean>;
    // value: the context a call finds the machine it names in; none finds it in the look it shares.
    readonly naming?: (context: Context, machine: string) => Promise<Context>;
    // value: whether Spwn starts or stops a machine now, so no check is judged on it; none says it never does.
    readonly moving?: (machine: string) => boolean;
    // value: the processors and the memory in megabytes what runs a machine holds now, read at each asking; none says
    // it holds none.
    readonly sized?: (context: Context, machine: string) => Promise<Sized>;
    // value: one step run as root in a machine Spwn made, by this Mac's own engine alone; none runs none.
    readonly rooted?: (context: Context, machine: string, step: Admin) => Promise<void>;
    // value: the system a machine runs, `linux` or `macos`, as its record holds it: what a machine never read is taken
    // to run; none says the record holds none, as a build guest's, whose record never reads it.
    readonly system?: (context: Context, machine: string) => Promise<string>;
    // value: Spwn's block taken back from the owner's ssh configuration as Spwn is uninstalled; none writes nothing.
    readonly unled?: (context: Context) => Promise<void>;
};

// value: what every part gave, collected once, for the machine bricks that own each concept: the keys of a file,
// the switches' own first, each planned through the handle of who gave it and held to steps that run as the user; the
// effects of the plugins, held to the same; whether Spwn made a machine, as the fleet says it; the handle of a part on
// a machine, scoped by what the part declared; the pages of the extensions that say a line of a machine, each read
// through the handle of who gave it; what needs the owner on one machine, as the needs read it; and the shelf of the
// memory, which refuses every read and write until the engine opened it.
export type Given = {
    // value: says that a read the engine keeps, by its name, changed with no act: it is read again where it is watched.
    readonly aged: (read: string) => void;
    readonly publicOpen: Given['open'];
    readonly creation: (context: Context, machine: string) => Promise<string>;
    readonly called: (context: Context) => Promise<string>;
    readonly listed: (context: Context) => Promise<readonly string[]>;
    readonly mark: Mark;
    readonly now: () => Date;
    readonly briefs: readonly Briefed[];
    readonly effects: readonly Effect[];
    readonly keys: readonly Key[];
    readonly made: Made;
    readonly needs: (context: Context, machine: string) => Promise<readonly Need[]>;
    readonly open: (part: Extension) => (context: Context, machine: string) => Promise<Machine>;
    readonly shelf: Shelf;
    readonly sized: (context: Context, machine: string) => Promise<Sized>;
    readonly stopped: (context: Context, machine: string) => Promise<boolean>;
    // value: what a read of one machine is handed beside its needs: its size, and the title a face shows it by, none
    // for a machine shown by its name.
    readonly reads: {
        readonly sized: (context: Context, machine: string) => Promise<Sized>;
        readonly titled: (context: Context, machine: string) => Promise<string | undefined>;
    };
};

// value: the processors and the memory in megabytes a machine holds, each left out when it holds none.
export type Sized = { readonly cpus?: number; readonly memory?: number };

// value: what the machines are composed on: the shelf of the memory, which refuses every read and write until
// the engine opened it; what is told a machine just started, which never fails and answers what whoever started it should know; the one clock; the pages every part
// shows on a machine; this Mac's device key, its public line and its signature of a message; whether this Mac's book
// pairs a Mac of that name; a notice told the owner; the carry of every store of the engine whose rows name a machine;
// what follows a machine renamed outside the memory; every row the memory keeps about a creation of a machine
// forgotten, answering how many; the home of This Mac, opened once by the engine; and what says that a read changed.
export type Reach = {
    readonly aged: (read: string) => void;
    readonly carries: readonly Carry[];
    readonly follow: (context: Context, from: string, to: string) => Promise<void>;
    readonly forget: (context: Context, creation: string) => Promise<number>;
    readonly homed: (() => Promise<Home>) | undefined;
    readonly mark: Mark;
    readonly now: () => Date;
    readonly own: (context: Context) => Promise<string>;
    readonly pages: readonly Shown[];
    readonly paired: (context: Context, name: string) => Promise<boolean>;
    readonly shelf: Shelf;
    readonly sign: (
        context: Context,
        message: Uint8Array,
    ) => Promise<readonly [line: string, signature: Uint8Array]>;
    readonly started: (context: Context, machine: string) => Promise<string | undefined>;
    readonly tell: (title: string, body: string) => void;
};

// value: a page a part gives, as the machinery that shows the pages of a machine is told it: `code` is empty for a page
// whose body is blocks.
export type Shown = {
    readonly call: string;
    readonly code: string;
    readonly icon: string;
    readonly id: string;
    readonly order: number;
    readonly pattern: string;
    readonly title: string;
};

// value: what stands on the engine, as the one file that names the machine bricks hands it: the parts they give
// through the API, built from what every part gave, the machines, what the file a machine follows declares, the calls
// of the machinery that are no part's, the stores they keep, and the one port of root of a machine, given what tells whether
// Spwn made it.
// invariant: the engine names no machine brick. With nothing handed, it composes whole: no part of the core, no
// machine, no machine that follows a file, and every plan of admin steps refused before anything runs.
export type Machinery = {
    readonly denied?: ((context: Context, machine: string) => Promise<boolean>) | undefined;
    readonly calls?: (given: Given) => readonly Handler[];
    readonly declared?: (given: Given) => Declared;
    readonly fleet?: (reach: Reach) => Fleet;
    // value: the name This Mac has, read from the shelf of the memory, which a call confirmed on This Mac is matched
    // against; with none, This Mac is named This Mac.
    readonly here?: (shelf: Shelf) => Here;
    // value: the pages that list what a machine brick keeps, each read once for the whole program.
    readonly lists?: readonly List[];
    readonly parts?: (given: Given) => readonly Extension[];
    readonly root?: (made: Made) => Port | undefined;
    // value: what stands for each machine, which the gate judges a call of a machine by, asked once the parts are made; none
    // refuses every call of a machine.
    readonly scopes?: () => Scopes | undefined;
    // value: the sections of the configuration the machine bricks read, each declared by its brick.
    readonly sections?: readonly Section[];
    // value: the stores the machine bricks keep in the memory, each declared by its brick.
    readonly stores?: readonly Store[];
};
