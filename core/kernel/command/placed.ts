import type { Meta } from '../call/call.ts';
import type { Input } from '../call/inputs.ts';
import { flagOf } from './words.ts';

export type Place = (word: string, call: string) => string;

// value: what the words of one command are read by: the inputs it declares `path`, its arguments in their order, each
// flag that takes a value by its name and by its letter, the words that name the command, the flags that hold no
// value, and what places a value.
type Reading = {
    readonly argued: readonly Input[];
    readonly flags: ReadonlyMap<string, string>;
    readonly named: number;
    readonly paths: ReadonlySet<string>;
    readonly place: (word: string) => string;
    readonly switches: ReadonlySet<string>;
};

// value: where the reading of the words stands: the words sent, how many plain words were read, and whether `--` ended
// the flags.
type Reached = { ended: boolean; readonly sent: string[]; words: number };

function readingOf(
    meta: Meta,
    named: number,
    switches: ReadonlySet<string>,
    place: (word: string) => string,
): Reading {
    const paths = new Set(
        Object.entries(meta.declared)
            .filter(([, one]) => one.path === true)
            .map(([name]) => name),
    );
    const flags = new Map(
        meta.inputs.flatMap((one) =>
            one.argument || one.switch
                ? []
                : [
                      [one.name, one.name] as const,
                      ...(one.short === '' ? [] : [[`-${one.short}`, one.name] as const]),
                  ],
        ),
    );
    const argued = meta.inputs.filter((one) => one.argument && !one.on);
    return { argued, flags, named, paths, place, switches };
}

// value: a plain word, placed when the argument it fills is declared `path`; the last argument takes every word left
// when it takes the rest.
function argument(reading: Reading, reached: Reached, at: number): void {
    const index = reached.words - reading.named;
    reached.words += 1;
    if (index < 0) {
        return;
    }
    const one = reading.argued[index] ?? reading.argued.at(-1);
    const takes = one !== undefined && (reading.argued[index] !== undefined || one.rest);
    if (takes && reading.paths.has(one.name)) {
        reached.sent[at] = reading.place(reached.sent[at] ?? '');
    }
}

// value: a flag that takes a value, placed when it is declared `path`, written `--<name>=<value>` or with its value
// as the next word; the index of the last word it read.
function flagged(reading: Reading, reached: Reached, at: number, flag: string): number {
    const { sent } = reached;
    const equal = flag.indexOf('=');
    const name = reading.flags.get(equal === -1 ? flag : flag.slice(0, equal));
    const pathed = name !== undefined && reading.paths.has(name);
    if (equal !== -1) {
        const word = sent[at] ?? '';
        if (pathed) {
            sent[at] =
                `${word.slice(0, word.length - flag.length + equal + 1)}${reading.place(flag.slice(equal + 1))}`;
        }
        return at;
    }
    if (at + 1 >= sent.length) {
        return at;
    }
    if (pathed) {
        sent[at + 1] = reading.place(sent[at + 1] ?? '');
    }
    return at + 1;
}

// invariant: each value the words give an input its call declares `path` is handed to `place`, at the place it was
// typed, `--<name>=<value>` included; every other word is sent as it was typed (E2E-FIX-A #1). The words are read by
// the grammar an answer reads them by: the words that name the command first, then each argument in its order, the
// last that takes the rest taking every word left, and a flag by its name or its letter.
export function placedWords(
    args: readonly string[],
    meta: Meta,
    how: {
        readonly named: number;
        readonly place: Place;
        readonly switches: ReadonlySet<string>;
    },
): readonly string[] {
    const reading = readingOf(meta, how.named, how.switches, (word) => how.place(word, meta.name));
    if (reading.paths.size === 0) {
        return args;
    }
    const reached: Reached = { ended: false, sent: [...args], words: 0 };
    for (let at = 0; at < reached.sent.length; at += 1) {
        const word = reached.sent[at] ?? '';
        const flag = reached.ended ? undefined : flagOf(word);
        if (!reached.ended && word === '--') {
            reached.ended = true;
        } else if (flag === undefined) {
            argument(reading, reached, at);
        } else if (!reading.switches.has(flag.split('=')[0] ?? '')) {
            at = flagged(reading, reached, at, flag);
        }
    }
    return reached.sent;
}
