import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    Answer,
    canonical,
    compare,
    format,
    Frame,
    greet,
    Greeting,
    linkMark,
    mark,
    needsOff,
    page,
    proved,
    raised,
    readHello,
    tripped,
    verify,
} from '../channel.ts';
import { buildA, described, hello, meta, named, told } from './__setup__/build.ts';

// value: what the oracle wrote of build A, its moods, its hello and its frames, printed by a Go test made once on a
// bench beside `core/kernel/channel/channel_test.go` and never committed (`t0-channel-proof.txt`, step 4).
type Oracle = {
    readonly answer: string;
    readonly canonical: Readonly<Record<string, string>>;
    readonly frame: string;
    readonly greeting: string;
    readonly hello: string;
    readonly helloA: string;
    readonly moods: string;
    readonly page: string;
    readonly proved: string;
};

const texts = ['answer', 'frame', 'greeting', 'hello', 'helloA', 'moods', 'page', 'proved'];

function isTexts(value: unknown): value is Readonly<Record<string, string>> {
    return (
        typeof value === 'object' &&
        value !== null &&
        Object.values(value).every((one) => typeof one === 'string')
    );
}

function isOracle(value: unknown): value is Oracle {
    return (
        typeof value === 'object' &&
        value !== null &&
        texts.every((key) => typeof Reflect.get(value, key) === 'string') &&
        isTexts(Reflect.get(value, 'canonical'))
    );
}

function oracleOf(): Oracle {
    const read: unknown = JSON.parse(
        readFileSync(join(import.meta.dir, '__fixtures__/oracle.json'), 'utf8'),
    );
    if (!isOracle(read)) {
        throw new TypeError('the oracle fixture holds not the words the proofs read');
    }
    return read;
}

const oracle = oracleOf();

const linkPin = 'f3f4df35262a05b879631284bf021085acbb735c9c39071ef28a97da97fd5de2';

function refusal(read: () => unknown): string {
    try {
        read();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

function raising(committed: string): string {
    return refusal(() => {
        raised(committed);
    });
}

describe('hello', () => {
    test('testTheLyingHashIsCaught', () => {
        // Given - example's description, its mark, and three descriptions that are not the one announced
        const d = named(described(buildA()), 'example');
        const written = canonical(d);
        const other = named(described(buildA()), 'notes');
        const lies = {
            'another channel': canonical(other),
            'another field': written.replace('"answer"', '"answers"'),
            spaces: written.replace(',', ', '),
        };
        const verdict = compare(hello('0.42.0', buildA()), hello('0.42.0', buildA()));
        const notes = verdict.trip('notes');

        // Then - the true one reads, each lie is refused, and a lie trips its channel or refuses the link
        expect(verify('example', mark(d), written).channel).toBe('example');
        expect(
            Object.entries(lies)
                .filter(([, lie]) => refusal(() => verify('example', mark(d), lie)) === '')
                .map(([does]) => does),
        ).toStrictEqual([]);
        expect(refusal(() => verify('notes', mark(d), written))).not.toBe('');
        expect([
            notes.of('notes').state,
            notes.of('shelves').state,
            notes.on('example'),
            notes.open(),
        ]).toStrictEqual([tripped, needsOff, true, true]);
        expect(verdict.trip('vault').open()).toBe(false);
    });

    test('testTheHelloIsReadFormatFirst', () => {
        // Given - build A's hello, and four that are not one this build reads
        const h = hello('0.42.0', buildA());
        const refused = {
            '{"link":"sha256:x"}': 'it is no hello of spwn: its first word is not `spwn`',
            '{"spwn":1,"link":"sha256:x","whatever":[1]}':
                'its hello is format 1, and this build reads format 3',
            '{"spwn":2,"link":"sha256:x","channels":{}}':
                'its hello is format 2, and this build reads format 3',
            '{"spwn":3,"link":"sha256:x","extra":true}':
                'its hello is format 3 and does not read as one: json: unknown field "extra"',
        };

        // Then - the hello reads back as it was, and each other is refused by its format first
        expect(readHello(h.written())).toStrictEqual(h);
        expect(
            Object.fromEntries(
                Object.keys(refused).map((written) => [written, refusal(() => readHello(written))]),
            ),
        ).toStrictEqual(refused);
    });

    test('testTheHelloIsTheBytesItsGoldenHolds', () => {
        // Given - the hello of build A's first channel
        const first = described(buildA().slice(0, 1));
        const h = greet({ commit: '52bcdb61d', version: '0.42.0' }, first);

        // Then - its bytes are the golden's, and the link's mark is the one pinned
        expect(h.written()).toBe(
            `{"spwn":3,"link":"${linkMark()}","build":{"version":"0.42.0","commit":"52bcdb61d"},"channels":{"example":"${mark(named(first, 'example'))}"},"guards":[],"needs":{}}`,
        );
        expect(linkMark()).toBe(`sha256:${linkPin}`);
    });

    test('testThePageHoldsEveryMarkAndTheFormatRisesWithTheHello', () => {
        // Given - the page of build A, and pages of a hello changed in place, of an older and of a newer format
        const descriptions = described(buildA());
        const written = page('demo', descriptions);
        const moved = written.replace(linkMark(), 'sha256:0000');
        const older = moved.replace('format 3,', 'format 2,');
        const newer = written.replace('format 3,', 'format 4,');

        // Then - it says each channel with its mark, and a hello changed in place or a format lowered is refused
        expect(
            [
                `The hello is format 3, and its link mark is \`${linkMark()}\`.`,
                `- \`example\`: a channel of 1 call, marked \`${mark(named(descriptions, 'example'))}\`\n`,
                `- \`shelves\`: a channel of 1 call, needs \`example\`, \`notes\`, marked \`${mark(named(descriptions, 'shelves'))}\`\n`,
                `- \`vault\`: a guard of 1 call, marked \`${mark(named(descriptions, 'vault'))}\`\n`,
            ].filter((line) => !written.includes(line)),
        ).toStrictEqual([]);
        expect(raising(written)).toBe('');
        expect(raising(moved)).toContain('raise `channel.Format`');
        expect(raising(older)).toBe('');
        expect(raising(newer)).not.toBe('');
    });

    test('what is written of the descriptions is the oracle, byte for byte', () => {
        // Given - build A, its moods and its hello
        const descriptions = described(buildA());
        const moods = described([...buildA(), meta('moods.read', 'Read the mood.', told)]);
        const canonicals = Object.fromEntries(descriptions.map((d) => [d.channel, canonical(d)]));
        const first = greet({ commit: '52bcdb61d', version: '0.42.0' }, descriptions.slice(0, 1));

        // Then - every byte is the one the oracle wrote
        expect([
            canonicals,
            canonical(named(moods, 'moods')),
            first.written(),
            hello('0.42.0', buildA()).written(),
            page('demo', descriptions),
        ]).toStrictEqual([
            oracle.canonical,
            oracle.moods,
            oracle.hello,
            oracle.helloA,
            oracle.page,
        ]);
    });

    test('what is written of a link is the oracle, byte for byte', () => {
        // Given - a frame, an answer, a greeting and the bytes a key signs
        const challenge = new Uint8Array(32);
        const frame = new Frame({
            call: 'example.read',
            challenge,
            count: 1,
            input: '{"machine":"dev"}',
        });
        const answer = new Answer({ document: '', failure: { code: 'x.y', says: 'a<b' } });
        const greeting = new Greeting({
            hello: '{"spwn":3}',
            key: 'k',
            proof: new Uint8Array([1]),
        });
        const signed = proved({
            challenge,
            dialer: 'ecdsa-sha2-nistp256 AAAA',
            door: 'ecdsa-sha2-nistp256 BBBB',
            format,
            hello: new TextEncoder().encode('hello'),
        });

        // Then - every byte is the one the oracle wrote
        expect([
            frame.written(),
            answer.written(),
            greeting.written(),
            Buffer.from(signed).toString('hex'),
        ]).toStrictEqual([oracle.frame, oracle.answer, oracle.greeting, oracle.proved]);
    });
});
