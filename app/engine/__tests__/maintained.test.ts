import { bind } from '@spwn/core/kernel/call/call';
import { phased } from '@spwn/core/kernel/call/phased';
import { steppingOf } from '@spwn/core/kernel/call/stepping';
import {
    background,
    exclusiveMaintenance,
    machineTurn,
} from '@spwn/core/kernel/confirmation/context';

import { guarded, One } from '../guarded.ts';
import { holds, staged } from '../held.ts';
import { waited, waitingFor } from '../holder.ts';
import { exclusive, shared } from '../keys.ts';
import { maintenance } from '../maintained.ts';
import { Operations } from '../operations.ts';
import { asker, reading } from './__setup__/lasting.ts';
import { names } from './__setup__/specimens.ts';
import { gate, lasts } from './__setup__/staged.ts';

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

    test('a machine claimed from an image the engine removes waits for that removal, and no other act does', async () => {
        // Given - the engine removing macos, and the claim of a machine made from it
        const one = new One();
        const engine = maintenance(background(), one);
        const removing = exclusiveMaintenance(engine, ['macos']);
        const ran: string[] = [];
        const claim = gate();
        const claimed = staged(names)('machines.create')?.claim({ name: 'dev' }, 'macos');
        const claiming = one.under(claimed ?? [], async () => {
            ran.push('claimed');
            await claim.through();
        });

        // When - another machine is changed meanwhile, then the image is gone, and the engine asks for it again
        await one.under([exclusive('turn'), exclusive('guest:lab')], async () => {
            await Promise.resolve(ran.push('changed'));
        });
        const during = [...ran];
        removing?.();
        await claim.reached;
        const again = exclusiveMaintenance(engine, ['macos']);
        claim.letGo();
        await claiming;

        // Then - the claim read its image once the removal ended, and the engine takes no image being claimed
        expect([during, ran, again]).toStrictEqual([
            ['changed'],
            ['changed', 'claimed'],
            undefined,
        ]);
    });

    test('a machine made from a Machinefile holds the image that file names, as one asked with its image does', async () => {
        // Given - the claim of a machine whose image its Machinefile alone names
        const one = new One();
        const claim = gate();
        const create = bind(
            {
                ...lasts,
                inputs: { ...lasts.inputs, from: { help: 'from', how: 'flag' } },
                example: 'machines create',
                name: 'machines.create',
                summary: 'Make.',
            },
            async (context, input) =>
                await phased(context).claimed(async () => {
                    await claim.through();
                    return input.name;
                }, 'macos'),
        );
        const [making] = guarded(one, background(), {
            calls: [create],
            keyed: holds(names),
            log: { write: () => undefined },
            now: () => 0,
            operations: new Operations({ now: () => 0 }),
            staged: staged(names),
        });
        const made = making?.invoke(
            asker([], reading),
            '{"from":"dev.yaml","image":"","name":"dev"}',
        );
        await claim.reached;

        // When - the engine asks to remove that image, then again once the machine is made
        const engine = maintenance(background(), one);
        const during = exclusiveMaintenance(engine, ['macos']);
        claim.letGo();
        await made;
        const after = exclusiveMaintenance(engine, ['macos']);

        // Then - it takes no image being claimed, and any other once it is free
        expect([during, typeof after]).toStrictEqual([undefined, 'function']);
    });

    test('a claim never waits for the fetch of its image', () => {
        // Given - an owner's fetch of macos under way
        const one = new One();
        const fetch = [exclusive('guest:macos'), exclusive('guest:next-macos'), shared('images')];
        one.tried(fetch, 'images.update');

        // When - a machine is claimed from it
        const claimed = staged(names)('machines.create')?.claim({ name: 'dev' }, 'macos');

        // Then - it is claimed at once
        expect([typeof one.tried(claimed ?? [], 'machines.create'), claimed?.length]).toStrictEqual(
            ['object', 4],
        );
    });

    test('the clean-up of an image and an act on the whole store of the images exclude one another', () => {
        // Given - an engine that cleans up one image, and one whose images are all being built
        const [cleaning, building] = [new One(), new One()];
        const release = exclusiveMaintenance(maintenance(background(), cleaning), ['macos']);
        const built = building.tried([exclusive('images')], 'images.build');

        // When - each is asked for the other
        const during = cleaning.tried([exclusive('images')], 'images.build');
        const refused = exclusiveMaintenance(maintenance(background(), building), ['macos']);
        release?.();
        built?.release();
        const after = [
            cleaning.tried([exclusive('images')], 'images.build'),
            exclusiveMaintenance(maintenance(background(), building), ['macos']),
        ].map((one) => one === undefined);

        // Then - neither ran beside the other, and each ran after it
        expect([during, refused, after]).toStrictEqual([undefined, undefined, [false, false]]);
    });

    test.each([
        ['turn', { says: 'Starting dev' }, 'another act: Starting dev'],
        ['guest:dev', { says: 'Starting dev' }, 'another act: Starting dev'],
        [
            'steps',
            { label: 'machines.start of dev', says: 'Starting dev' },
            'another act: Starting dev',
        ],
        ['turn', { says: '' }, 'another act'],
        [
            'guest:dev',
            { name: 'the start of dev, kept running,' },
            'the start of dev, kept running',
        ],
    ])(
        'an act refused once it waited its bound for %s reads the words it was shown while it waited: %p',
        (key, how, words) => {
            // Given - what holds that key
            const holder = { name: 'machines.start', since: 0, ...how };

            // When - an act waits for it, then is refused
            const refused = waited({ holder, key }, 50);

            // Then - both say the same words, the refusal since when, under the code a program reads
            expect([waitingFor(holder), refused.message]).toStrictEqual([
                `wait for ${words}`,
                `engine.busy: ${words}, under way since 1970-01-01T00:00:00Z, and this call waited 50 ms for it`,
            ]);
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
