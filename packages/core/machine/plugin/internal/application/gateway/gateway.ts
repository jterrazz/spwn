import type { RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Machine } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Manifest } from '../../../../../plugin/manifest.ts';
import type { Install } from '../../../contract/documents.ts';

// value: the plugins of the Library, as the program hands them: one read by its name, whether a source holds it, and
// the names of every plugin it holds.
export type Library = {
    // invariant: a plugin is given with the digest of all the owner consents to when he installs it: every byte of its
    // file as a source holds it, and every byte of each file it takes from the store. Nothing of the plugin is left
    // out by a list of fields, since none is kept: a permission, a `requires`, a service, a field a later API adds, or
    // a byte no reading keeps is another digest. A record keeps it, and a plugin whose digest is no longer its
    // record's has changed at its source. Beside it is the digest of what the plugin does (`runs`), which its sentence,
    // its title and its comments do not move: a change of those alone installs nothing again.
    readonly plugin: (
        context: Context,
        name: string,
    ) => Promise<
        readonly [manifest: Manifest | undefined, found: boolean, source: string, runs: string]
    >;
    // value: every plugin of the Library, by its name; a source that cannot be read is handed to `unread` and refuses
    // none of the others, or refuses the read when no `unread` is asked with.
    readonly plugins: (
        context: Context,
        unread?: (error: Error) => void,
    ) => Promise<readonly string[]>;
    // invariant: a pack is given as the plugins it names, in their order, or none when no source holds it; one that
    // names anything else is refused whole.
    readonly pack: (context: Context, name: string) => Promise<readonly string[] | undefined>;
};

// value: the install records of the engine's memory.
export type Records = {
    // invariant: every record of the machine; one that cannot be read, empty or cut short, is named in damaged and
    // never read as one that added nothing.
    readonly of: (
        context: Context,
        machine: string,
    ) => Promise<readonly [records: readonly Install[], damaged: readonly string[]]>;
    // invariant: a record is written whole in one step, over the one it replaces, or the old one is left as it was.
    readonly put: (context: Context, record: Install) => Promise<void>;
    readonly forget: (context: Context, machine: string, plugin: string) => Promise<void>;
};

// value: the one port of root of a machine, which every admin step runs through.
export type Root = (context: Context, machine: Machine) => Promise<RootPort>;

// value: where an import writes: the folder the owner named, judged and said from `~/` before anything is read
// (`placed`), and the files of a draft written in it, each by its name.
export type Drafts = {
    // invariant: a folder that is no clean path below the home refuses before anything of the machine is read.
    readonly placed: (folder: string) => string;
    // invariant: the files land in the folder named and nowhere else, the folder made when it is not there; a folder
    // that already holds one of them refuses before any is written, so a draft the owner edited is never replaced.
    readonly write: (
        context: Context,
        folder: string,
        files: ReadonlyMap<string, string>,
    ) => Promise<void>;
};

// value: what the file a machine follows declares under one key, as the engine reads it: the file's name, the
// document under the key, empty when it says none, and whether the machine follows a file at all; a key read by its
// leaves (`leaves`) is resolved leaf by leaf over the chain.
export type Declared = (
    context: Context,
    machine: string,
    key: string,
    leaves?: boolean,
) => Promise<readonly [file: string, wanted: string, follows: boolean]>;
