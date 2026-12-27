import {
    atLeast,
    bool,
    Document,
    label,
    list,
    nonEmpty,
    object,
    optional,
    pattern,
    required,
    string,
    unique,
    wire,
} from '../../../kernel/schema/schema.ts';
import type { Type } from '../../../kernel/schema/schema.ts';
import { apart } from './apart.ts';
import type { Apart } from './apart.ts';

const digest = string(pattern('^sha256:[0-9a-f]{64}$', 'a sha256 digest'));

const name = string(nonEmpty());

const recorded = string(
    pattern(
        '^(apt|brew|bun|cask|mise|script|uv)$',
        'the key of a manager that keeps a record: apt, brew, bun, cask, mise, script or uv',
    ),
);

const asked = list(name, atLeast(1), unique());

const taken = list(name, unique());

const receipt = object('a package receipt', 'The copy installed by a successful step.', {
    name: required(name, 'the package the step installed', label),
    copy: required(name, 'the identity read from the package manager after installation', label),
    confirmed: optional(
        bool(),
        'set when a person said this copy is still the one installed before receipts were kept, for updates only',
        label,
    ),
});

const copies = object(
    'the copies of another manager',
    'What a move began to install by another manager, or left there.',
    {
        way: required(recorded, 'the key of that manager', label),
        names: required(asked, 'the names Spwn asked of it', label),
        receipts: required(
            list(receipt),
            'the copies Spwn knows it installed, while their identities still match',
            label,
        ),
    },
);

const versioned = object(
    'a version',
    'One name an install asked of its manager, at the version it installed.',
    {
        name: required(name, 'the name asked of the manager', label),
        version: required(name, 'the version the manager answered for it', label),
    },
);

const removal = object(
    'the removal of a script',
    'What takes back what an install script did, as it was when the install ran it.',
    {
        script: required(name, 'the words of the script, which a removal shows and runs', label),
        root: required(bool(), 'whether it runs as an administrator, as the install did', label),
    },
);

export type Removal = typeof removal extends Type<infer V> ? V : never;

// invariant: a record names its machine, its plugin, its way and at least one name: an empty record is unfit, and is
// never read as one that added nothing.
const install = object(
    'an install record',
    "What one install of a plugin's app asked of its manager, and what of it the machine did not hold before.",
    {
        machine: required(
            name,
            'the creation of the machine the plugin is installed on: its id, an @, then when it was made',
            label,
        ),
        plugin: required(name, 'the plugin, by its Library name', label),
        way: required(recorded, 'the key of the manager it was installed by', label),
        names: required(
            asked,
            'every name the method asked of its manager; for a script, the address it fetched or the words it ran',
            label,
        ),
        added: required(
            taken,
            'the names reported as additions, which alone cannot authorize removal',
            label,
        ),
        source: required(
            digest,
            'the digest of the plugin the owner consented to, every byte of its file and of each file it takes from the store, which a later install or update must find again',
            label,
        ),
        runs: optional(digest, 'the digest of what it does, apart from its words', label),
        before: optional(
            taken,
            'the names the machine already held before this plugin, which a removal leaves',
            label,
        ),
        receipts: optional(
            list(receipt),
            'the installed copies Spwn can remove while their identities still match',
            label,
        ),
        elsewhere: optional(
            list(copies),
            'the copies of this plugin by another manager, which an unfinished move may have left',
            label,
        ),
        versions: optional(
            list(versioned),
            'each name its manager was asked for, with the version it answered and the step installed it at; none for a script, and none for a step whose manager the same plan installed until it ran',
            label,
        ),
        removal: optional(
            removal,
            'for a script, what takes back what it did; none when its plugin gave none',
            label,
        ),
        sign: optional(
            name,
            'for a script, the path or the command that shows it ran, which a removal names when it stays',
            label,
        ),
        begun: optional(
            bool(),
            'set until verification succeeds, a retry checks all current requirements and repairs missing packages',
            label,
        ),
    },
);

export type Install = typeof install extends Type<infer V> ? V : never;

export const installDocument = new Document({
    address: 'packages/core/machine/plugin/README.md',
    kind: 'install',
    root: install,
});

// value: what a person did by hand to a thing a plugin placed: whether it is gone or changed, why it is said, and what
// brings the plugin's own back.
export type ByHand = {
    readonly state: 'changed' | 'gone';
    readonly why: string;
    readonly fix: string;
};

// value: what is known of one app a plugin installs, on one machine, which the overview judges into a row: whether the
// file the machine follows names it; the manager, name and version Spwn's record holds it by (`kept`); whether it is
// seen with no record; the manager and name an app with no record is held by, or the file picks (`picks`); the manager
// the file now picks for an app kept by another (`moves`); whether its plugin changed since its install; whether its
// install is still begun; whether it is a manager Spwn installed that the machine lacks now (`gone`); and the newer
// version its manager names (`latest`), and why an update would leave it at the one it has (`left`); what a person did by
// hand to what it placed (`handmade`); and whether it installs no app and is there by what it placed alone (`placed`).
export type Standing = {
    readonly handmade?: ByHand;
    readonly placed?: boolean;
    readonly plugin: string;
    readonly named: boolean;
    readonly kept?: { readonly manager: string; readonly pkg: string; readonly version?: string };
    readonly seen?: boolean;
    readonly picks?: { readonly manager: string; readonly pkg: string };
    readonly moves?: string;
    readonly rewritten?: boolean;
    readonly begun?: boolean;
    readonly gone?: boolean;
    readonly latest?: string;
    readonly left?: string;
};

// value: one plugin as a machine carries it: its name, the way it was installed by, what its install added, and,
// while its record is still begun, that it is: an install that did not reach its end, which the next one runs again.
export type Carried = {
    readonly plugin: string;
    readonly way: string;
    readonly names: readonly string[];
    readonly added: readonly string[];
    readonly begun?: boolean;
};

const texts = wire.list(wire.text());
const carried = wire.document('Carried', {
    plugin: wire.text(),
    way: wire.text(),
    names: texts,
    added: texts,
    begun: wire.sometimes(wire.bool()),
});

export type Carries = Pick<Changed, 'machine' | 'notices'> & {
    readonly plugins: readonly Carried[];
    readonly apps?: readonly Apart[];
};

export const carries = wire.document('Carries', {
    machine: wire.text(),
    plugins: wire.list(carried),
    apps: wire.sometimes(wire.list(apart)),
    notices: wire.sometimes(texts),
});

// value: one plugin of the Library on a machine: whether it is installed, by which way, the method chosen for the
// machine's system, what it requires, what its install added, and each name its manager was asked for with the version
// Spwn installed it at, none when nobody said one, the version its manager names now when it is newer
// (`newest`), and what a person must know of it: a file gone or changed by hand, with what repairs it (`notices`).
export type Shown = {
    readonly plugin: string;
    readonly summary: string;
    readonly installed: boolean;
    readonly way: string;
    readonly requires: readonly string[];
    readonly names: readonly string[];
    readonly added: readonly string[];
    readonly versions?: readonly { readonly name: string; readonly version: string }[];
    readonly newest?: string;
    readonly notices?: readonly string[];
};

const version = wire.document('PluginVersion', { name: wire.text(), version: wire.text() });

export const shown = wire.document('PluginShown', {
    plugin: wire.text(),
    summary: wire.text(),
    installed: wire.bool(),
    way: wire.text(),
    requires: texts,
    names: texts,
    added: texts,
    versions: wire.sometimes(wire.list(version)),
    newest: wire.sometimes(wire.text()),
    notices: wire.sometimes(texts),
});

// value: one step that ran, the words a person approved, whether it ran as root, and the files it said it may change,
// or why it could not say them.
export type Done = {
    readonly plugin: string;
    readonly does: string;
    readonly root?: boolean;
    readonly writes: readonly string[];
    readonly unknown?: string;
};

const done = wire.document('PluginDone', {
    plugin: wire.text(),
    does: wire.text(),
    root: wire.sometimes(wire.bool()),
    writes: texts,
    unknown: wire.sometimes(wire.text()),
});

export type Changed = {
    readonly machine: string;
    readonly steps: readonly Done[];
    readonly notices?: readonly string[];
};

export const changed = wire.document('Changed', {
    machine: wire.text(),
    steps: wire.list(done),
    notices: wire.sometimes(texts),
});

// value: the steps an install would carry on a machine, in their order, each as a step that ran says it: the refresh of
// a manager's lists first when it asks one, each version as those lists stand; nothing of it ran. Its digest names these
// steps on this machine alone, `notices` apart, and an install handed it back runs them or nothing.
export type Planned = {
    readonly machine: string;
    readonly digest: string;
    readonly steps: readonly Done[];
    readonly notices?: readonly string[];
};

export const planned = wire.document('PluginsPlanned', {
    machine: wire.text(),
    digest: wire.text(),
    steps: wire.list(done),
    notices: wire.sometimes(texts),
});

// value: the plugins a document of the key `plugins` lists, by their Library names.
export const listed = texts;
