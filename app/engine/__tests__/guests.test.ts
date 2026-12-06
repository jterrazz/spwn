import { version } from '@spwn/core/kernel/configuration/place';
import { createHash } from 'node:crypto';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { guests, shipped } from '../guests.ts';

const carrying = fileURLToPath(new URL('__setup__/carrying.ts', import.meta.url));

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function sumOf(text: string): string {
    return createHash('sha256').update(text).digest('hex');
}

function bytesOf(text: string): Uint8Array {
    return encoder.encode(text);
}

// value: a file the build embedded, as the program lists it: its name, its bytes, and how many times they were read.
function embedded(
    name: string,
    bytes: Uint8Array,
): {
    readonly bytes: () => Promise<Uint8Array>;
    readonly name: string;
    readonly reads: () => number;
} {
    let reads = 0;
    return {
        bytes: async () => {
            reads += 1;
            return await Promise.resolve(bytes.slice());
        },
        name,
        reads: () => reads,
    };
}

function packed(name: string, text: string): ReturnType<typeof embedded> {
    return embedded(`${name}.program.zst`, Bun.zstdCompressSync(bytesOf(text)));
}

// value: what a guest's bytes are when read: their text, or the words of the refusal.
async function readOf(guest: { readonly bytes: () => Promise<Uint8Array> }): Promise<string> {
    try {
        return decoder.decode(await guest.bytes());
    } catch (error) {
        return `refused: ${error instanceof Error ? error.message : String(error)}`;
    }
}

describe('guests', () => {
    // invariant: a guest's program is shipped only beside the sum its build recorded, its bytes held to it when read;
    // one with no sum or a name that is not `<os>-<arch>` is left out, and one whose bytes differ is refused when read
    // (plan amendment 173, a DIVERGENT row of specs/port/divergences.md: the oracle left it out at the start).
    test('testAGuestProgramIsShippedOnlyHeldToTheSumItsBuildRecorded', async () => {
        // Given - the files a build embedded: one program held to its sum, one swapped, one with no sum, one misnamed
        const files = [
            packed('linux-arm64', 'linux program'),
            embedded('linux-arm64.sha256', bytesOf(`${sumOf('linux program')}\n`)),
            packed('darwin-arm64', 'darwin program, swapped'),
            embedded('darwin-arm64.sha256', bytesOf(`${sumOf('darwin program')}\n`)),
            packed('linux-amd64', 'no sum'),
            packed('spwn', 'spwn'),
            embedded('spwn.sha256', bytesOf(sumOf('spwn'))),
        ];

        // When - the programs to ship are read from them, and each one's bytes
        const shippedOnes = await guests(files);
        const read = await Promise.all(shippedOnes.map(readOf));

        // Then - the two with a sum are shipped with it; the linux one reads whole, the swapped one is refused
        expect(shippedOnes.map(({ bytes: _bytes, ...one }) => one)).toStrictEqual([
            { arch: 'arm64', os: 'darwin', sum: sumOf('darwin program'), version },
            { arch: 'arm64', os: 'linux', sum: sumOf('linux program'), version },
        ]);
        expect(read).toStrictEqual([
            'refused: the program for darwin-arm64 does not hold to the sum its build recorded',
            'linux program',
        ]);
    });

    test('a program embedded compressed is unpacked when read, and one that does not unpack is refused', async () => {
        // Given - the files a build embedded: one program compressed, one whose compressed bytes were cut, and the sums
        const files = [
            packed('linux-arm64', 'linux program'),
            embedded('linux-arm64.sha256', bytesOf(`${sumOf('linux program')}\n`)),
            embedded(
                'darwin-arm64.program.zst',
                Bun.zstdCompressSync(bytesOf('darwin program')).subarray(0, -4),
            ),
            embedded('darwin-arm64.sha256', bytesOf(`${sumOf('darwin program')}\n`)),
            embedded('darwin-arm64.door', bytesOf('a door, never a guest')),
        ];

        // When - they are read as the programs to ship, and each is read
        const shippedOnes = await guests(files);
        const read = await Promise.all(shippedOnes.map(readOf));

        // Then - the program that unpacks reads whole, the cut one is refused, and the door is no guest
        expect(shippedOnes.map((one) => one.os)).toStrictEqual(['darwin', 'linux']);
        expect([read[0]?.startsWith('refused: '), read[1]]).toStrictEqual([true, 'linux program']);
    });

    // invariant: the engine holds no unpacked guest at rest: listing the programs reads their sums alone, and each read
    // of a program unpacks it anew from what the build embedded, so nothing unpacked outlives the write it was read for.
    test('the engine holds no unpacked guest at rest: a program is unpacked only when read, anew each time', async () => {
        // Given - one program packed beside its sum
        const program = packed('linux-arm64', 'linux program');
        const recorded = embedded('linux-arm64.sha256', bytesOf(`${sumOf('linux program')}\n`));

        // When - the programs to ship are listed, then the program is read twice
        const [guest] = await guests([program, recorded]);
        const listing = program.reads();
        const first = await guest?.bytes();
        const second = await guest?.bytes();

        // Then - the listing read no program, each read unpacked it once more, and no read handed the same bytes
        expect([listing, program.reads(), first === second]).toStrictEqual([0, 2, false]);
    });

    // invariant: a program built with packed guests embedded ships each, read from what its build embedded by their own
    // names; a proof that hands `shipped` its own list proves nothing of the program built.
    test('a program built with two packed programs embedded ships both, read from what it embeds', () => {
        // Given - two programs packed beside their sums, and a program built with them embedded by their own names
        const folder = realpathSync(mkdtempSync('/tmp/g'));
        const laid = ['linux-arm64', 'darwin-arm64'].flatMap((system) => {
            const program = `${system.split('-')[0] ?? ''} program`;
            writeFileSync(
                join(folder, `${system}.program.zst`),
                Bun.zstdCompressSync(bytesOf(program)),
            );
            writeFileSync(join(folder, `${system}.sha256`), `${sumOf(program)}\n`);
            return [join(folder, `${system}.program.zst`), join(folder, `${system}.sha256`)];
        });
        const built = Bun.spawnSync(
            [
                process.execPath,
                'build',
                '--compile',
                `--outfile=${join(folder, 'carrying')}`,
                carrying,
                '--asset-naming=[name].[ext]',
                ...laid,
            ],
            { env: { PATH: '/usr/bin:/bin' } },
        );

        // When - the program built is run
        const run = Bun.spawnSync([join(folder, 'carrying')], { env: {} });
        rmSync(folder, { force: true, recursive: true });

        // Then - it ships both programs, each with its bytes unpacked when read and the version of this build
        expect({ built: built.exitCode, exit: run.exitCode }).toStrictEqual({ built: 0, exit: 0 });
        expect(JSON.parse(run.stdout.toString())).toStrictEqual([
            {
                arch: 'arm64',
                bytes: 'darwin program',
                os: 'darwin',
                sum: sumOf('darwin program'),
                version,
            },
            {
                arch: 'arm64',
                bytes: 'linux program',
                os: 'linux',
                sum: sumOf('linux program'),
                version,
            },
        ]);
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
