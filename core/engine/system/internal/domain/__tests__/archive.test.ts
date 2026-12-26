import { gunzipSync } from 'node:zlib';

import { tarGz, zip } from '../../../specs/files/__setup__/archives.ts';
import { entries, pulled } from '../archive.ts';

describe('archive reads', () => {
    test('a short read leaves the rest of a large piece untouched', () => {
        // Given - the last byte of a piece is far past the first header
        const archive = new Uint8Array(65_536);
        let touched = false;
        const observed = new Proxy(archive, {
            get(target, key): unknown {
                if (key === String(archive.length - 1)) {
                    touched = true;
                }
                const value: unknown = Reflect.get(target, key);
                return typeof value === 'function' ? value.bind(target) : value;
            },
        });
        const read = pulled(() => observed);

        // Then - taking the header never copies the last byte
        expect(read(512)).toHaveLength(512);
        expect(touched).toBe(false);
    });

    test('a read spans pieces, stops at the requested byte and remembers the end', () => {
        // Given - two pieces separated by an empty one
        const pieces = [Uint8Array.of(1, 2), new Uint8Array(), Uint8Array.of(3, 4, 5)];
        let calls = 0;
        const read = pulled(() => {
            calls += 1;
            return pieces[calls - 1];
        });

        // Then - requests use the remainder before asking for another piece
        expect(read(0)).toHaveLength(0);
        expect(calls).toBe(0);
        expect([...read(1)]).toStrictEqual([1]);
        expect([...read(3)]).toStrictEqual([2, 3, 4]);
        expect([...read(1)]).toStrictEqual([5]);
        expect(calls).toBe(3);
        expect(read(Number.MAX_SAFE_INTEGER)).toHaveLength(0);
        expect(read(1)).toHaveLength(0);
        expect(calls).toBe(4);
    });

    test('each file owns its bytes even when the tar is a Buffer', () => {
        // Given - a plain tar whose input can change after the files were read
        const archive = gunzipSync(tarGz({ body: 'a', name: 'one' }, { body: 'bc', name: 'two' }));
        const [one, two] = entries(archive, 'out', {});
        archive.fill(0);

        // Then - neither file shares storage with the archive or its neighbour
        expect(one?.bytes).toStrictEqual(Uint8Array.of(97));
        expect(two?.bytes).toStrictEqual(Uint8Array.of(98, 99));
        expect(one?.bytes.buffer).not.toBe(two?.bytes.buffer);
    });

    test('tar.gz and zip preserve a file across inflated pieces and stop at its bound', () => {
        // Given - a file larger than an inflated piece
        const body = 'a'.repeat(65_536) + 'b';
        const file = { body, name: 'large' };

        // Then - the whole file fits exactly and one byte less is refused
        for (const archive of [tarGz(file), zip(file)]) {
            const [found] = entries(archive, 'out', { mostEach: body.length });
            expect(new TextDecoder().decode(found?.bytes)).toBe(body);
            expect(() => entries(archive, 'out', { mostEach: body.length - 1 })).toThrow(
                'system.archive-too-large: out: large: past its bound',
            );
        }
    });

    test('a truncated tar body and one past its bound are refused separately', () => {
        // Given - a complete header and only the first two bytes of a three-byte file
        const archive = gunzipSync(tarGz({ body: 'abc', name: 'one' })).subarray(0, 514);

        // Then - a limit of one stops at the second byte, a limit of three finds the short body
        expect(() => entries(archive, 'out', { most: 1 })).toThrow(
            'system.archive-too-large: out: one: past its bound',
        );
        expect(() => entries(archive, 'out', { most: 3 })).toThrow(
            'system.hostile-archive: out: archive/tar: unexpected EOF',
        );
    });
});
