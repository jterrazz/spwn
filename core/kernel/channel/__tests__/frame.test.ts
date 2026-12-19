import {
    Challenge,
    challengeSize,
    format,
    Frame,
    Greeting,
    proved,
    readAnswer,
    readChallenge,
    readFrame,
    readGreeting,
} from '../channel.ts';
import { refusal } from './__setup__/build.ts';

function reads(read: () => unknown): boolean {
    try {
        read();
        return true;
    } catch {
        return false;
    }
}

const counted = `"challenge":"${'A'.repeat(43)}=","count":1,`;

function bytes(text: string): Uint8Array {
    return new TextEncoder().encode(text);
}

function countedAs(count: string): string {
    return `{"challenge":"${'A'.repeat(43)}=","count":${count},"call":"example.read","input":{}}`;
}

describe('frame', () => {
    test('testAFrameIsACallAndItsInputAlone', () => {
        // Given - a frame, frames that say more or less than a call and its input, and answers
        const f = new Frame({
            call: 'example.read',
            challenge: new Uint8Array(challengeSize),
            count: 1,
            input: '{"machine":"dev"}',
        });
        const read = readFrame(f.written());
        const refused = [
            `{${counted}"call":"example.read","input":{},"far":false}`,
            `{${counted}"call":"example.read","input":{},"from":"SHA256:x"}`,
            `{${counted}"call":"example.read","input":{},"device":"mini"}`,
            `{${counted}"input":{}}`,
            `{${counted}"call":"example.read","input":{}}{"call":"devices.forget"}`,
            '{"call":"example.read","input":{}}',
            `{"challenge":"${'A'.repeat(43)}=","count":0,"call":"example.read","input":{}}`,
            '{"challenge":"AAAA","count":1,"call":"example.read","input":{}}',
        ];
        const answers = {
            '{"document":{"a":1}}': true,
            '{"document":{},"failure":{"code":"x.y","says":"no"}}': false,
            '{"document":{},"local":true}': false,
            '{"failure":{"code":"x.y","says":"no"}}': true,
            '{}': false,
        };

        // Then - the frame reads back, each other frame is refused whole, and an answer holds one of two
        expect([read.call, read.input, read.count]).toStrictEqual([f.call, f.input, 1]);
        expect(refused.filter((written) => reads(() => readFrame(written)))).toStrictEqual([]);
        expect(
            Object.fromEntries(
                Object.keys(answers).map((written) => [written, reads(() => readAnswer(written))]),
            ),
        ).toStrictEqual(answers);
    });

    test('testAChallengeAndAGreetingAreReadStrictly', () => {
        // Given - a challenge, a greeting, and what is not one
        const drawn = new Uint8Array(challengeSize);
        drawn[0] = 7;
        const g = new Greeting({
            hello: '{"spwn":3}',
            key: 'ecdsa-sha2-nistp256 AAAA',
            proof: new Uint8Array([1]),
        });
        const read = readGreeting(g.written());
        const notChallenges = [
            '{"challenge":"AAAA"}',
            '{}',
            `{"challenge":"${'A'.repeat(43)}=","for":"mini"}`,
        ];
        const notGreetings = [
            '{"hello":{"spwn":3},"key":"k","proof":""}',
            '{"hello":{"spwn":3},"key":"","proof":"AQ=="}',
            '{"key":"k","proof":"AQ=="}',
            '{"hello":{"spwn":3},"key":"k","proof":"AQ==","device":"mini"}',
            '{"spwn":3}',
        ];

        // Then - each reads back, and each other is refused
        expect(
            readChallenge(new Challenge({ challenge: drawn }).written()).challenge,
        ).toStrictEqual(drawn);
        expect(
            notChallenges.filter((written) => reads(() => readChallenge(written))),
        ).toStrictEqual([]);
        expect([read.key, read.hello]).toStrictEqual([g.key, g.hello]);
        expect(notGreetings.filter((written) => reads(() => readGreeting(written)))).toStrictEqual(
            [],
        );
    });

    test('testNoTwoMessagesAKeySignsAreOne', () => {
        // Given - the bytes a key signs for a hello, and the bytes it would sign for anything that differs
        const drawn = new Uint8Array(challengeSize);
        drawn[0] = 7;
        const other = Uint8Array.from(drawn);
        other[1] = 1;
        const a = 'ecdsa-sha2-nistp256 AAAA';
        const b = 'ecdsa-sha2-nistp256 BBBB';
        const c = 'ecdsa-sha2-nistp256 CCCC';
        const base = { challenge: drawn, dialer: a, door: b, format, hello: bytes('hello') };
        const signed = proved(base);
        const others = {
            'a key cut short': { dialer: 'ecdsa-sha2-nistp256 AAA', door: `A${b}` },
            'another challenge': { challenge: other },
            'another dialer': { dialer: c },
            'another door': { door: c },
            'another hello': { hello: bytes('hellO') },
            'the format before': { format: format - 1 },
            'the keys swapped': { dialer: b, door: a },
        };

        // When - each is signed
        const same = Object.entries(others)
            .filter(([, changes]) =>
                Buffer.from(proved({ ...base, ...changes })).equals(Buffer.from(signed)),
            )
            .map(([name]) => name);

        // Then - none is the first
        expect(same).toStrictEqual([]);
    });

    test('a count past 2^53 refuses a frame, where Go reads an int', () => {
        // Given - a frame counted past what a number holds exactly, and the same frame counted 1
        // When - each is read
        const refused = ['9007199254740993', '1'].map((count) =>
            refusal(() => readFrame(countedAs(count))),
        );

        // Then - the first is refused with the port's words, the second is read
        expect(refused).toStrictEqual([
            'its frame does not read as one of format 3: json: count holds a number, not a whole number from 0',
            '',
        ]);
    });

    test('a key written twice in any case refuses a frame', () => {
        // Given - a frame that names its call twice, the second time in capitals
        const written = `{${counted}"call":"example.read","input":{},"CALL":"devices.forget"}`;

        // Then - it is refused, where the oracle read the last one
        expect(reads(() => readFrame(written))).toBe(false);
    });
});
