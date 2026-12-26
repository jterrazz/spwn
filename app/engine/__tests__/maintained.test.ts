import { steppingOf } from '@spwn/core/kernel/call/stepping';
import { background, machineTurn } from '@spwn/core/kernel/confirmation/context';

import { One } from '../guarded.ts';
import { exclusive, shared } from '../held.ts';
import { maintenance } from '../maintained.ts';
import { gate } from './__setup__/staged.ts';

describe('maintained', () => {
    test('a start of the engine itself lends the turn while its machine boots, and holds that machine alone', async () => {
        // Given - a taken for a start the engine makes itself, held in its boot
        const one = new One();
        const ran: string[] = [];
        const asked = async (id: string): Promise<void> => {
            const keys = [exclusive('turn'), exclusive(`guest:${id}`), shared('steps')];
            await one.under(keys, async () => {
                await Promise.resolve(ran.push(id));
            });
        };
        const boot = gate();
        const turned = machineTurn(maintenance(background(), one), 'a', 'the start of a');
        const booting = steppingOf(turned?.context ?? background())(async () => {
            await boot.through();
        });
        await boot.reached;

        // When - an act on another machine and one on the same are asked, then the boot ends
        await asked('b');
        const same = asked('a');
        await Bun.sleep(20);
        const during = [...ran];
        const again = machineTurn(maintenance(background(), one), 'a', 'the start of a');
        boot.letGo();
        await booting;
        const back = one.held();
        turned?.release();
        await same;

        // Then - only the same machine waited, and the turn was taken back before the end
        expect([during, again, back, ran, one.held()]).toStrictEqual([
            ['b'],
            undefined,
            true,
            ['b', 'a'],
            false,
        ]);
    });
});
