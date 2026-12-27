import type { Machine } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Check } from '../../../../../plugin/manifest.ts';
import type { Standing } from '../../domain/item.ts';

// value: what the file a machine follows declares under one key, as the engine reads it: the file's name, the
// document under the key, empty when it says none, and whether the machine follows a file at all; a key read by its
// leaves (`leaves`) is resolved leaf by leaf over the chain.
export type Declared = (
    context: Context,
    machine: string,
    key: string,
    leaves?: boolean,
) => Promise<readonly [file: string, wanted: string, follows: boolean]>;

// value: a check as one plugin of the Library gives it: the plugin, by its Library name, which says its source, and
// the check its file declares.
export type Giver = { readonly plugin: string; readonly check: Check };

// value: the checks the plugins of the Library declare, each asked by its name: every plugin that gives it, in the
// store the program carries and in every source the owner added, by name; none when no plugin gives it. Which of
// them is read, and whether any is, is never the shelf's to say (`givenBy`).
export type Givers = (name: string) => readonly Giver[];

export type Shelf = {
    readonly scan: () => Promise<Givers>;
};

// value: what is known of every app the file a machine follows names, and of every app Spwn installed on it, as the
// plugin brick reads them.
export type Items = (context: Context, machine: Machine) => Promise<readonly Standing[]>;

// value: a plugin of a machine with every plugin recorded there that needs it, so the removal of them all is refused for
// none of them.
export type Needing = (
    context: Context,
    machine: Machine,
    plugin: string,
) => Promise<readonly string[]>;
