import path from 'node:path';

import { compact, keys, quote } from '../../call/json.ts';
import { askedLine, askedOf } from '../asked.ts';
import { heardOf, toldLine } from '../wire.ts';
import { judged, served } from './__setup__/connection.ts';
import { erase } from './__setup__/specimens.ts';

// value: lines that write one of their own fields twice in any case, where the oracle read the last written.
const twice = [
    [
        '{"call":"specimen.erase","input":{"name":"letter"},"typed":"parcel","TYPED":"letter"}',
        '"code":"call.bad-input"',
    ],
    [
        '{"call":"specimen.erase","target":"parcel","Target":"letter","typed":"letter"}',
        '"code":"call.bad-input"',
    ],
    [
        '{"call":"specimen.erase","input":{"name":"parcel"},"Input":{"name":"letter"},"typed":"letter"}',
        '"code":"call.bad-input"',
    ],
] as const;

const recording = path.join(import.meta.dir, '../../../../app/desktop/specs/pages/engine.json');

function textEnd(text: string, from: number): number {
    let at = from + 1;
    while (at < text.length && text.charAt(at) !== '"') {
        at += text.charAt(at) === '\\' ? 2 : 1;
    }
    return at;
}

// value: each element of the array a file holds, as it is written there.
function elements(text: string): readonly string[] {
    const found: string[] = [];
    let depth = 0;
    let start = 0;
    for (let at = 0; at < text.length; at += 1) {
        const letter = text.charAt(at);
        if (letter === '"') {
            at = textEnd(text, at);
        } else if (letter === '{' || letter === '[') {
            depth += 1;
            start = depth === 2 ? at : start;
        } else if (letter === '}' || letter === ']') {
            found.push(depth === 2 ? text.slice(start, at + 1) : '');
            depth -= 1;
        }
    }
    return found.filter((one) => one !== '');
}

// value: one recorded call as the two lines the wire carried, written as Go wrote them: the line asked, every field of
// the recording but what it was told, in its order, and the line told.
function carried(element: string): readonly [asked: string, told: string] {
    const fields = keys(element) ?? [];
    const asked = fields
        .filter((one) => one.key !== 'told')
        .map((one) => `${quote(one.key)}:${compact(one.raw)}`);
    return [`{${asked.join(',')}}`, compact(fields.find((one) => one.key === 'told')?.raw ?? '')];
}

describe('asked', () => {
    test('every line the desktop replays is read and written again byte for byte', async () => {
        // Given - every call of the recording the desktop replays the engine from, as the wire carried it
        const recorded = elements(await Bun.file(recording).text()).map((element) =>
            carried(element),
        );

        // Then - each line asked and each line told is written again, once read, as the oracle wrote it
        const written = recorded.map(
            ([asked, told]) => [askedLine(askedOf(asked)), toldLine(heardOf(told))] as const,
        );
        expect(recorded).toHaveLength(31);
        expect(written).toStrictEqual(recorded);
    });

    test('a lone surrogate is read as it was written, where Go reads U+FFFD', async () => {
        // Given - a name written as a lone surrogate, and U+FFFD typed to confirm it
        const lone = `\\ud800`;
        const replacement = `\\ufffd`;
        const line = `{"call":"specimen.erase","input":{"name":"${lone}"},"typed":"${replacement}"}`;
        const told = await judged([erase], [[line, '"code":"confirmation.mismatch"']]);

        // Then - the two differ, where the oracle read both as U+FFFD and erased
        expect(told).toStrictEqual([[line, '"code":"confirmation.mismatch"']]);
    });

    test('a line is one document on one line, where Go reads one JSON value', async () => {
        // Given - two documents on one line, and one document spread over two lines
        const lines = [
            '{"call":"engine.status"}{"call":"specimen.erase"}',
            '{"call":\n"specimen.erase"}',
        ];
        const refusals = await Promise.all(
            lines.map(async (line) => {
                try {
                    await served([erase], line);
                    return '';
                } catch (error) {
                    return error instanceof Error ? error.name : 'thrown';
                }
            }),
        );

        // Then - neither is read, where the oracle answered the first document and the spread one
        expect(refusals).toStrictEqual(['TypeError', 'TypeError']);
    });

    test('a document that crossed keeps the order it was written in, and a failure only the four types', () => {
        // Given - an answer keyed by numbers, as Go writes a map, and a failure of a type no failure has
        const keyed = heardOf('{"answer":{"10":"a","2":"b"}}');
        let odd: unknown;
        try {
            heardOf('{"failure":{"code":"x.y","type":"odd","when":"w","repair":"r"}}');
        } catch (error) {
            odd = error;
        }

        // Then - JavaScript puts the keys that are numbers first, and the odd type is refused (engine-lost)
        expect(toldLine(keyed)).toBe('{"answer":{"2":"b","10":"a"}}');
        expect(odd instanceof TypeError).toBe(true);
    });

    test('a line that writes one of its fields twice in any case is refused before it is read', async () => {
        // Given - the name typed, the target and the input, each written twice in two cases
        const told = await judged([erase], twice);

        // Then - each is bad input, where the oracle read the last one written
        expect(told).toStrictEqual(twice);
    });
});
