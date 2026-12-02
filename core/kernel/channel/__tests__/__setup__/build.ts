import { bind } from '../../../call/call.ts';
import type { Meta } from '../../../call/call.ts';
import { notFound } from '../../../failure/failure.ts';
import { Mode } from '../../../failure/mode.ts';
import { wire } from '../../../schema/schema.ts';
import type { Wired } from '../../../schema/schema.ts';
import { greet, Hello, mark, of } from '../../channel.ts';
import type { Description } from '../../channel.ts';

// value: the documents of the oracle's proofs, each its Go type declared as a value.
export const greeting = wire.document('greeting', { answer: wire.text(), greeting: wire.text() });
export const routed = wire.document('routed', {
    answer: wire.text(),
    greeting: wire.text(),
    to: wire.text(),
});
export const spoken = wire.document('spoken', { answer: wire.text(), greeting: wire.text() });
export const numbered = wire.document('numbered', { answer: wire.text(), greeting: wire.number() });
export const note = wire.document('note', { of: greeting, text: wire.text() });
export const shelf = wire.document('shelf', { notes: wire.sometimes(wire.list(note)) });
export const secret = wire.document('secret', { name: wire.text() });

export const said = wire.document('said', { words: wire.text() });
export const sung = wire.document('sung', { notes: wire.number() });
export const drawn = wire.document('drawn', { lines: wire.number() });

// value: the document that carries a closed list of words and one of variants, declared with the lists it holds.
export function toldOf(
    words: readonly string[],
    variants: Readonly<Record<string, Wired<object>>>,
): Wired<unknown> {
    return wire.document('told', {
        mood: wire.words(...words),
        shown: wire.variants('kind', variants),
    });
}

export const told = toldOf(['calm', 'glad'], { said, sung });

export const gone = new Mode({
    code: 'example.gone',
    repair: 'greet again',
    type: notFound,
    when: 'the greeting is gone',
});

export function meta(
    name: string,
    summary: string,
    answers: Wired<unknown>,
    ...errors: readonly Mode[]
): Meta {
    return bind(
        {
            answers,
            errors,
            example: name.replaceAll('.', ' '),
            inputs: {},
            mark: 'reads',
            name,
            summary,
        },
        async () => {
            await Promise.resolve();
        },
    ).meta();
}

// value: build A, the program the proofs compare every other build with: a plain channel, one that needs it, one
// that needs that one, and a guard.
export function buildA(): Meta[] {
    return [
        meta('example.read', 'Read the greeting.', greeting, gone),
        meta('notes.read', 'Read a note.', note),
        meta('shelves.read', 'Read the shelf of notes.', shelf),
        meta('vault.list', 'List the secrets by name.', secret),
    ];
}

export function described(metas: readonly Meta[]): readonly Description[] {
    return of(metas, ['vault']);
}

// value: the description of one channel, which the proof knows is there.
export function named(descriptions: readonly Description[], channel: string): Description {
    const found = descriptions.find((d) => d.channel === channel);
    if (found === undefined) {
        throw new Error(`no channel ${channel}`);
    }
    return found;
}

export function marks(metas: readonly Meta[]): ReadonlyMap<string, string> {
    return new Map(described(metas).map((d) => [d.channel, mark(d)]));
}

export function replacing(metas: readonly Meta[], replaced: Meta): Meta[] {
    return metas.map((one) => (one.name === replaced.name ? replaced : one));
}

export function hello(version: string, metas: readonly Meta[]): Hello {
    return greet({ commit: `c0ffee${version.slice(-1)}`, version }, described(metas));
}

// value: what a read refuses with, and nothing when it reads.
export function refusal(read: () => unknown): string {
    try {
        read();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: a hello with some of its words changed, the others as they were.
export function changed(
    base: Hello,
    words: {
        readonly channels?: ReadonlyMap<string, string>;
        readonly guards?: readonly string[];
        readonly link?: string;
        readonly needs?: ReadonlyMap<string, readonly string[]>;
        readonly spwn?: number;
    },
): Hello {
    return new Hello({
        build: base.build,
        channels: words.channels ?? base.channels,
        guards: words.guards ?? base.guards,
        link: words.link ?? base.link,
        needs: words.needs ?? base.needs,
        spwn: words.spwn ?? base.spwn,
    });
}

const modulus = 2_147_483_647;

// value: a generator of numbers drawn from a seed, the same on every run: the port's own (the Park and Miller
// generator, whose products stay exact in a number), where the oracle drew from Go's PCG.
export function seeded(seed: number): (below: number) => number {
    let state = seed % modulus || 1;
    return (below) => {
        state = (state * 48_271) % modulus;
        return Math.floor((state / modulus) * below);
    };
}
