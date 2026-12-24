import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { cli } from '../emulated.specification.ts';

const said = (error: unknown): string => (error instanceof Error ? error.message : String(error));

describe('exec', () => {
    test('a run of the built program on a specification with no cell is refused, and the program never runs', async () => {
        // Given - a specification of the built `touch` and a machine alone, and a line that would make a file
        const folder = mkdtempSync(join(tmpdir(), 'spwn-exec-'));
        const made = join(folder, 'made');
        const answer = await cli
            .exec(made)
            .then(() => 'ran')
            .catch(said);
        const touched = existsSync(made);
        rmSync(folder, { force: true, recursive: true });

        // Then - the run is refused with its sentence, and no file was made
        expect([answer, touched]).toStrictEqual([
            `refused: cli.exec runs the built program inside a cell alone, and this specification declares no cell(): declare one beside its machines, and run it by \`make real\` on a marked Linux guest (/usr/bin/touch ${made})`,
            false,
        ]);
    });

    test('a line that holds a quote is refused, since its words are split as a shell would not', async () => {
        // Given - a line whose quoted words a shell would keep together
        const answer = await cli
            .exec("'two words'")
            .then(() => 'ran')
            .catch(said);

        // Then - it is refused before anything runs, naming the line
        expect(answer).toBe(
            `refused: the line "'two words'" holds a quote, and cli.exec splits a line at its spaces alone: write words without quotes`,
        );
    });
});
