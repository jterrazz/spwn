import {
    arm,
    atLeast,
    effect,
    enumOf,
    exactlyOne,
    list,
    maybe,
    object,
    optional,
    required,
} from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';
import { filled, needs, some, sudo, ways } from './words.ts';

// value: a script that installs an app: fetched from `url` or written as `run`, one of the two; a fetched one names
// the shell it is written for, `sh` when it names none (plan amendment 203 (a)).
export type Script = {
    readonly url?: string;
    readonly run?: string;
    readonly shell?: 'bash' | 'sh' | undefined;
};

// value: how an app is installed on one system: the system, by `os` or `family`, what it asks of the machine, and
// exactly one way.
export type Method = {
    readonly os?: 'any' | 'macos' | undefined;
    readonly family?: 'debian' | 'linux' | undefined;
    readonly needs?: readonly 'sudo'[];
    readonly apt?: readonly string[];
    readonly cask?: string;
    readonly formula?: string;
    readonly bun?: string;
    readonly script?: Script;
    readonly path?: readonly string[];
};

// value: the one app a plugin installs.
export type App = {
    readonly bundle?: string;
    readonly updates?: 'self' | undefined;
    readonly installs?: readonly ('apt' | 'bun' | 'cask' | 'formula' | 'path' | 'script')[];
    readonly needs?: readonly 'sudo'[];
    readonly methods: readonly Method[];
};

const source = exactlyOne('source', 'is fetched from a `url` or written as a `run`');
const system = exactlyOne('system', 'names one system, by `os` or by `family`');
const one = exactlyOne('way', 'has exactly one way');

const shells: Type<'bash' | 'sh'> = enumOf(
    { says: 'the POSIX shell of the system', value: 'sh' },
    { says: 'bash', value: 'bash' },
);

const script: Type<Script> = object('a script', 'A script that installs an app.', {
    url: arm(source, filled, 'The address the script is fetched from, then run.', effect),
    run: arm(source, filled, 'The command line run as it is written.', effect),
    shell: optional(
        shells,
        'The shell a script fetched from its address is run by, handed its bytes: `sh` when none is named, or `bash`; a script written as `run` names none.',
        effect,
    ),
});

const systems: Type<'any' | 'macos'> = enumOf(
    { says: 'macOS', value: 'macos' },
    { says: 'every system', value: 'any' },
);
const families: Type<'debian' | 'linux'> = enumOf(
    { says: 'Debian and its children', value: 'debian' },
    { says: 'every Linux', value: 'linux' },
);

const method: Type<Method> = object('a method', 'How an app is installed on one system.', {
    os: arm(system, systems, 'The system the method is for.', effect),
    family: arm(system, families, 'The family of systems the method is for.', effect),
    needs: optional(needs, 'What this method asks of the machine.', effect),
    apt: arm(one, some, 'A way: the names asked of apt.', effect),
    cask: arm(one, filled, 'A way: the cask asked of Homebrew.', effect),
    formula: arm(
        one,
        filled,
        'A way: the formula asked of Homebrew, a command of its core installed with what it depends on.',
        effect,
    ),
    bun: arm(
        one,
        filled,
        'A way: the name asked of Bun, which installs a command written for it.',
        effect,
    ),
    script: arm(one, maybe(script), 'A way: a script, fetched or written here.', effect),
    path: arm(one, some, 'A way: the folders the system already holds the command in.', effect),
});

const methods: Type<readonly Method[]> = list(method, atLeast(1));
const updates: Type<'self'> = enumOf({ says: 'the app brings itself up to date', value: 'self' });

export const app: Type<App> = object('an app', 'The one app a plugin installs.', {
    bundle: optional(filled, 'The name the app has among the applications of macOS.', effect),
    updates: optional(updates, 'Who brings the app up to date.', effect),
    installs: optional(
        ways,
        'The ways this app gives the methods of the other plugins once it is installed.',
        effect,
    ),
    needs: optional(needs, 'What installing asks of the machine, whatever the method.', effect),
    methods: required(methods, 'How the app is installed, one method per system.', effect),
});

// invariant: a method installs as root when its app or it says `needs: sudo`; its steps are then admin steps.
export function root(given: App, how: Method): boolean {
    return (given.needs ?? []).includes(sudo.value) || (how.needs ?? []).includes(sudo.value);
}
