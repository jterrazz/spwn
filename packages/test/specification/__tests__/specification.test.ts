import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { cli } from './__fixtures__/forged.specification.ts';

// invariant: the built program runs in a cell alone: the builder asks the process where it stands, and never takes a
// service's word for it.
describe('specification', () => {
    test('a run of the built program on a forged cell, outside any cell, is refused, and the program never runs', async () => {
        // Given - a specification of /usr/bin/touch whose one service says it is a cell, and a file it would make
        const folder = mkdtempSync(join(tmpdir(), 'spwn-forged-'));
        const made = join(folder, 'made');
        const answer = await cli
            .exec(made)
            .then(() => 'ran')
            .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));
        const ran = existsSync(made);
        rmSync(folder, { force: true, recursive: true });

        // Then - the run is refused with its sentence, and nothing was made
        expect([answer, ran]).toStrictEqual([
            `refused: cli.exec runs the built program inside a cell alone, and this process stands in none, whatever its services say: run it by \`make real\` on a marked Linux guest (/usr/bin/touch ${made})`,
            false,
        ]);
    });
});
