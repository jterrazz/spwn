import { chmodSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { realKernel } from '../kernel.ts';
import { borrowed } from '../placed.ts';
import { ending } from './__setup__/ending.ts';
import { onGuest, settled } from './__setup__/guest.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const folders: string[] = [];

afterAll(() => {
    for (const folder of folders) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: a folder of the test's own standing for the system's temporary folder, open to others as /tmp is.
function temporary(): string {
    const folder = temporaryFolder('borrowed');
    chmodSync(folder, 0o1777);
    folders.push(folder);
    return folder;
}

onGuest('placed', () => {
    afterEach(settled);

    // invariant: a reader with no engine loads its door from a folder of its own under the temporary folder, and takes
    // that folder away before it hands the door, so nothing of the load is left anywhere (plan amendment 123 (a)).
    test('a door borrowed for a read is loaded from a folder of its own, taken away before the door is handed', async () => {
        // Given - a temporary folder holding nothing
        const kernel = realKernel(ending);
        const folder = temporary();

        // When - a door is borrowed there
        const told = await borrowed(kernel, folder);

        // Then - the door is handed, and the temporary folder holds nothing
        expect(['door' in told, readdirSync(folder)]).toStrictEqual([true, []]);
    });

    // invariant: the borrowed folder is made only where no name is: a name taken refuses the load before any door is
    // written, and what stood at it is left as it was.
    test('a door is never borrowed into a folder that already stands at its name', async () => {
        // Given - a temporary folder where the name the door would take is a folder already, random bytes fixed
        const kernel = { ...realKernel(ending), random: (count: number) => new Uint8Array(count) };
        const folder = temporary();
        const taken = join(folder, `spwn-${'00'.repeat(16)}`);
        mkdirSync(taken, { mode: 0o700 });

        // When - a door is borrowed there
        const told = await borrowed(kernel, folder);

        // Then - refused naming the folder, nothing written in it
        expect([told, readdirSync(taken)]).toStrictEqual([
            { refused: `refused: the door's folder ${taken} could not be made: EEXIST` },
            [],
        ]);
    });
});
