import type { Files, Read } from '../../../../../engine/system/contract/files.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Declared } from '../../domain/setting.ts';

// value: the door of the files of the home of the user a machine runs as, which a setting that keeps blocks is
// written through, and the most bytes it takes of one; a machine whose home has no door rejects with why.
export type HomeFiles = Pick<Files, 'make' | 'remove' | 'write'> & {
    readonly most?: number;
    readonly read: (
        context: Context,
        name: string,
        most: number,
    ) => Promise<Pick<Read, 'bytes' | 'seen'>>;
};
export type Homes = (context: Context, machine: Machine) => Promise<HomeFiles>;

// value: the settings the store declares, by name.
export type Shelf = {
    readonly snapshot?: (context: Context) => Promise<Shelf>;
    readonly names?: () => Promise<readonly string[]>;
    // value: why each source that cannot be read is not, so a list says what it may lack.
    readonly unread?: readonly string[];
    readonly setting: (name: string) => Promise<readonly [declared: Declared, found: boolean]>;
};

// value: the plugins of the Library, as the program hands them: a plugin's file by its name, its bytes and whether a
// source holds it, and the name of every plugin.
export type Plugins = {
    readonly plugin: (
        context: Context,
        name: string,
    ) => Promise<readonly [raw: Uint8Array, found: boolean]>;
    // value: a source that cannot be read is handed to `unread`, and refuses none of the others.
    readonly plugins: (
        context: Context,
        unread?: (error: Error) => void,
    ) => Promise<readonly string[]>;
    // value: the file of every plugin by its name, each source opened once for all of them; a program that hands none
    // has each plugin read by itself.
    readonly manifests?:
        | ((
              context: Context,
              unread?: (error: Error) => void,
          ) => Promise<ReadonlyMap<string, Uint8Array>>)
        | undefined;
};

// value: the creation of a machine, by the name it is called now: a word its record keeps for as long as it lives,
// which a machine made again under the same name never shares; a machine no record holds rejects.
export type Born = (context: Context, machine: string) => Promise<string>;

// value: the data folder of an engine with no project, which the values are kept in: opened as it stands, none while
// it is not made, and made at need, when a value is first written.
export type Data = {
    readonly made: (context: Context) => Promise<Files>;
    readonly open: (context: Context) => Promise<Files | undefined>;
};

// value: the value each setting has on each machine: the one writer of what a setting is set to.
export type Values = {
    // value: every value kept for a machine, by the name of its setting, in one look.
    readonly all: (machine: string) => Promise<ReadonlyMap<string, string>>;
    readonly get: (
        machine: string,
        name: string,
    ) => Promise<readonly [value: string, set: boolean]>;
    readonly set: (machine: string, name: string, value: string) => Promise<void>;
    readonly unset: (machine: string, name: string) => Promise<void>;
};
