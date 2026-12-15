import type { Context } from '../../../../../kernel/confirmation/context.ts';

// value: the name of this Mac as Spwn keeps it in the memory of its engine: its state, never a file of the owner.
export type Name = {
    readonly get: (context: Context) => Promise<readonly [name: string, found: boolean]>;
    readonly keep: (context: Context, name: string) => Promise<void>;
};

// value: the name of this Mac as the owner typed it, judged as a machine's name is: his words tidied, or refused for
// value: their form or for being This Mac's own word, one cause each (plan amendment 157, as 193 (3) asks for This
// value: Mac, GUIDE-FIX finding 5).
export type Judged = { readonly name: string } | { readonly refused: 'form' | 'this-mac' };
export type Judge = (raw: string) => Judged;

// value: whether a machine of the owner's fleet holds a name, which This Mac then may not take.
export type Taken = (context: Context, name: string) => Promise<boolean>;

// value: the folders of the program's data, made below the home through the one door, each with every folder on its
// way, none followed through a link; it answers each folder from `~/`.
export type Folders = {
    readonly make: (context: Context) => Promise<readonly string[]>;
    readonly planned: () => readonly string[];
};
