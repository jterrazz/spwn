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

type Held<T> = T extends Type<infer V> ? V : never;

const source = exactlyOne('source', 'is fetched from a `url` or written as a `run`');
const system = exactlyOne('system', 'names one system, by `os` or by `family`');
const one = exactlyOne('way', 'has exactly one way');

const script = object('a script', 'A script that installs an app.', {
    url: arm(source, filled, 'The address the script is fetched from, then run.', effect),
    run: arm(source, filled, 'The command line run as it is written.', effect),
});

const systems = enumOf({ says: 'macOS', value: 'macos' }, { says: 'every system', value: 'any' });
const families = enumOf(
    { says: 'Debian and its children', value: 'debian' },
    { says: 'every Linux', value: 'linux' },
);

const method = object('a method', 'How an app is installed on one system.', {
    os: arm(system, systems, 'The system the method is for.', effect),
    family: arm(system, families, 'The family of systems the method is for.', effect),
    needs: optional(needs, 'What this method asks of the machine.', effect),
    apt: arm(one, some, 'A way: the names asked of apt.', effect),
    cask: arm(one, filled, 'A way: the cask asked of Homebrew.', effect),
    bun: arm(
        one,
        filled,
        'A way: the name asked of Bun, which installs a command written for it.',
        effect,
    ),
    script: arm(one, maybe(script), 'A way: a script, fetched or written here.', effect),
    path: arm(one, some, 'A way: the folders the system already holds the command in.', effect),
});

const methods = list(method, atLeast(1));
const updates = enumOf({ says: 'the app brings itself up to date', value: 'self' });

export const app = object('an app', 'The one app a plugin installs.', {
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

export type Script = Held<typeof script>;
export type Method = Held<typeof method>;
export type App = Held<typeof app>;

// invariant: a method installs as root when its app or it says `needs: sudo`; its steps are then admin steps.
export function root(given: App, how: Method): boolean {
    return (given.needs ?? []).includes(sudo.value) || (how.needs ?? []).includes(sudo.value);
}
