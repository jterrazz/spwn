import { wire } from '../../../kernel/schema/schema.ts';

const texts = wire.list(wire.text());

// value: one plugin of the Library a machine already holds, as an import read it: the manager that holds it, the
// packages its app names for that manager, and whether a plan brings it by itself, so the draft leaves it out.
export type Known = {
    readonly plugin: string;
    readonly manager: string;
    readonly packages: readonly string[];
    readonly brought: boolean;
};

const known = wire.document('PluginKnown', {
    plugin: wire.text(),
    manager: wire.text(),
    packages: texts,
    brought: wire.bool(),
});

// value: one package a manager of the machine holds that no plugin of the Library names: to sort.
export type Unsorted = {
    readonly manager: string;
    readonly package: string;
    readonly version?: string;
};

const unsorted = wire.document('PluginUnsorted', {
    manager: wire.text(),
    package: wire.text(),
    version: wire.sometimes(wire.text()),
});

// value: what an import read and wrote: the machine, the managers that answered and those it lacks, the plugins of the
// Library it holds, the packages to sort, the folder it wrote in, from `~/`, and the only two files it wrote there.
export type Imported = {
    readonly machine: string;
    readonly managers: readonly string[];
    readonly absent: readonly string[];
    readonly plugins: readonly Known[];
    readonly unsorted: readonly Unsorted[];
    readonly folder: string;
    readonly files: readonly string[];
};

export const imported = wire.document('PluginsImported', {
    machine: wire.text(),
    managers: texts,
    absent: texts,
    plugins: wire.list(known),
    unsorted: wire.list(unsorted),
    folder: wire.text(),
    files: texts,
});
