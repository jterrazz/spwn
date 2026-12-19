import { compare, uint16 } from './condition.ts';
import type { Condition } from './condition.ts';

export { without } from './records.ts';
export { account, machineUser } from './owner.ts';
export type { State } from './state.ts';
export {
    active,
    clean,
    compare,
    Condition,
    disabled,
    type Disk,
    enabled,
    type Fields,
    type Hardware,
    inactive,
    octal,
    reads,
    targetString,
    uint16,
} from './condition.ts';

// value: a process a case starts before its first run, by its word and its variables: the state it leaves while it
// lives, or false for a state it cannot start from.

export type Process = (
    state: Condition,
    env: Readonly<Record<string, string>>,
) => readonly [Condition, boolean];

// value: what a program answers to one run, byte for byte. Refused answers a run of its shape that no case has said:
// the run is then an error, never a guess.

export interface Answer {
    readonly exit: number;
    readonly stderr: string;
    readonly stdout: string;
    readonly refused: boolean;
}

export function said(answer: Partial<Answer>): Answer {
    return { exit: 0, stderr: '', stdout: '', refused: false, ...answer };
}

export const refused: Answer = said({ refused: true });

// value: the escapes Go's `strconv.Quote` writes for a control character, every other one written `\xNN`.

const escapes: Readonly<Record<string, string>> = {
    '\u0007': String.raw`\a`,
    '\b': String.raw`\b`,
    '\f': String.raw`\f`,
    '\n': String.raw`\n`,
    '\r': String.raw`\r`,
    '\t': String.raw`\t`,
    '\u000B': String.raw`\v`,
    '"': String.raw`\"`,
    '\\': String.raw`\\`,
};

// value: a string as Go's `%q` writes it: between double quotes, a quote and a backslash escaped, a control character
// by its escape or as `\xNN`, every printable character as it is.

export function quote(text: string): string {
    let written = '';
    for (const character of text) {
        const code = character.codePointAt(0) ?? 0;
        if (Object.hasOwn(escapes, character)) {
            written += escapes[character] ?? character;
        } else {
            written +=
                code < 0x20 || code === 0x7f
                    ? `\\x${code.toString(16).padStart(2, '0')}`
                    : character;
        }
    }
    return `"${written}"`;
}

export type Caller = 0 | 1;
export const asUser: Caller = 0;
export const asRoot: Caller = 1;

export type Respond = (
    state: Condition,
    words: Readonly<Record<string, string>>,
    stdin: string,
) => readonly [Answer, Condition];

// value: one shape of a run a double answers, a word in angle brackets standing for any word that is no option; who it
// runs as, the user when it says none; and whether its output is JSON whose members the program orders anew each run.

export interface Scenario {
    readonly as?: Caller;
    readonly keyed?: boolean;
    readonly respond: Respond;
    readonly shape: string;
}

function closing(lines: readonly string[], open: number): number | undefined {
    for (let end = open + 1; end < lines.length; end += 1) {
        const line = lines[end] ?? '';
        if (line.trim().startsWith('}')) {
            return end;
        }
        if (line.endsWith('{') || line.endsWith('[')) {
            return undefined;
        }
    }
    return undefined;
}

// invariant: a JSON stream written one member a line reads the same whatever order its objects' members came in once
// the lines of each object are in the order of their text, each but the last closed by its comma; a line that opens
// an object or a list inside a member is left where it is.

export function keyed(stream: string): string {
    const lines = stream.split('\n');
    for (let open = 0; open < lines.length; open += 1) {
        const end = (lines[open] ?? '').endsWith('{') ? closing(lines, open) : undefined;
        if (end !== undefined) {
            const members = lines
                .slice(open + 1, end)
                .map((member) => (member.endsWith(',') ? member.slice(0, -1) : member))
                .toSorted(compare);
            lines.splice(
                open + 1,
                members.length,
                ...members.map((m, at) => (at < members.length - 1 ? `${m},` : m)),
            );
            open = end;
        }
    }
    return lines.join('\n');
}

// value: one program as a function of the state: the runs it answers, what it reads of a state (what an undo is held
// to), the variables a case of it sets beside the home, and the processes a case of it may start.

export interface Double {
    readonly scenarios: readonly Scenario[];
    readonly env?: readonly string[];
    readonly observe?: (state: Condition) => string[];
    readonly program: string;
    readonly serves?: Readonly<Record<string, Process>>;
}

export function name(scenario: Scenario, program: string): string {
    const named = `${program} ${scenario.shape}`.trim();
    return scenario.as === asRoot ? `sudo -n ${named}` : named;
}

function matchesPart(part: string, given: string, words: Record<string, string>): boolean {
    const choice = /^<(?<name>\w+):(?<choices>[^<>|]+(?:\|[^<>|]+)+)>$/u.exec(part)?.groups;
    if (choice?.name !== undefined && choice.choices !== undefined) {
        if (!choice.choices.split('|').includes(given)) {
            return false;
        }
        words[choice.name] = given;
        return true;
    }
    const word = part.startsWith('<') && part.endsWith('>');
    if ((word && given.startsWith('-')) || (!word && part !== given)) {
        return false;
    }
    if (word) {
        words[part.slice(1, -1)] = given;
    }
    return true;
}

// invariant: each argument matches its literal, a non-option placeholder, or one exact choice in <name:a|b>.

export function match(
    scenario: Scenario,
    args: readonly string[],
): Record<string, string> | undefined {
    const shape = scenario.shape.split(' ').filter((part) => part !== '');
    if (shape.length !== args.length) {
        return undefined;
    }
    const words: Record<string, string> = {};
    for (const [at, part] of shape.entries()) {
        const given = args[at] ?? '';
        if (!matchesPart(part, given, words)) {
            return undefined;
        }
    }
    return words;
}

// value: an IP address written as Go's `netip.Addr.String` writes it, none for a word that is no address or has a zone.

function canonical(word: string): string | undefined {
    if (
        /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/u.test(
            word,
        )
    ) {
        return word;
    }
    if (!word.includes(':') || word.includes('%')) {
        return undefined;
    }
    try {
        return mapped(new URL(`http://[${word}]/`).hostname.slice(1, -1));
    } catch {
        return undefined;
    }
}

// value: an IPv4-mapped IPv6 address written as Go's netip writes it, `::ffff:1.2.3.4`, where URL writes its last
// two groups in hex.

function mapped(address: string): string {
    const groups = /^::ffff:(?<high>[\da-f]{1,4}):(?<low>[\da-f]{1,4})$/u.exec(address)?.groups;
    if (groups === undefined) {
        return address;
    }
    const [high, low] = [
        Number.parseInt(groups.high ?? '0', 16),
        Number.parseInt(groups.low ?? '0', 16),
    ];
    return `::ffff:${Math.floor(high / 256)}.${high % 256}.${Math.floor(low / 256)}.${low % 256}`;
}

function status(env: Readonly<Record<string, string>>): number | undefined {
    const given = env.STATUS;
    if (given === undefined) {
        return 0;
    }
    const http = Number(given);
    return /^[+-]?\d+$/u.test(given) && http >= 100 && http <= 599 ? http : undefined;
}

// invariant: a listener a case starts listens at the address and port it is given, and answers HTTP with the `STATUS`
// it is given, if any, from 100 to 599; nothing else is given, and nothing listens there yet.

export function listen(
    state: Condition,
    env: Readonly<Record<string, string>>,
): readonly [Condition, boolean] {
    const port = uint16(env.PORT ?? '') ?? 0;
    const address = env.ADDRESS ?? '';
    const http = status(env);
    const given = 'STATUS' in env ? 3 : 2;
    const taken = state.listening.some((l) => l.address === address && l.port === port);
    if (
        http === undefined ||
        Object.keys(env).length !== given ||
        port === 0 ||
        canonical(address) !== address ||
        taken
    ) {
        return [state, false];
    }
    const next = state.clone();
    next.listening.push({ address, http, port });
    return [next, true];
}
