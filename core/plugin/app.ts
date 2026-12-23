import {
    arm,
    atLeast,
    bool,
    effect,
    enumOf,
    exactlyOne,
    list,
    maybe,
    object,
    optional,
    orOne,
    pattern,
    required,
    rule,
    string,
    unique,
} from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';
import { filled } from './words.ts';

// value: the installer comes from a URL, a file in the plugin or an inline command.
export type Script = {
    readonly from?: string;
    readonly url?: string;
    readonly run?: string;
    readonly shell?: 'bash' | 'sh' | undefined;
};

// value: how Spwn sees that an app is already on a machine, one way of three (ADR-030): the command it answers to on
// the user's PATH, the path the system holds it at, or one of several, or a script that answers 0 once it is there.
export type InstalledIf = {
    readonly command?: string;
    readonly path?: readonly string[];
    readonly script?: string;
};

// value: one script of an app, for the system it names or for every system when it names none, whether it runs as an
// administrator, and how drift sees what it did (ADR-021: a script drift cannot see is refused; ADR-030: one key says
// it, `installed-if`).
export type Scripted = Script & {
    readonly os?: 'macos' | undefined;
    readonly family?: 'debian' | 'linux' | undefined;
    readonly sudo?: boolean;
    readonly 'installed-if': InstalledIf;
};

// value: an installer package of macOS, fetched from its address over https and installed by macOS's `installer`;
// Homebrew's own package says so, as it installs for one account.
export type Pkg = {
    readonly url: string;
    readonly homebrew?: boolean;
};

// value: the app named once per manager that can install it, each key a manager's key; their order means nothing.
export type Install = {
    readonly apt?: readonly string[];
    readonly brew?: string;
    readonly cask?: string;
    readonly mas?: string;
    readonly bun?: string;
    readonly uv?: string;
    readonly mise?: string;
    readonly pkg?: Pkg;
    readonly script?: readonly Scripted[];
};

// value: the one app a plugin installs.
export type App = {
    readonly bundle?: string;
    readonly updates?: 'self' | undefined;
    readonly sudo?: boolean;
    readonly 'installed-if'?: InstalledIf;
    readonly prefer?: Preferred;
    readonly install?: Install;
};

// value: the manager an app is installed by on a system where nothing of it is there.
export type Preferred = { readonly linux?: 'mise' };

// value: a manager a plugin brings once its app is installed, by the keys of `install:` it then answers to.
export type Manager = {
    readonly keys: readonly Managed[];
};

// value: a key of `install:` a manager plugin may bring.
export type Managed = 'apt' | 'brew' | 'bun' | 'cask' | 'mas' | 'mise' | 'uv';

const source = exactlyOne('source', 'uses a `url`, a file `from` the plugin or an inline `run`');
const installer = string(
    pattern(
        '^scripts/install(-(macos|linux|debian))?[.]sh$',
        'an install script such as `scripts/install.sh` or `scripts/install-linux.sh`',
    ),
);
const seen = exactlyOne(
    'seen',
    'is seen by one `command` on the PATH, one `path` on the machine or one `script` that answers 0',
);

const shells: Type<'bash' | 'sh'> = enumOf(
    { says: 'the POSIX shell of the system', value: 'sh' },
    { says: 'bash', value: 'bash' },
);

const systems: Type<'macos'> = enumOf({ says: 'macOS', value: 'macos' });
const families: Type<'debian' | 'linux'> = enumOf(
    { says: 'Debian and its children', value: 'debian' },
    { says: 'every Linux', value: 'linux' },
);

const oneOrMore: Type<readonly string[]> = list(filled, atLeast(1), orOne());

const installedIf: Type<InstalledIf> = object(
    'a sign',
    'How Spwn sees that the app is already on the machine, one way of three; it never installs.',
    {
        command: arm(
            seen,
            filled,
            'The command the app answers to on the PATH: one word, with no `/` and no space.',
            effect,
        ),
        path: arm(
            seen,
            oneOrMore,
            'The path the app is at once installed, a file or a folder: absolute or from `~/`, climbing nowhere. Of a list, any one is enough.',
            effect,
        ),
        script: arm(
            seen,
            filled,
            'A script that answers 0 once the app is there; Spwn does not run it before the owner consents.',
            effect,
        ),
    },
);

const scripted: Type<Scripted> = object(
    'a script',
    'A script that installs an app on the system it names, or on every system when it names none.',
    {
        os: optional(systems, 'The system the script is for.', effect),
        family: optional(families, 'The family of systems the script is for.', effect),
        sudo: optional(
            bool(),
            'Whether this script runs as an administrator, through the one port of root.',
            effect,
        ),
        url: arm(source, filled, 'The address the script is fetched from, then run.', effect),
        from: arm(
            source,
            installer,
            'A file in the plugin, read into the plan and run by `/bin/sh -c`. Use `scripts/install.sh` or add the system suffix `-linux`, `-debian` or `-macos` before `.sh`.',
            effect,
        ),
        run: arm(source, filled, 'The command line run as it is written.', effect),
        shell: optional(
            shells,
            'The shell a script fetched from its address is run by, handed its bytes: `sh` when none is named, or `bash`; omit this for `run` and `from`.',
            effect,
        ),
        'installed-if': required(
            installedIf,
            'How drift sees what the script did: the `path` it leaves, the `command` it puts on the PATH, or a `script` that answers 0, which no check runs yet.',
            effect,
        ),
    },
    rule('one-system', 'os', (given) =>
        given.os !== undefined && given.family !== undefined
            ? 'it names its system twice: by `os` or by `family`, or by neither for every system'
            : '',
    ),
);

const scripts: Type<readonly Scripted[]> = list(scripted, atLeast(1));

const pkg: Type<Pkg> = object(
    'an installer package',
    "An installer package of macOS, fetched from its address and installed by macOS's `installer` as root.",
    {
        url: required(
            filled,
            'The address the package is fetched from: https, with no password and no space.',
            effect,
        ),
        homebrew: optional(
            bool(),
            "Whether the package is Homebrew's, which installs for one account: the step names the account the plan runs as to it in `/var/tmp/.homebrew_pkg_user.plist`, the file such a package reads, never the one at the screen.",
            effect,
        ),
    },
);

const install: Type<Install> = object(
    'a way',
    'The app named once per manager that can install it: each key a manager, whose order means nothing.',
    {
        apt: optional(
            oneOrMore,
            'The packages asked of apt: a list, or one package written alone, `apt: ripgrep` for `apt: [ripgrep]`.',
            effect,
        ),
        brew: optional(
            filled,
            'The formula asked of Homebrew, a command of its core installed with what it depends on.',
            effect,
        ),
        cask: optional(filled, 'The cask asked of Homebrew.', effect),
        mas: optional(
            filled,
            'The id of the app asked of the App Store through mas, which installs only an app the signed-in account already owns.',
            effect,
        ),
        bun: optional(
            filled,
            'The name asked of Bun, which installs a command written for it.',
            effect,
        ),
        uv: optional(
            filled,
            'The name asked of uv, which installs a tool written in Python.',
            effect,
        ),
        mise: optional(
            filled,
            'The tool asked of mise, a language or a tool of its registry, `node` or `aqua:BurntSushi/ripgrep`, with no version: a file pins one with `via` and `version`.',
            effect,
        ),
        pkg: optional(pkg, 'The installer package of macOS that installs it, run as root.', effect),
        script: optional(
            scripts,
            'The scripts that install it, one per system they name; two for one system are refused.',
            effect,
        ),
    },
    rule('names-a-manager', '', (given) =>
        Object.keys(given).length === 0 ? 'it names no manager' : '',
    ),
);

const updates: Type<'self'> = enumOf({ says: 'the app brings itself up to date', value: 'self' });

const byItself: Type<'mise'> = enumOf({ says: 'mise', value: 'mise' });

const preferred: Type<Preferred> = object(
    'a preference',
    'The manager that installs the app on a system, among those its `install:` names.',
    {
        linux: optional(byItself, 'The manager that installs it on Linux.', effect),
    },
);

export const app: Type<App> = object(
    'an app',
    'The one app a plugin installs.',
    {
        bundle: optional(
            filled,
            'The name of the app among macOS applications. Not read yet.',
            effect,
        ),
        updates: optional(updates, 'Who brings the app up to date. Not read yet.', effect),
        sudo: optional(
            bool(),
            'Whether installing runs as an administrator, whatever the manager.',
            effect,
        ),
        'installed-if': optional(
            maybe(installedIf),
            'How Spwn sees that the app is already on the machine when nothing of Spwn installed it. An app-level `installed-if: { script }` is refused until L5.',
            effect,
        ),
        prefer: optional(
            maybe(preferred),
            'The manager that installs it where no copy is there and no file names a way: a copy already there, whoever put it, stays.',
            effect,
        ),
        install: optional(
            maybe(install),
            'The app named once per manager that can install it.',
            effect,
        ),
    },
    rule('installs-or-is-seen', '', (given) =>
        given.install === undefined && given['installed-if'] === undefined
            ? 'its app says neither `install`, the managers that install it, nor `installed-if`, how it is seen'
            : '',
    ),
    rule('prefers-its-own', 'prefer', (given) => {
        const { linux } = given.prefer ?? {};
        return linux === undefined || Object.keys(given.install ?? {}).includes(linux)
            ? ''
            : `its app prefers ${linux}, which its \`install\` does not name`;
    }),
    // invariant: an installer package keeps no record a machine can read back, so an app installed by one says how it
    // is seen (`installed-if`): a package drift cannot see would be installed again by every plan, as a script that
    // says no `installed-if` is refused.
    rule('package-is-seen', '', (given) =>
        given.install?.pkg !== undefined && given['installed-if'] === undefined
            ? 'its app is installed by an installer package and says no `installed-if`, how it is seen once installed'
            : '',
    ),
);

const managed: Type<Managed> = enumOf(
    { says: 'apt', value: 'apt' },
    { says: 'the formulae of Homebrew', value: 'brew' },
    { says: 'the casks of Homebrew', value: 'cask' },
    { says: 'the App Store, through mas', value: 'mas' },
    { says: 'Bun', value: 'bun' },
    { says: 'uv', value: 'uv' },
    { says: 'mise', value: 'mise' },
);

const keys: Type<readonly Managed[]> = list(managed, atLeast(1), unique());

export const manager: Type<Manager> = object(
    'a manager',
    'The manager a plugin brings: the keys of `install:` the machine answers to once its app is installed.',
    {
        keys: required(keys, 'The keys of `install:` it answers to.', effect),
    },
);
