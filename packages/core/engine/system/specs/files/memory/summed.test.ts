import { lastingFolder } from '@spwn/test/run';
import { randomFillSync } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// value: the bytes of the file summed, then taken away: under the 64 MiB a removal reads, and near the weight of the
// engine's own `tart`.
const size = 60 * 1_048_576;

// value: the most memory summing that file, then taking it away, may add to a program, in kibibytes: a few chunks of
// one, where a buffer of its own for each chunk adds a third of the file or more and a whole read all of it.
const added = 16 * 1024;

// value: the time the summing is given, in milliseconds, as the moving of a file four times as long is.
const summing = 20_000;

function field(told: unknown, name: string): unknown {
    return typeof told === 'object' && told !== null ? Reflect.get(told, name) : undefined;
}

describe('summed', () => {
    test(
        'a file is summed, then taken away by its sum, in the memory of a few chunks',
        async () => {
            // Given - a file of 60 MiB of random bytes in a folder of the root
            const scratch = lastingFolder('system-summed');
            const root = join(scratch, 'root');
            const big = join(root, 'from', 'big');
            mkdirSync(join(root, 'from'), { mode: 0o700, recursive: true });
            const bytes = randomFillSync(new Uint8Array(size));
            writeFileSync(big, bytes);

            // When - a program of its own sums it, takes it away, and says how much more memory each took
            const ran = Bun.spawn(
                [
                    process.execPath,
                    join(import.meta.dir, './__fixtures__/summed.ts'),
                    join(scratch, 'state'),
                    scratch,
                    root,
                ],
                { cwd: root, stderr: 'pipe', stdout: 'pipe' },
            );
            const errors = await new Response(ran.stderr).text();
            const output = await new Response(ran.stdout).text();
            const exit = await ran.exited;
            const told: unknown = JSON.parse(output || '{}');
            const more = ['summed', 'removed'].map((step) => field(told, step));

            // Then - the sum is the file's, the file is gone, and neither step held the file
            expect([
                exit,
                errors,
                field(told, 'sum'),
                existsSync(big),
                more.map((one) => (typeof one === 'number' && one < added ? 'a few chunks' : one)),
            ]).toStrictEqual([
                0,
                '',
                new Bun.CryptoHasher('sha256').update(bytes).digest('hex'),
                false,
                ['a few chunks', 'a few chunks'],
            ]);
        },
        summing,
    );
});
