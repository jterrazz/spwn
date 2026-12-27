import { gunzipSync } from 'node:zlib';

import { tarGz, zip } from '../../../specs/files/__setup__/archives.ts';
import { entries, pulled } from '../archive.ts';

describe('archive', () => {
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

        const take = (count: number) => ({ bytes: [...read(count)], calls });

        // Then - requests use the remainder before asking for another piece
        expect(take(0)).toStrictEqual({ bytes: [], calls: 0 });
        expect(take(1)).toStrictEqual({ bytes: [1], calls: 1 });
        expect(take(3)).toStrictEqual({ bytes: [2, 3, 4], calls: 3 });
        expect(take(1)).toStrictEqual({ bytes: [5], calls: 3 });
        expect([take(Number.MAX_SAFE_INTEGER), take(1)]).toStrictEqual([
            { bytes: [], calls: 4 },
            { bytes: [], calls: 4 },
        ]);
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

    test.each(['tar.gz', 'zip'])(
        '%s preserves a file across inflated pieces and stops at its bound',
        (format) => {
            // Given - a file larger than an inflated piece
            const body = `${'a'.repeat(65_536)}b`;
            const file = { body, name: 'large' };
            const archive = format === 'zip' ? zip(file) : tarGz(file);

            // Then - the whole file fits exactly and one byte less is refused
            const [found] = entries(archive, 'out', { mostEach: body.length });
            expect(new TextDecoder().decode(found?.bytes)).toBe(body);
            expect(() => entries(archive, 'out', { mostEach: body.length - 1 })).toThrow(
                'system.archive-too-large: out: large: past its bound',
            );
        },
    );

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
