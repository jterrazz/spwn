import type { Extension } from '../../../../extension/extension.ts';
import type { Key } from '../../../../extension/key.ts';
import type { Section } from '../../../../kernel/configuration/configuration.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import type { Value } from '../../../../kernel/secret/value.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import type { Here } from '../../../host/host.ts';
import type { Port, Fleet as Reached } from './handle.ts';
import type { List } from './lists.ts';
import type { Declared } from './switches.ts';

// value: whether Spwn made the machine of that name, as the record the engine of this Mac keeps of it says.
export type Made = (context: Context, machine: string) => Promise<boolean>;

// value: whether a host key, its line `ssh-ed25519` then its key, is pinned for a machine of this Mac.
export type Pinned = (context: Context, hostKey: string) => Promise<boolean>;

// value: the delivery of a secret of the vault to a machine of this Mac it is granted to, which the start of a
// machine asks; the vault refuses it when the link asks it.
export type Deliver = (context: Context, machine: string, name: string) => Promise<Value>;

// value: the machines, as a space gives them to the engine: the names of the ones that are there, whether one is
// there, a command run on one, and whether Spwn made one. An error it answers is already one a person can read; what
// it does not give, no machine answers, and no machine is one Spwn made.
export type Fleet = Partial<Reached> & {
    readonly made?: Made;
    readonly names?: (context: Context) => Promise<readonly string[]>;
    // value: whether a host key is pinned for a machine of this Mac, which the agent of the owner's ssh asks before it
    // keeps a binding; none says no host key is.
    readonly pinned?: Pinned;
    // value: a machine stopped, its disk kept, answering whether it ran; none stops none, and says no machine is there.
    readonly stop?: (context: Context, machine: string) => Promise<boolean>;
    // value: Spwn's block taken back from the owner's ssh configuration as Spwn is uninstalled; none writes nothing.
    readonly unled?: (context: Context) => Promise<void>;
};

// value: what every part gave, collected once, for the bricks of a space that own each concept: the keys of a file,
// the switches' own first, each planned through the handle of who gave it and held to steps that run as the user; the
// effects of the plugins, held to the same; and whether Spwn made a machine, as the fleet says it.
export type Given = {
    readonly effects: readonly Effect[];
    readonly keys: readonly Key[];
    readonly made: Made;
};

// value: what the machines of a space are composed on: the shelf of the memory, which refuses every read and write
// until the engine opened it, and the vault's delivery of a secret to a machine.
export type Reach = { readonly deliver: Deliver; readonly shelf: Shelf };

// value: what stands on the engine, as the one file that names the bricks of the spaces hands it: the parts they give
// through the API, built from what every part gave, the machines, what the file a machine follows declares, and the
// one port of root of a machine, given what tells whether Spwn made it.
// invariant: the engine names no brick of a space. With nothing handed, it composes whole: no part of a space, no
// machine, no machine that follows a file, and every plan of admin steps refused before anything runs.
export type Spaces = {
    readonly declared?: (given: Given) => Declared;
    readonly fleet?: (reach: Reach) => Fleet;
    // value: the name This Mac has, read from the shelf of the memory, which a call confirmed on This Mac is matched
    // against; with none, This Mac is named This Mac.
    readonly here?: (shelf: Shelf) => Here;
    // value: the pages that list what a brick of a space keeps, each read once for its whole space.
    readonly lists?: readonly List[];
    readonly parts?: (given: Given) => readonly Extension[];
    readonly root?: (made: Made) => Port | undefined;
    // value: the sections of the configuration the bricks of the spaces read, each declared by its brick.
    readonly sections?: readonly Section[];
};
