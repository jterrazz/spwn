import { version } from '@spwn/core/kernel/configuration/place';
import { createHash } from 'node:crypto';

import { guests, shipped, unpacked } from '../guests.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function sumOf(text: string): string {
    return createHash('sha256').update(text).digest('hex');
}

function bytesOf(text: string): Uint8Array {
    return encoder.encode(text);
}

// value: a file the build embedded, as the program lists it: its name and its bytes.
function embedded(
    name: string,
    bytes: Uint8Array,
): { readonly bytes: () => Promise<Uint8Array>; readonly name: string } {
    return { bytes: async () => await Promise.resolve(bytes), name };
}

describe('guests', () => {
    // invariant: a guest's program is shipped only beside the sum its build recorded, its bytes held to it; one with no
    // sum, a sum that differs, or a name that is not `<os>-<arch>` is left out.
    test('testAGuestProgramIsShippedOnlyHeldToTheSumItsBuildRecorded', () => {
        // Given - a folder of programs, one held to its sum, one swapped, one with no sum, one misnamed
        const folder = new Map<string, Uint8Array>([
            ['.gitkeep', new Uint8Array()],
            ['linux-arm64', bytesOf('linux program')],
            ['linux-arm64.sha256', bytesOf(`${sumOf('linux program')}\n`)],
            ['darwin-arm64', bytesOf('darwin program, swapped')],
            ['darwin-arm64.sha256', bytesOf(`${sumOf('darwin program')}\n`)],
            ['linux-amd64', bytesOf('no sum')],
            ['spwn', bytesOf('spwn')],
            ['spwn.sha256', bytesOf(sumOf('spwn'))],
        ]);

        // When - the programs to ship are read from it
        const shippedOnes = guests(folder);

        // Then - linux-arm64 alone is shipped, with its bytes and the version of this build
        expect(
            shippedOnes.map((one) => ({ ...one, bytes: decoder.decode(one.bytes) })),
        ).toStrictEqual([{ arch: 'arm64', bytes: 'linux program', os: 'linux', version }]);
    });

    test('a program embedded compressed is unpacked to the bytes its sum holds, and one that does not unpack is left out', async () => {
        // Given - the files a build embedded: one program compressed, one whose compressed bytes were cut, and the sums
        const linux = Bun.zstdCompressSync(bytesOf('linux program'));
        const darwin = Bun.zstdCompressSync(bytesOf('darwin program'));
        const files = [
            embedded('linux-arm64.program.zst', linux),
            embedded('linux-arm64.sha256', bytesOf(`${sumOf('linux program')}\n`)),
            embedded('darwin-arm64.program.zst', darwin.subarray(0, -4)),
            embedded('darwin-arm64.sha256', bytesOf(`${sumOf('darwin program')}\n`)),
            embedded('darwin-arm64.door', bytesOf('a door, never a guest')),
        ];

        // When - they are unpacked and read as the programs to ship
        const shippedOnes = guests(await unpacked(files));

        // Then - the program that unpacked is shipped whole, and the cut one is not
        expect(
            shippedOnes.map((one) => ({ ...one, bytes: decoder.decode(one.bytes) })),
        ).toStrictEqual([{ arch: 'arm64', bytes: 'linux program', os: 'linux', version }]);
    });

    test('a build of the sources embeds no program, and ships none', async () => {
        // Given - this program, run from its sources, which embeds no file
        const files = Bun.embeddedFiles;

        // When - the programs it ships are read
        const shippedOnes = await shipped();

        // Then - it embeds nothing and ships no guest
        expect([files, shippedOnes]).toStrictEqual([[], []]);
    });
});
