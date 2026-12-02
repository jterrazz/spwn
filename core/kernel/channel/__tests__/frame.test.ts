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
        // Given - a challenge, a greeting, what is not one, and the bytes a key signs for a hello
        const drawn = new Uint8Array(challengeSize);
        drawn[0] = 7;
        const other = Uint8Array.from(drawn);
        other[1] = 1;
        const g = new Greeting({
            hello: '{"spwn":3}',
            key: 'ecdsa-sha2-nistp256 AAAA',
            proof: new Uint8Array([1]),
        });
        const read = readGreeting(g.written());
        const a = 'ecdsa-sha2-nistp256 AAAA';
        const b = 'ecdsa-sha2-nistp256 BBBB';
        const c = 'ecdsa-sha2-nistp256 CCCC';
        const signed = proved(format, a, b, drawn, bytes('hello'));
        const others = {
            'a key cut short': proved(format, 'ecdsa-sha2-nistp256 AAA', `A${b}`, drawn, bytes('hello')),
            'another challenge': proved(format, a, b, other, bytes('hello')),
            'another dialer': proved(format, c, b, drawn, bytes('hello')),
            'another door': proved(format, a, c, drawn, bytes('hello')),
            'another hello': proved(format, a, b, drawn, bytes('hellO')),
            'the format before': proved(format - 1, a, b, drawn, bytes('hello')),
            'the keys swapped': proved(format, b, a, drawn, bytes('hello')),
        };

        // Then - each reads back, each other is refused, and no two messages a key signs are one
        expect(readChallenge(new Challenge({ challenge: drawn }).written()).challenge).toStrictEqual(
            drawn,
        );
        expect(
            ['{"challenge":"AAAA"}', '{}', `{"challenge":"${'A'.repeat(43)}=","for":"mini"}`].filter(
                (written) => reads(() => readChallenge(written)),
            ),
        ).toStrictEqual([]);
        expect([read.key, read.hello]).toStrictEqual([g.key, g.hello]);
        expect(
            [
                '{"hello":{"spwn":3},"key":"k","proof":""}',
                '{"hello":{"spwn":3},"key":"","proof":"AQ=="}',
                '{"hello":{"spwn":3},"key":"k","proof":"AQ==","device":"mini"}',
                '{"spwn":3}',
            ].filter((written) => reads(() => readGreeting(written))),
        ).toStrictEqual([]);
        expect(
            Object.entries(others)
                .filter(([, another]) => Buffer.from(another).equals(Buffer.from(signed)))
                .map(([name]) => name),
        ).toStrictEqual([]);
    });

    test('a key written twice in any case refuses a frame', () => {
        // Given - a frame that names its call twice, the second time in capitals
        const written = `{${counted}"call":"example.read","input":{},"CALL":"devices.forget"}`;

        // Then - it is refused, where the oracle read the last one
        expect(reads(() => readFrame(written))).toBe(false);
    });
});
