import {
    effect,
    enumOf,
    list,
    object,
    optional,
    pattern,
    required,
    rule,
    string,
} from '../kernel/schema/schema.ts';
import type { Type } from '../kernel/schema/schema.ts';

// value: the four kinds of value a default of macOS is written as, each read back by `defaults read-type`.
export type Kind = 'bool' | 'float' | 'int' | 'string';

// value: the four processes a default may name to restart once it is written, each read again by the process only.
export type Restart = 'ControlCenter' | 'Dock' | 'Finder' | 'SystemUIServer';

// value: one default of macOS a plugin holds, its value its own (the setup architecture's 3.7, item 3): a key of a
// domain of the user's, the kind it is written as, the value, and the process restarted once it is written.
export type Default = {
    readonly domain: string;
    readonly key: string;
    readonly type: Kind;
    readonly value: string;
    readonly restarts?: Restart;
};

// invariant: a default is one of the user's own: its domain is a name in reverse-DNS form or `NSGlobalDomain`, never a
// path (`/Library/...`, `~/...`), never `-currentHost` or any word that opens with a dash, and none of the domains macOS
// keeps for its sign-in and its security (`deniedDomain`), which a default of a plugin never writes.
const domain: Type<string> = string(
    pattern(
        String.raw`^[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z0-9][A-Za-z0-9-]*)+$|^NSGlobalDomain$`,
        'a domain of the user, in reverse-DNS form as `com.apple.dock`, or `NSGlobalDomain`',
    ),
);

// value: the domains no default of a plugin writes, read in lower case: macOS's sign-in window, and every domain of its
// security and of its privacy grants (TCC).
export function deniedDomain(given: string): boolean {
    const lower = given.toLowerCase();
    return (
        lower === 'com.apple.loginwindow' ||
        lower.startsWith('com.apple.security') ||
        lower.startsWith('com.apple.tcc')
    );
}

const defaultKey: Type<string> = string(
    pattern(
        String.raw`^[A-Za-z0-9_][A-Za-z0-9_.-]*$`,
        'a key of the domain in letters, digits, `_`, `.` and `-`, opening with no dot or dash',
    ),
);

const kind: Type<Kind> = enumOf(
    { says: 'yes or no, written `true` or `false`', value: 'bool' },
    { says: 'a whole number', value: 'int' },
    { says: 'a number, with a decimal point or none', value: 'float' },
    { says: 'one line of text', value: 'string' },
);

const restart: Type<Restart> = enumOf(
    { says: 'the Dock', value: 'Dock' },
    { says: 'the Finder', value: 'Finder' },
    { says: 'the menu bar', value: 'SystemUIServer' },
    { says: 'the Control Center', value: 'ControlCenter' },
);

const numbers: Readonly<Record<'float' | 'int', RegExp>> = {
    float: /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/u,
    int: /^-?(?:0|[1-9]\d*)$/u,
};

// value: whether a value fits the kind it is written as: a string is one line with no control character.
export function fitsKind(type: Kind, value: string): boolean {
    switch (type) {
        case 'bool': {
            return value === 'true' || value === 'false';
        }
        case 'string': {
            return !/\p{Cc}/u.test(value);
        }
        default: {
            return numbers[type].test(value);
        }
    }
}

const defaultEntry: Type<Default> = object(
    'a default',
    "One default of macOS, written by `defaults write` in the user's own domain, its value the plugin's.",
    {
        domain: required(
            domain,
            "The domain, a name of the user's in reverse-DNS form, or `NSGlobalDomain`: never a path, `-currentHost`, `com.apple.loginwindow`, `com.apple.security…` or `com.apple.TCC…`.",
            effect,
        ),
        key: required(defaultKey, 'The key of the domain.', effect),
        type: required(
            kind,
            'The kind it is written as: `bool`, `int`, `float` or `string`.',
            effect,
        ),
        value: required(
            string(),
            'The value, as text: `true` or `false` for a `bool`, a number for an `int` or a `float`, one line for a `string`.',
            effect,
        ),
        restarts: optional(
            restart,
            'The process restarted once it is written, a step the plan shows and the night never runs: `Dock`, `Finder`, `SystemUIServer` or `ControlCenter`.',
            effect,
        ),
    },
    rule('denied-domain', 'domain', (given) =>
        deniedDomain(given.domain)
            ? `it writes the domain ${given.domain}, which macOS keeps for its sign-in or its security: no default of a plugin writes it`
            : '',
    ),
    rule('value-of-its-type', 'value', (given) =>
        fitsKind(given.type, given.value)
            ? ''
            : `its value does not fit the kind \`${given.type}\`: \`true\` or \`false\` for a bool, a number for an int or a float, one line with no control character for a string`,
    ),
);

export const defaults: Type<readonly Default[]> = list(defaultEntry);
