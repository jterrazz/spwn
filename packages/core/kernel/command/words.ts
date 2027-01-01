import type { Input, Meta } from '../call/call.ts';
import { marshal, marshalMap } from '../call/json.ts';
import type { FailureError } from '../failure/failure.ts';
import { badUsage } from './modes.ts';
import { on, strayOption, usage, written } from './usage.ts';

// value: the flags given, by name, each with every value typed for it in its order.
export type Flags = Map<string, string[]>;

// value: what one input of a command holds: a text, or each word a list holds.
type Held = readonly string[] | string;

// value: a flag by its name, or by its letter as `-<letter>`; none for a word.
export function flagOf(word: string): string | undefined {
    if (word.startsWith('--')) {
        return word.slice(2);
    }
    return /^-[a-z]$/u.test(word) ? word : undefined;
}

// value: the flag's name and any value it already holds. Only a flag with no value here takes the next word.
function parts(flag: string, switches: ReadonlySet<string>): readonly [string, string | undefined] {
    const equal = flag.indexOf('=');
    return equal === -1
        ? [flag, switches.has(flag) ? '' : undefined]
        : [flag.slice(0, equal), flag.slice(equal + 1)];
}

// invariant: a word that opens with `--` is a flag; a switch takes no value, every other flag takes the next word or
// what follows `=`, and is incomplete without one. A dash and one small letter is a flag by its letter, kept as
// `-<letter>`, and takes the next word unless it is the letter of a switch. `--json` is the face's, which takes it
// out first. A flag given again adds its value after the ones before. A lone `--` ends the flags: every word after it
// is a word, one that opens with a dash included. Only a bare --yes can give consent. A value, even an empty
// one, refuses the whole command, including a bare --yes before or after it. The option that ends the words with no value
// is told apart (`bare`), so the refusal names it once the command is known.
export function parse(
    args: readonly string[],
    switches: ReadonlySet<string>,
): readonly [words: string[], flags: Flags, refusal: string | undefined, bare?: string] {
    const words: string[] = [];
    const flags: Flags = new Map();
    let refusal: string | undefined;
    for (let at = 0; at < args.length; at += 1) {
        const word = args[at] ?? '';
        if (word === '--') {
            return [[...words, ...args.slice(at + 1)], flags, refusal];
        }
        const flag = flagOf(word);
        if (flag === undefined) {
            words.push(word);
            continue;
        }
        if (flag.startsWith('yes=')) {
            refusal = '--yes takes no value';
            continue;
        }
        const [name, inline] = parts(flag, switches);
        let value = inline;
        if (value === undefined) {
            if (at + 1 === args.length) {
                return refusal === undefined
                    ? [words, flags, args.join(' '), word]
                    : [words, flags, refusal];
            }
            at += 1;
            value = args[at] ?? '';
        }
        flags.set(name, [...(flags.get(name) ?? []), value]);
    }
    return [words, flags, refusal];
}

// value: the value a flag given once holds: the last one typed when it was given again.
function last(values: readonly string[]): string {
    return values.at(-1) ?? '';
}

// value: the flags of the machinery, taken out of what a command reads: its help, its yes, its plan, and the text typed
// after `--confirm` when it was typed.
export type Machinery = {
    readonly help: boolean;
    readonly named: boolean;
    readonly plan: boolean;
    readonly typed: string;
    readonly yes: boolean;
};

export function machinery(flags: Flags): Machinery {
    const confirmed = flags.get('confirm');
    const said = {
        help: flags.has('help'),
        named: confirmed !== undefined,
        plan: flags.has('plan'),
        typed: last(confirmed ?? []),
        yes: flags.has('yes'),
    };
    for (const name of ['help', 'yes', 'plan', 'confirm']) {
        flags.delete(name);
    }
    return said;
}

function machine(flags: Flags): Held | undefined {
    const values = flags.get(on);
    if (values === undefined) {
        return undefined;
    }
    flags.delete(on);
    return last(values);
}

function argued(one: Input, left: string[], refused: () => FailureError): Held | undefined {
    if (left.length === 0) {
        if (one.optional) {
            return undefined;
        }
        throw refused();
    }
    if (one.rest) {
        const taken = left.splice(0);
        return one.many ? taken : taken.join(' ');
    }
    return left.shift();
}

function flagged(
    one: Input,
    flags: Flags,
    refused: (why?: string) => FailureError,
): Held | undefined {
    const letter = one.short === '' ? undefined : flags.get(`-${one.short}`);
    let values = flags.get(one.name);
    if (letter !== undefined) {
        if (values !== undefined) {
            throw refused();
        }
        values = letter;
        flags.delete(`-${one.short}`);
    }
    if (values === undefined) {
        return undefined;
    }
    flags.delete(one.name);
    if (one.switch) {
        if (values.some((value) => value !== '')) {
            throw refused(`${written(one)} takes no value`);
        }
        return 'true';
    }
    return one.many ? values : last(values);
}

// invariant: the words left after the command are its arguments in their order; one that may be left out is left out
// only once every word is taken. A flag that holds many values holds each one typed, in its order; any other flag
// given again holds the last. An option the command dropped is refused before any input that lacks. `--on` is read by a call that acts on a machine alone: any other command refuses it, as
// it refuses every flag it does not read, and one that acts on a machine without it is answered for This Mac. The
// input is written as Go writes the map it is built in, its keys sorted.
export function input(
    said: { readonly program: string; readonly typed: string },
    meta: Meta,
    words: readonly string[],
    flags: Flags,
): readonly [raw: string, document: ReadonlyMap<string, Held>] {
    const document = new Map<string, Held>();
    const left = [...words];
    const form = usage(said.program, meta, said.typed);
    const refused = (why?: string): FailureError =>
        badUsage.of(why === undefined ? form : `${why}. Usage: ${form}`);
    for (const [gone, instead] of Object.entries(meta.former ?? {})) {
        if (flags.has(gone)) {
            throw badUsage.of(instead);
        }
    }
    for (const one of meta.inputs) {
        let held: Held | undefined;
        if (one.on) {
            held = machine(flags);
        } else if (one.argument) {
            held = argued(one, left, () => refused(`missing ${written(one)}`));
        } else {
            held = flagged(one, flags, refused);
        }
        if (held !== undefined) {
            document.set(one.name, held);
        }
    }
    const [unread] = flags.keys();
    if (unread !== undefined) {
        throw badUsage.of(strayOption(unread.startsWith('-') ? unread : `--${unread}`, form));
    }
    if (left.length > 0) {
        throw refused();
    }
    return [marshalMap([...document].map(([key, held]) => [key, marshal(held)])), document];
}

// value: the option of the machinery the call does not ask, none when it asks each one typed.
export function unreadOf(
    meta: Meta,
    asked: Machinery,
    { marked, naming }: { readonly marked: boolean; readonly naming: boolean },
): string | undefined {
    if (asked.plan && !meta.plans) {
        return '--plan';
    }
    if (asked.yes && naming && !marked) {
        return '--yes';
    }
    return asked.named && !naming ? '--confirm' : undefined;
}
