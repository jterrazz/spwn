import type { InputOf, Reads } from '../../../kernel/call/call.ts';
import { wire } from '../../../kernel/schema/schema.ts';
import { notice, plan, step, value } from './documents.ts';
import type { Notice, Plan, Step, Value } from './documents.ts';
import {
    badExtends,
    badFile,
    followsNone,
    keyRefused,
    noFile,
    noTarget,
    unknownKey,
    unreadable,
    waitsOnItself,
} from './modes.ts';

export const previewInput = {
    machinefile: {
        help: 'the Machinefile, by its Library name or a path of the project, as `spwn machines create --from` names it',
        how: 'argument',
        path: true,
    },
    system: {
        help: 'the system of the machine it would make: ubuntu, debian, linux or macos; the one its image runs when left out, or linux when nothing says it',
        how: 'flag',
    },
    release: {
        help: 'the version of that system, like 24.04; when left out, the one its image says, or not checked',
        how: 'flag',
    },
    arch: {
        help: 'the architecture, like arm64; when left out, the one its image says, or not checked',
        how: 'flag',
    },
} as const;

export const coveredInput = {
    preview: { help: 'the digest of the preview the machine was created with', how: 'argument' },
    press: {
        help: 'the word the create was given beside it, which tells this create from any other',
        how: 'flag',
    },
} as const;

export type PreviewInput = InputOf<typeof previewInput>;
export type CoveredInput = InputOf<typeof coveredInput>;

// value: the system a preview is read for: its family, the distribution, and the version and the architecture asked,
// each left out when none was. `by` says who named the system: `flag` the person who asked, `image` the image the file
// names, `file` the file itself, when it is an image or builds one, and `assumed` nobody, so it is Linux.
export type Target = {
    readonly by: 'assumed' | 'file' | 'flag' | 'image';
    readonly system: string;
    readonly distro?: string;
    readonly release?: string;
    readonly arch?: string;
};

const target = wire.document('PreviewTarget', {
    by: wire.words('assumed', 'file', 'flag', 'image'),
    system: wire.text(),
    distro: wire.sometimes(wire.text()),
    release: wire.sometimes(wire.text()),
    arch: wire.sometimes(wire.text()),
});

// value: one source a preview was resolved from, by its kind (`file`, `pack` or `plugin`), its name and its sum.
export type Source = { readonly kind: string; readonly name: string; readonly digest: string };

const source = wire.document('PreviewSource', {
    kind: wire.text(),
    name: wire.text(),
    digest: wire.text(),
});

// value: one plugin a preview installs, in its order: what it is, the manager that installs it, each name asked of that
// manager with the version it is installed at, whether a step of it runs as administrator inside the guest, the
// addresses its steps name, and the plugins it requires.
export type Plugin = {
    readonly name: string;
    readonly summary: string;
    readonly manager: string;
    readonly packages: readonly { readonly name: string; readonly version: string }[];
    readonly admin: boolean;
    readonly fetches: readonly string[];
    readonly requires: readonly string[];
};

const pkg = wire.document('PreviewPackage', { name: wire.text(), version: wire.text() });

const plugin = wire.document('PreviewPlugin', {
    name: wire.text(),
    summary: wire.text(),
    manager: wire.text(),
    packages: wire.list(pkg),
    admin: wire.bool(),
    fetches: wire.list(wire.text()),
    requires: wire.list(wire.text()),
});

// value: the version a preview says of a name its manager picks on the guest.
export const chosen = 'chosen at install';

// value: one thing only the machine can say, by its kind: `chosen` a version its manager picks, `held` what its image
// already holds, `target` a part of its system none asked, `home` a setting its home may refuse, `script` what an
// address serves, `command` what a command answers, `key` what a key plans on the machine alone.
export type Unknown = Notice & {
    readonly kind: 'chosen' | 'command' | 'held' | 'home' | 'key' | 'script' | 'target';
};

const unknown = wire.document('PreviewUnknown', {
    key: wire.text(),
    kind: wire.words('chosen', 'command', 'held', 'home', 'key', 'script', 'target'),
    says: wire.text(),
});

// value: everything a Machinefile would do on a machine that does not exist: its sources, its plugins, its steps in the
// order of the plan, the values it declares (its image, its size, its settings, its checks), and what only the
// machine can say (`unknown`), under one digest of it all. `coverable` says whether one press may be offered: a plan is
// covered by no preview that is not.
export type Preview = {
    readonly file: string;
    readonly target: Target;
    readonly sources: readonly Source[];
    readonly plugins: readonly Plugin[];
    readonly steps: readonly Step[];
    readonly values: readonly Value[];
    readonly unknown: readonly Unknown[];
    readonly coverable: boolean;
    readonly notices?: readonly Notice[];
    readonly digest: string;
};

export const previewed = wire.document('MachinefilePreview', {
    file: wire.text(),
    target,
    sources: wire.list(source),
    plugins: wire.list(plugin),
    steps: wire.list(step),
    values: wire.list(value),
    unknown: wire.list(unknown),
    coverable: wire.bool(),
    notices: wire.sometimes(wire.list(notice)),
    digest: wire.text(),
});

// value: one difference between a plan and its preview, by its kind: `added` a step the preview did not show, `command`
// one it showed that does something else, `version` one that differs by its version alone, `order` one it showed at
// another place, `source` a file, a pack or a plugin that is not the one read, `notice` a sentence it did not say,
// `unread` what it could not show, `target` another file or system, `press` a machine this press did not make. `about`
// is the plugin, else the source, the machine or the key; `says` is the whole sentence.
export type Change = {
    readonly about: string;
    readonly key: string;
    readonly kind:
        | 'added'
        | 'command'
        | 'notice'
        | 'order'
        | 'press'
        | 'source'
        | 'target'
        | 'unread'
        | 'version';
    readonly says: string;
};

const change = wire.document('PreviewChange', {
    kind: wire.words(
        'added',
        'command',
        'notice',
        'order',
        'press',
        'source',
        'target',
        'unread',
        'version',
    ),
    key: wire.text(),
    about: wire.text(),
    says: wire.text(),
});

// value: whether the plan of a machine is covered by the preview it was created with: covered, with no difference; or
// not, with each difference said in `differences`, and at the same place in `changes` with its kind and what it is
// about. `absent` lists what the preview showed and the plan no longer needs; the plan is the
// one `machinefile plan` answers, with the digest an apply runs under.
export type Coverage = {
    readonly machine: string;
    readonly preview: string;
    readonly covered: boolean;
    readonly differences: readonly string[];
    readonly changes: readonly Change[];
    readonly absent: readonly string[];
    readonly plan: Plan;
};

export const coverage = wire.document('MachinefileCoverage', {
    machine: wire.text(),
    preview: wire.text(),
    covered: wire.bool(),
    differences: wire.list(wire.text()),
    changes: wire.list(change),
    absent: wire.list(wire.text()),
    plan,
});

export const previewOf: Reads<typeof previewInput, Preview> = {
    answers: previewed,
    errors: [
        noFile,
        badFile,
        unreadable,
        unknownKey,
        keyRefused,
        waitsOnItself,
        badExtends,
        noTarget,
    ],
    example: 'machinefile preview @spwn/developer --system ubuntu --release 24.04 --arch arm64',
    here: () => true,
    inputs: previewInput,
    mark: 'reads',
    name: 'machinefile.preview',
    scope: 'never',
    summary: 'Say everything a Machinefile would do on a new machine, before any machine exists.',
};

export const covered: Reads<typeof coveredInput, Coverage> = {
    answers: coverage,
    errors: [
        noFile,
        badFile,
        unreadable,
        unknownKey,
        keyRefused,
        followsNone,
        waitsOnItself,
        badExtends,
    ],
    example: 'machinefile covered 5e1f0c3a --on dev',
    inputs: coveredInput,
    mark: 'reads',
    name: 'machinefile.covered',
    scope: 'never',
    summary:
        'Say whether the plan of a machine just created does only what its preview showed, or name each difference.',
};
