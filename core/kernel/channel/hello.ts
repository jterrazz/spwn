import { byBytes, fold, marshal, marshalMap } from '../call/json.ts';
import { describe, shapeDocument, wire } from '../schema/schema.ts';
import { shaped } from '../schema/shape.ts';
import type { Description } from './describe.ts';
import { describing, format } from './frame.ts';
import { canonical, mark, sum } from './mark.ts';
import { fieldsOf, list, map, parsed, text, whole } from './strict.ts';
import type { Value } from './strict.ts';

// value: which build says hello, as the person who updates one reads it.
export type Build = { readonly commit: string; readonly version: string };

// value: what two builds say first when they meet: the frozen prefix, `spwn` and `link`, read by a reader that knows
// them alone; the build, for the sentence alone; and the mark of each channel, with the guards and what each needs.
export class Hello {
    readonly build: Build;
    readonly channels: ReadonlyMap<string, string>;
    readonly guards: readonly string[];
    readonly link: string;
    readonly needs: ReadonlyMap<string, readonly string[]>;
    readonly spwn: number;

    constructor(hello: {
        readonly build: Build;
        readonly channels: ReadonlyMap<string, string>;
        readonly guards: readonly string[];
        readonly link: string;
        readonly needs: ReadonlyMap<string, readonly string[]>;
        readonly spwn: number;
    }) {
        this.build = hello.build;
        this.channels = hello.channels;
        this.guards = hello.guards;
        this.link = hello.link;
        this.needs = hello.needs;
        this.spwn = hello.spwn;
    }

    // value: the hello as the bytes on the wire, its maps in the order of their keys, as Go writes a map.
    written(): string {
        const head = marshal({
            spwn: this.spwn,
            link: this.link,
            build: { version: this.build.version, commit: this.build.commit },
        });
        const channels = marshalMap(
            [...this.channels].map(([name, held]) => [name, marshal(held)] as const),
        );
        const needs = marshalMap(
            [...this.needs].map(([name, needed]) => [name, marshal(needed)] as const),
        );
        return `${head.slice(0, -1)},"channels":${channels},"guards":${marshal(this.guards)},"needs":${needs}}`;
    }
}

const failureDocument = wire.vocabulary('Failure', { code: wire.text(), says: wire.text() });

const strings = wire.list(wire.text());

// value: the documents of the link, as the wire carries them: what the mark of the link is taken from.
const challengeDocument = wire.vocabulary('Challenge', { challenge: wire.bytes() });
const greetingDocument = wire.vocabulary('Greeting', {
    hello: wire.any(),
    key: wire.text(),
    proof: wire.bytes(),
});
const helloDocument = wire.vocabulary('Hello', {
    build: wire.vocabulary('Build', { commit: wire.text(), version: wire.text() }),
    channels: wire.map(wire.text()),
    guards: strings,
    link: wire.text(),
    needs: wire.map(strings),
    spwn: wire.number(),
});
const frameDocument = wire.vocabulary('Frame', {
    call: wire.text(),
    challenge: wire.bytes(),
    count: wire.number(),
    input: wire.any(),
});
const answerDocument = wire.vocabulary('Answer', {
    document: wire.sometimes(wire.any()),
    failure: wire.sometimes(failureDocument),
});
const describeDocument = wire.vocabulary('Describe', { channel: wire.text() });
const descriptionDocument = wire.vocabulary('Description', {
    calls: wire.list(
        wire.vocabulary('Call', {
            answers: shapeDocument,
            confirms: wire.bool(),
            fails: strings,
            name: wire.text(),
            reads: shapeDocument,
            watches: wire.bool(),
        }),
    ),
    channel: wire.text(),
    guard: wire.bool(),
    needs: strings,
});

// invariant: the mark of the link is taken from the shape of the challenge, the greeting, the hello, the frame and the
// description `link.describe` answers: one of them that changes is another link, and two builds that differ there are
// refused whole.
export function linkMark(): string {
    const nothing = shaped('');
    return sum(
        canonical({
            calls: [
                {
                    answers: describe(challengeDocument),
                    confirms: false,
                    fails: [],
                    name: 'link.challenge',
                    reads: nothing,
                    watches: false,
                },
                {
                    answers: describe(helloDocument),
                    confirms: false,
                    fails: [],
                    name: 'link.hello',
                    reads: describe(greetingDocument),
                    watches: false,
                },
                {
                    answers: describe(answerDocument),
                    confirms: false,
                    fails: [],
                    name: 'link.frame',
                    reads: describe(frameDocument),
                    watches: false,
                },
                {
                    answers: describe(descriptionDocument),
                    confirms: false,
                    fails: [],
                    name: describing,
                    reads: describe(describeDocument),
                    watches: false,
                },
            ],
            channel: 'link',
            guard: true,
            needs: [],
        }),
    );
}

// value: the hello of a build: its marks, taken from its channels and from nothing else.
export function greet(build: Build, channels: readonly Description[]): Hello {
    return new Hello({
        build,
        channels: new Map(channels.map((d) => [d.channel, mark(d)])),
        guards: channels
            .filter((d) => d.guard)
            .map((d) => d.channel)
            .toSorted(byBytes),
        link: linkMark(),
        needs: new Map(
            channels
                .filter((d) => d.needs.length > 0)
                .map((d) => [d.channel, d.needs.toSorted(byBytes)]),
        ),
        spwn: format,
    });
}

function message(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: the format a hello says, read by a reader that knows that one word: none when it says no whole number.
function formatOf(written: string): number | undefined {
    try {
        const top = parsed(written);
        if (top.kind !== 'object') {
            return undefined;
        }
        const said = top.entries.filter((entry) => fold(entry.key) === 'spwn');
        const [first] = said;
        return said.length === 1 && first !== undefined
            ? whole(first.value, 'spwn', true)
            : undefined;
    } catch {
        return undefined;
    }
}

function helloOf(top: Value): Hello {
    const fields = fieldsOf(top, ['spwn', 'link', 'build', 'channels', 'guards', 'needs'], 'hello');
    const build = fieldsOf(fields.get('build') ?? parsed('null'), ['version', 'commit'], 'build');
    return new Hello({
        build: {
            commit: text(build.get('commit'), 'build.commit'),
            version: text(build.get('version'), 'build.version'),
        },
        channels: map(fields.get('channels'), 'channels', text),
        guards: list(fields.get('guards'), 'guards', text),
        link: text(fields.get('link'), 'link'),
        needs: map(fields.get('needs'), 'needs', (item, at) => list(item, at, text)),
        spwn: whole(fields.get('spwn'), 'spwn', true),
    });
}

// invariant: a hello is read in two steps: its format first, by a reader that knows that one word, and a hello of
// another format is refused naming both; then the whole of it, strictly, so a word this build does not know is
// refused, never dropped.
export function readHello(written: string): Hello {
    const said = formatOf(written);
    if (said === undefined) {
        throw new Error('it is no hello of spwn: its first word is not `spwn`');
    }
    if (said !== format) {
        throw new Error(
            `its hello is format ${String(said)}, and this build reads format ${String(format)}`,
        );
    }
    try {
        return helloOf(parsed(written));
    } catch (error) {
        throw new Error(
            `its hello is format ${String(format)} and does not read as one: ${message(error)}`,
        );
    }
}
