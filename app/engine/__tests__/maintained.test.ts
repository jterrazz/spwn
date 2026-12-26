import { steppingOf } from '@spwn/core/kernel/call/stepping';
import {
    background,
    exclusiveMaintenance,
    machineTurn,
} from '@spwn/core/kernel/confirmation/context';

import { One } from '../guarded.ts';
import { waitingFor } from '../holder.ts';
import { exclusive, shared } from '../keys.ts';
import { maintenance } from '../maintained.ts';
import { gate } from './__setup__/staged.ts';

// value: an update of an image as a person asks for it, that keeps in `said` every wait it is shown.
const asking = (said: string[]) => ({
    name: 'images.update',
    now: () => 0,
    turn: undefined,
    waits: (step: string) => {
        said.push(step);
    },
});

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

    test('an act on another image runs beside what the engine cleans up, and is shown no wait', async () => {
        // Given - the engine holding the image it cleans up, in the middle of a removal
        const one = new One();
        const release = exclusiveMaintenance(
            maintenance(background(), one),
            ['macos', 'macos-next'],
            () => false,
        );
        const said: string[] = [];
        const updates = [exclusive('guest:macos-xcode'), shared('images'), shared('registered')];

        // When - a person updates another image
        const ran = one.under(updates, async () => await Promise.resolve('ran'), asking(said));
        const first = await Promise.race([ran, Bun.sleep(200).then(() => 'waited')]);
        release?.();
        await ran;

        // Then - it ran at once
        expect([typeof release, first, said]).toStrictEqual(['function', 'ran', []]);
    });

    test.each([
        [true, 'ran', []],
        [false, 'waited', ['wait for Spwn’s own clean-up']],
    ])(
        'a clean-up asked for its image lets go at once, or is named in words: %p',
        async (gives, expected, told) => {
            // Given - the engine holding an image, able to let go of it or in the middle of a removal
            const one = new One();
            const at: { release: () => void } = {
                release: () => undefined,
            };
            const held = exclusiveMaintenance(maintenance(background(), one), ['macos'], () => {
                if (gives) {
                    queueMicrotask(at.release);
                }
                return gives;
            });
            at.release = held ?? at.release;
            const said: string[] = [];

            // When - a person updates that image
            const ran = one.under(
                [exclusive('guest:macos')],
                async () => await Promise.resolve('ran'),
                asking(said),
            );
            const first = await Promise.race([ran, Bun.sleep(200).then(() => 'waited')]);
            at.release();
            await ran;

            // Then - it is given the image and shown nothing, or waits for the end of that removal
            expect([first, said]).toStrictEqual([expected, told]);
        },
    );

    test('a wait never shows the name of a call', () => {
        // Given - an act of the table, one of an extension and a start of the engine itself
        const holders = [
            { name: 'images.update', says: 'Fetching macos', since: 0 },
            { name: 'someone.thing', says: '', since: 0 },
            { name: 'the start of dev, kept running,', since: 0 },
        ];

        // When - each is waited for
        const said = holders.map(waitingFor);

        // Then - it is said in words
        expect(said).toStrictEqual([
            'wait for another act: Fetching macos',
            'wait for another act',
            'wait for the start of dev, kept running',
        ]);
    });
});
