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
    required,
    rule,
    unique,
} from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';
import { filled, needs, some } from './words.ts';

// value: a script that installs an app: fetched from `url` or written as `run`, one of the two; a fetched one names
// the shell it is written for, `sh` when it names none (plan amendment 203 (a)).
export type Script = {
    readonly url?: string;
    readonly run?: string;
    readonly shell?: 'bash' | 'sh' | undefined;
};

// value: one script of an app, for the system it names or for every system when it names none, with what it asks of
// the machine and how drift sees what it did: the path it creates, or a command that answers 0 once it is done
// (ADR-021: a script drift cannot see is refused).
export type Scripted = Script & {
    readonly os?: 'macos' | undefined;
    readonly family?: 'debian' | 'linux' | undefined;
    readonly needs?: readonly 'sudo'[];
    readonly creates?: string;
    readonly check?: string;
};

// value: an installer package of macOS, fetched from its address and installed by macOS's `installer` once its bytes
// are the ones its sum pins.
export type Pkg = {
    readonly url: string;
    readonly sha256: string;
    readonly user?: boolean;
};

// value: the app named once per manager that can install it, each key a manager's key; their order means nothing.
export type From = {
    readonly apt?: readonly string[];
    readonly brew?: string;
    readonly cask?: string;
    readonly bun?: string;
    readonly uv?: string;
    readonly mise?: string;
    readonly pkg?: Pkg;
    readonly script?: readonly Scripted[];
};

// value: how an app is seen on a machine when nothing of Spwn installed it: the command it answers to, the folders
// the system holds it in. It never installs.
export type Present = {
    readonly command?: string;
    readonly paths?: readonly string[];
};

// value: the one app a plugin installs.
export type App = {
    readonly bundle?: string;
    readonly updates?: 'self' | undefined;
    readonly needs?: readonly 'sudo'[];
    readonly present?: Present;
    readonly from?: From;
};

// value: a manager a plugin brings once its app is installed, by the keys of `from:` it then answers to.
export type Manager = {
    readonly keys: readonly Managed[];
};

// value: a key of `from:` a manager plugin may bring.
export type Managed = 'apt' | 'brew' | 'bun' | 'cask' | 'mise' | 'uv';

const source = exactlyOne('source', 'is fetched from a `url` or written as a `run`');
const probe = exactlyOne(
    'probe',
    'is seen by the path it `creates` or by the `check` that answers 0 once it ran',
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

const scripted: Type<Scripted> = object(
    'a script',
    'A script that installs an app on the system it names, or on every system when it names none.',
    {
        os: optional(systems, 'The system the script is for.', effect),
        family: optional(families, 'The family of systems the script is for.', effect),
        needs: optional(needs, 'What this script asks of the machine.', effect),
        url: arm(source, filled, 'The address the script is fetched from, then run.', effect),
        run: arm(source, filled, 'The command line run as it is written.', effect),
        shell: optional(
            shells,
            'The shell a script fetched from its address is run by, handed its bytes: `sh` when none is named, or `bash`; a script written as `run` names none.',
            effect,
        ),
        creates: arm(
            probe,
            filled,
            'The path the script leaves once it ran: absolute or from `~/`, climbing nowhere.',
            effect,
        ),
        check: arm(probe, filled, 'A command that answers 0 once the script ran.', effect),
    },
    rule('one-system', 'os', (given) =>
        given.os !== undefined && given.family !== undefined
            ? 'it names its system twice: by `os` or by `family`, or by neither for every system'
            : '',
    ),
);

const scripts: Type<readonly Scripted[]> = list(scripted, atLeast(1));

const aptNames: Type<readonly string[]> = list(filled, atLeast(1), orOne());

const pkg: Type<Pkg> = object(
    'an installer package',
    "An installer package of macOS, fetched from its address and installed by macOS's `installer` as root once its bytes are the ones its sum pins.",
    {
        url: required(
            filled,
            'The address the package is fetched from: https, with no password and no space.',
            effect,
        ),
        sha256: required(
            filled,
            'The SHA-256 sum of the package, 64 lower-case hexadecimal digits: bytes of any other sum are never installed.',
            effect,
        ),
        user: optional(
            bool(),
            "Whether the package is Homebrew's, which installs for one account: the step names the account the plan runs as to it in `/var/tmp/.homebrew_pkg_user.plist`, the file such a package reads, never the one at the screen, and says that the package then takes Homebrew's newest release, which no sum pins.",
            effect,
        ),
    },
);

const from: Type<From> = object(
    'a way',
    'The app named once per manager that can install it: each key a manager, whose order means nothing.',
    {
        apt: optional(
            aptNames,
            'The packages asked of apt: a list, or one package written alone, `apt: ripgrep` for `apt: [ripgrep]`.',
            effect,
        ),
        brew: optional(
            filled,
            'The formula asked of Homebrew, a command of its core installed with what it depends on.',
            effect,
        ),
        cask: optional(filled, 'The cask asked of Homebrew.', effect),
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
        pkg: optional(
            pkg,
            'The installer package of macOS that installs it, pinned by its sum, run as root.',
            effect,
        ),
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

const present: Type<Present> = object(
    'a presence',
    'How the app is seen when nothing of Spwn installed it; it never installs.',
    {
        command: optional(
            filled,
            'The command the app answers to: one word, with no `/` and no space.',
            effect,
        ),
        paths: optional(
            some,
            'The folders the system already holds the command in: each absolute or from `~/`, climbing nowhere.',
            effect,
        ),
    },
    rule('says-how', '', (given) =>
        given.command === undefined && given.paths === undefined
            ? 'it says neither the command nor the folders the app is seen by'
            : '',
    ),
);

const updates: Type<'self'> = enumOf({ says: 'the app brings itself up to date', value: 'self' });

export const app: Type<App> = object(
    'an app',
    'The one app a plugin installs.',
    {
        bundle: optional(filled, 'The name the app has among the applications of macOS.', effect),
        updates: optional(updates, 'Who brings the app up to date.', effect),
        needs: optional(
            needs,
            'What installing asks of the machine, whatever the manager.',
            effect,
        ),
        present: optional(
            maybe(present),
            'How the app is seen when nothing of Spwn installed it.',
            effect,
        ),
        from: optional(maybe(from), 'The app named once per manager that can install it.', effect),
    },
    rule('installs-or-is-seen', '', (given) =>
        given.from === undefined && given.present === undefined
            ? 'its app says neither `from`, the managers that install it, nor `present`, how it is seen'
            : '',
    ),
    // invariant: an installer package keeps no record a machine can read back, so an app installed by one says how it
    // is seen (`present`): a package drift cannot see would be installed again by every plan, as a script that says
    // neither `creates` nor `check` is refused.
    rule('package-is-seen', '', (given) =>
        given.from?.pkg !== undefined && given.present === undefined
            ? 'its app is installed by an installer package and says no `present`, how it is seen once installed'
            : '',
    ),
);

const managed: Type<Managed> = enumOf(
    { says: 'apt', value: 'apt' },
    { says: 'the formulae of Homebrew', value: 'brew' },
    { says: 'the casks of Homebrew', value: 'cask' },
    { says: 'Bun', value: 'bun' },
    { says: 'uv', value: 'uv' },
    { says: 'mise', value: 'mise' },
);

const keys: Type<readonly Managed[]> = list(managed, atLeast(1), unique());

export const manager: Type<Manager> = object(
    'a manager',
    'The manager a plugin brings: the keys of `from:` the machine answers to once its app is installed.',
    {
        keys: required(keys, 'The keys of `from:` it answers to.', effect),
    },
);
