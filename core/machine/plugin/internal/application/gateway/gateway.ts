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
    // record's has changed at its source.
    readonly plugin: (
        context: Context,
        name: string,
    ) => Promise<readonly [manifest: Manifest | undefined, found: boolean, source: string]>;
    readonly plugins: (context: Context) => Promise<readonly string[]>;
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
