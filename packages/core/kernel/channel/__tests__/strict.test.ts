import { readChallenge, readHello } from '../channel.ts';
import { refusal } from './__setup__/build.ts';

const helloHead = '"spwn":3,"link":"sha256:x","build":{"version":"0.42.0","commit":"c0ffee0"}';
const past = '9007199254740993';

describe('strict', () => {
    test('the strict reader is narrower than encoding/json', () => {
        // Given - documents Go reads, which the port refuses, each in the words of the port
        const cases: Readonly<Record<string, () => unknown>> = {
            'a challenge written as a list of numbers': () =>
                readChallenge('{"challenge":[1,2,3]}'),
            'a challenge whose base64 holds a line break': () =>
                readChallenge(`{"challenge":"${'A'.repeat(20)}\\n${'A'.repeat(23)}="}`),
            'a format written null': () => readHello('{"spwn":null}'),
            'a format written past 2^53': () => readHello(`{"spwn":${past}}`),
            'a format written twice': () => readHello(`{"spwn":3,"SPWN":3,${helloHead}}`),
        };

        // When - each is read
        const refused = Object.fromEntries(
            Object.entries(cases).map(([does, read]) => [does, refusal(read)]),
        );

        // Then - each is refused, in the port's own words
        expect(refused).toStrictEqual({
            'a challenge whose base64 holds a line break':
                'its challenge does not read as one of format 3: json: challenge holds a text that is no bytes in base64',
            'a challenge written as a list of numbers':
                'its challenge does not read as one of format 3: json: challenge holds a list, not a text',
            'a format written null': 'its hello is format 0, and this build reads format 3',
            'a format written past 2^53': 'it is no hello of spwn: its first word is not `spwn`',
            'a format written twice': 'it is no hello of spwn: its first word is not `spwn`',
        });
    });

    test('a hello that holds no channels, guards or needs is written back with empty ones', () => {
        // Given - hellos that leave them out or write them null, where Go writes them back null
        const absent = readHello(`{${helloHead}}`);
        const nulled = readHello(`{${helloHead},"channels":null,"guards":null,"needs":null}`);

        // Then - both are written with an empty document and an empty list
        expect([absent.written(), nulled.written()]).toStrictEqual([
            `{${helloHead},"channels":{},"guards":[],"needs":{}}`,
            `{${helloHead},"channels":{},"guards":[],"needs":{}}`,
        ]);
    });
});
