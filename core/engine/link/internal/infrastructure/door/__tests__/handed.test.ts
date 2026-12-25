import { join } from 'node:path';

import { reading } from './__setup__/sshd.ts';

// value: the mebibytes sent, near the most a copy carries, and the most memory sending them may take over what the
// program held once it reached the guest, in mebibytes. On the bench it took 59 to 92 in thirty runs, and 114 to 138 in
// ten where the runtime was not asked to collect.
const size = 250;
const ceiling = 110;

// invariant: a file sent to a guest fills no memory, however fast the line and however fresh the engine that sends it.
describe('handed', () => {
    test('the first big file a fresh program sends to a guest comes whole, and its memory stays flat', async () => {
        // Given - a guest on this host's loopback, a line faster than any network
        const guest = await reading();

        // When - a program of its own sends it a file, first thing it does
        const child = Bun.spawn(
            [
                process.execPath,
                join(import.meta.dir, '__fixtures__/sent.ts'),
                String(guest.port),
                guest.fingerprint,
                String(size),
            ],
            { stderr: 'pipe', stdout: 'pipe', timeout: 30_000 },
        );
        const [said, errors] = await Promise.all([
            new Response(child.stdout).text(),
            new Response(child.stderr).text(),
        ]);
        guest.close();
        const [came = '', took = ''] = said.trim().split(' ');

        // Then - every byte came, and what it took is far below the file
        expect([errors, came]).toStrictEqual(['', String(size * 1024 * 1024)]);
        expect(Number(took || 'NaN')).toBeLessThan(ceiling * 1024);
    }, 40_000);
});
