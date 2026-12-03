import { FailureError } from '../../../../../kernel/failure/failure.ts';
import { oldInstall, oldPlaces, oldStands } from '../old-install.ts';

// value: a look at the home that finds something at the paths given alone.
function standing(at: readonly string[]): (path: string) => Promise<boolean> {
    return async (path) => await Promise.resolve(at.includes(path));
}

describe('old-install', () => {
    test('the engine refuses to open while the old station stands in its home, and says to remove the old Spwn first', async () => {
        // Given - a home where nothing of the old program stands, then one where its state stands, then one where its command stands
        const home = '/home/owner';
        const none = await oldInstall(home, standing([]));
        const state = await oldInstall(home, standing(['/home/owner/.local/state/station']));
        const command = await oldInstall(home, standing(['/home/owner/.local/bin/station']));
        const asked: string[] = [];
        await oldInstall(home, async (path) => {
            asked.push(path);
            return await Promise.resolve(false);
        });
        const unplaced = await oldInstall('', standing(['/.local/bin/station']));

        // Then - nothing refuses the first, each other is refused naming what stands, and both places are asked
        expect([
            none,
            state instanceof FailureError ? state.message : state,
            command instanceof FailureError ? command.message : command,
            command instanceof FailureError ? command.mode.repair : command,
            asked,
            oldPlaces(home),
            unplaced,
        ]).toStrictEqual([
            undefined,
            `${oldStands.code}: /home/owner/.local/state/station`,
            `${oldStands.code}: /home/owner/.local/bin/station`,
            'remove the old Spwn first, then open Spwn again',
            ['/home/owner/.local/state/station', '/home/owner/.local/bin/station'],
            ['/home/owner/.local/state/station', '/home/owner/.local/bin/station'],
            undefined,
        ]);
    });
});
