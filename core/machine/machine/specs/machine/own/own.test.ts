import { phasedOn, stoppingOn } from '../../../../../kernel/call/phased.ts';
import type { Phases } from '../../../../../kernel/call/phased.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { noImage, noMachine, taken } from '../../../contract/modes.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';
import { image, imageDisk, suite } from '../__setup__/gateway.ts';
import { code, keep, owned } from '../__setup__/owned.ts';

const context = background();

const ordered = (id: string, from: string): Order => ({
    ephemeral: false,
    id,
    image: from,
    mounts: [],
    name: id,
    size: { cpus: 0, disk: 0, memory: 0 },
});

const cases = suite((...fleet) => {
    const shelf = inProcess();
    const laid: { disk: number; name: string; running?: boolean }[] = [
        { disk: imageDisk, name: image },
    ];
    for (const machine of fleet) {
        laid.push({ disk: 0, name: machine.id, running: machine.state === 'running' });
        keep(shelf, machine.id, 'linux', machine.name);
    }
    const technology = new Technology(...laid).answers('sh', { exit: 3, output: 'up\n' });
    return owned(technology, shelf);
});

describe('own', () => {
    test.each(cases.map((one) => [one.name, one] as const))(
        'testTheEnginesOwnMachinesAreAHost: %s',
        async (_, one) => {
            // Given - the engine's own machines, a guest and a record for each machine the case names

            // When - the case acts on them and reads what they hold
            const [got, want] = await one.run();

            // Then - they read what every adapter of Host must
            expect(got).toStrictEqual(want);
        },
    );

    test('testAMachineMadeByHandIsNeverOneSpwnMade', async () => {
        // Given - a guest Spwn made, with its record, beside one made by hand that runs
        const technology = new Technology({ name: 'dev' }, { name: 'byhand', running: true });
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux');
        const host = owned(technology, shelf);

        // When - the fleet is read, the guest made by hand is deleted, and asked whether Spwn made it
        const fleet = await host.machines(context);
        const deleted = await code(host.delete(context, 'byhand'));
        const spwns = await host.made(context, 'byhand');

        // Then - dev alone is listed, the delete is refused and nothing was asked of the hypervisor
        expect([fleet, deleted, spwns, technology.asked()]).toStrictEqual([
            [
                {
                    disk: 0,
                    ephemeral: false,
                    id: 'dev',
                    name: 'dev',
                    state: 'stopped',
                    system: 'linux',
                },
            ],
            noMachine.code,
            false,
            [],
        ]);
    });

    test('testAMachineTheEngineMadeIsRecordedAsSpwns', async () => {
        // Given - an image running macOS
        const shelf = inProcess();
        const host = owned(new Technology({ name: 'sequoia' }).mac('sequoia'), shelf);

        // When - a machine is made from it, and another from an image that is not there
        await host.create(context, { ...ordered('dev', 'sequoia'), name: 'Dev Box' });
        const spwns = await host.made(context, 'dev');
        const [kept] = await host.book.get(context, 'dev');
        const gone = await code(host.create(context, ordered('lab', 'gone')));
        const lab = await host.made(context, 'lab');

        // Then - the first is recorded as Spwn's by its id and name, with the system read; the failed make leaves none
        expect([spwns, kept, gone, lab]).toStrictEqual([
            true,
            {
                id: 'dev',
                image: 'sequoia',
                made: '2026-11-30T09:00:00Z',
                name: 'Dev Box',
                system: 'macos',
            },
            noImage.code,
            false,
        ]);
    });

    test('a machine holds the size its hypervisor holds now, read at each asking, and its record never keeps one', async () => {
        // Given - an image running macOS, a machine made of a size and another made of none
        const host = owned(new Technology({ name: 'sequoia' }).mac('sequoia'), inProcess());
        await host.create(context, {
            ...ordered('dev', 'sequoia'),
            size: { cpus: 4, disk: 0, memory: 8192 },
        });
        await host.create(context, ordered('lab', 'sequoia'));
        const sizes = async (): Promise<unknown> => [
            await host.sized(context, 'dev'),
            await host.sized(context, 'lab'),
        ];

        // When - each is sized, then dev is given more memory and both are sized again
        const made = await sizes();
        await host.resize(context, 'dev', { cpus: 0, disk: 0, memory: 16_384 });
        const edited = await sizes();
        const [kept] = await host.book.get(context, 'dev');

        // Then - dev says what it was made with, then its edit; lab says none; dev's record names no size
        expect([made, edited, kept]).toStrictEqual([
            [{ cpus: 4, memory: 8192 }, {}],
            [{ cpus: 4, memory: 16_384 }, {}],
            {
                id: 'dev',
                image: 'sequoia',
                made: '2026-11-30T09:00:00Z',
                name: 'dev',
                system: 'macos',
            },
        ]);
    });

    test('testAGuestABuildMakesIsSpwnsByItsRecordUntilTakenBack', async () => {
        // Given - a guest made by hand
        const technology = new Technology({ name: 'byhand' });
        const host = owned(technology, inProcess());

        // When - a build's guest is marked, both names are marked again, and the build's is taken back
        await host.mark(context, 'build-dev', 'ghcr.io/cirruslabs/ubuntu@sha256:2222');
        const marked = await host.made(context, 'build-dev');
        const again = [
            await code(host.mark(context, 'build-dev', 'base')),
            await code(host.mark(context, 'byhand', 'base')),
        ];
        const byhand = await host.made(context, 'byhand');
        await host.unmark(context, 'build-dev');
        const after = await host.made(context, 'build-dev');

        // Then - Spwn's while marked, never over a name held, gone once taken back, and the hypervisor asked nothing
        expect([marked, again, byhand, after, technology.asked()]).toStrictEqual([
            true,
            [taken.code, taken.code],
            false,
            false,
            [],
        ]);
    });

    test('every record is judged, its guest made or not: its id and its folded name are held at create and at rename', async () => {
        // Given - an image x-2, a record named X-2-2 still being made with no guest, and a machine dev
        const technology = new Technology({ name: 'x-2' }, { name: 'dev' });
        const shelf = inProcess();
        keep(shelf, 'half', 'linux', 'X-2-2');
        keep(shelf, 'dev', 'linux', 'Dev');
        const host = owned(technology, shelf);

        // When - names folding to the record's name and id are asked, then X 2, whose slug the image holds
        const refused = [
            await code(host.create(context, { ...ordered('x-2-2', 'x-2'), name: 'x-2-2' })),
            await code(host.create(context, { ...ordered('half', 'x-2'), name: 'HALF' })),
            await code(host.rename(context, 'dev', 'x-2-2')),
        ];
        const id = await host.create(context, { ...ordered('x-2', 'x-2'), name: 'X 2' });

        // Then - each name is taken, and the id skips the image and the record's folded name both
        expect([refused, id]).toStrictEqual([[taken.code, taken.code, taken.code], 'x-2-3']);
    });

    test('a build guest is never marked under a word a record holds as its folded name or its id', async () => {
        // Given - a machine named x, its id x-2, and a record lab with no guest
        const technology = new Technology({ name: 'x-2' });
        const shelf = inProcess();
        keep(shelf, 'x-2', 'linux', 'x');
        keep(shelf, 'lab', 'linux', 'Lab');
        const host = owned(technology, shelf);

        // When - a build guest is marked x, then lab
        const refused = [
            await code(host.mark(context, 'x', 'base')),
            await code(host.mark(context, 'lab', 'base')),
        ];

        // Then - both are taken, and neither is Spwn's build
        expect([refused, await host.made(context, 'x')]).toStrictEqual([
            [taken.code, taken.code],
            false,
        ]);
    });

    test('testAMachineOfAnUnreadSystemCountsAsMacOS', async () => {
        // Given - a record whose machine's system was never read
        const shelf = inProcess();
        keep(shelf, 'dev', 'unread');

        // When - the fleet is read
        const fleet = await owned(new Technology({ name: 'dev' }), shelf).machines(context);

        // Then - the machine counts as one running macOS
        expect(fleet.map((one) => [one.name, one.system])).toStrictEqual([['dev', 'macos']]);
    });

    test('testAMakeIsThreePhases: its record is written under the claim, its absent image fetched holding nothing, and its guest made under the make', async () => {
        // Given - a registry that holds sequoia, absent from this Mac, and phases that say what each one saw
        const source = `ghcr.io/cirruslabs/macos-sequoia-base@sha256:${'1'.repeat(64)}`;
        const technology = new Technology({ name: 'base' }).registry(source, 'macos');
        const host = owned(technology, inProcess());
        const seen: string[] = [];
        const phases: Phases = {
            claimed: async (work) => {
                seen.push('claim');
                return await work();
            },
            fetched: async (absent) => {
                const [claim] = await host.book.get(context, 'dev');
                seen.push(`fetch ${absent}, recorded by ${claim?.operation ?? 'none'}`);
                await technology.fetch(context, absent, source);
            },
            made: async (guests, work) => {
                seen.push(`make ${guests.id} from ${guests.image}`);
                return await work();
            },
            token: 'op-1',
            undone: async (work) => await work(),
        };

        // When - dev is made from sequoia, then lab from base, which is there
        const dev = await host.create(phasedOn(context, phases), ordered('dev', 'sequoia'));
        const lab = await host.create(phasedOn(context, phases), ordered('lab', 'base'));
        const fleet = await host.machines(context);
        const [kept] = await host.book.get(context, 'dev');

        // Then - the claim came first with its record, which held its make's token until it was made, the fetch only
        // for the absent image, and both were made
        expect([
            dev,
            lab,
            seen,
            fleet.map((one) => `${one.id} ${one.state}`),
            kept?.operation,
        ]).toStrictEqual([
            'dev',
            'lab',
            [
                'claim',
                'fetch sequoia, recorded by op-1',
                'make dev from sequoia',
                'claim',
                'make lab from base',
            ],
            ['dev stopped', 'lab stopped'],
            undefined,
        ]);
    });

    test('testAMakeTouchesNoMachineItsClaimDidNotWrite: a make whose not-made machine was deleted, then made again from another image during its fetch, ends no machine and leaves the new one whole', async () => {
        // Given - a registry that holds sequoia, absent from this Mac, and a fetch during which the not-made dev is
        // deleted and dev is made again from base, which is there
        const source = `ghcr.io/cirruslabs/macos-sequoia-base@sha256:${'1'.repeat(64)}`;
        const technology = new Technology({ name: 'base' }).registry(source, 'macos');
        const host = owned(technology, inProcess());
        const phases: Phases = {
            claimed: async (work) => await work(),
            fetched: async (absent) => {
                await host.delete(context, 'dev');
                await host.create(context, ordered('dev', 'base'));
                await technology.fetch(context, absent, source);
            },
            made: async (_guests, work) => await work(),
            token: 'first',
            undone: async (work) => await work(),
        };

        // When - dev is made from sequoia, its fetch ends, and the fleet and dev's record are read
        const first = await code(host.create(phasedOn(context, phases), ordered('dev', 'sequoia')));
        const fleet = await host.machines(context);
        const [kept] = await host.book.get(context, 'dev');

        // Then - the first make is no machine and made no guest; the new dev, from base, is listed with its record
        expect([
            first,
            fleet.map((one) => `${one.id} ${one.state}`),
            kept?.image,
            technology.asked().filter((one) => one.startsWith('create') || one.startsWith('delete')),
        ]).toStrictEqual([noMachine.code, ['dev stopped'], 'base', ['create dev base']]);
    });

    test('a make that fails takes back no record its claim did not write: the new machine of its name stays whole', async () => {
        // Given - a fetch during which the not-made dev is deleted and made again from base, then which fails
        const technology = new Technology({ name: 'base' });
        const host = owned(technology, inProcess());
        const seen: string[] = [];
        const phases: Phases = {
            claimed: async (work) => await work(),
            fetched: async () => {
                await host.delete(context, 'dev');
                await host.create(context, ordered('dev', 'base'));
                throw new Error('the fetch failed');
            },
            made: async (_guests, work) => await work(),
            token: 'first',
            undone: async (work) => {
                seen.push('undone');
                return await work();
            },
        };

        // When - dev is made from the absent sequoia, and its fetch fails
        const first = await host
            .create(phasedOn(context, phases), ordered('dev', 'sequoia'))
            .catch((error: unknown) => (error instanceof Error ? error.message : 'no error'));
        const fleet = await host.machines(context);
        const [kept] = await host.book.get(context, 'dev');

        // Then - the make failed with its fetch's failure, under its claim's keys again, and the new dev is whole
        expect([
            first,
            seen,
            fleet.map((one) => `${one.id} ${one.state}`),
            kept?.image,
            technology.asked().filter((one) => one.startsWith('delete')),
        ]).toStrictEqual(['the fetch failed', ['undone'], ['dev stopped'], 'base', []]);
    });

    test('a make whose fetch failed is no image because of that failure, never a bare missing image', async () => {
        // Given - an image absent from this Mac, and a fetch of it that failed as the registry did not answer
        const technology = new Technology({ name: 'base' });
        const host = owned(technology, inProcess());
        const phases: Phases = {
            claimed: async (work) => await work(),
            fetched: async () => await Promise.resolve(new Error('the registry did not answer')),
            made: async (_guests, work) => await work(),
            token: 'op-1',
            undone: async (work) => await work(),
        };

        // When - dev is made from the absent sequoia
        const said = await host
            .create(phasedOn(context, phases), ordered('dev', 'sequoia'))
            .catch((error: unknown) => error);

        // Then - it is no image, its cause the fetch's failure, and no record is left
        expect([
            from(said).mode.code,
            said instanceof Error && said.cause instanceof Error ? said.cause.message : '',
            await host.made(context, 'dev'),
        ]).toStrictEqual([noImage.code, 'the registry did not answer', false]);
    });

    test('a delete of a machine not made stops the make its record names by its token, and one whose record names none stops nothing', async () => {
        // Given - dev, whose make runs and wrote its token, and half, cut by a program before tokens
        const technology = new Technology({ name: 'base' });
        const shelf = inProcess();
        shelf.plant(
            store.name,
            'dev',
            written({
                id: 'dev',
                image: 'sequoia',
                made: '2026-11-30T09:00:00Z',
                name: 'dev',
                operation: 'op-7',
                system: 'unread',
            }),
        );
        keep(shelf, 'half', 'unread');
        const host = owned(technology, shelf);
        const stopped: string[] = [];
        const stopping = stoppingOn(context, (token) => {
            stopped.push(token);
        });

        // When - dev and half are deleted
        await host.delete(stopping, 'dev');
        await host.delete(stopping, 'half');

        // Then - dev's make was stopped by its token, half's by none, and both records are gone
        expect([
            stopped,
            await host.made(context, 'dev'),
            await host.made(context, 'half'),
        ]).toStrictEqual([['op-7'], false, false]);
    });

    test('a make whose fetch left its image absent fails as no image and takes its record back, and one whose record went before its make makes no guest', async () => {
        // Given - an image absent from this Mac and a fetch that brings nothing, then a make whose record is deleted
        const technology = new Technology({ name: 'base' });
        const host = owned(technology, inProcess());
        const empty: Phases = {
            claimed: async (work) => await work(),
            fetched: async () => {
                await Promise.resolve();
            },
            made: async (_guests, work) => await work(),
            token: 'op-1',
            undone: async (work) => await work(),
        };
        const deleting: Phases = {
            ...empty,
            made: async (guests, work) => {
                await host.book.delete(context, guests.id);
                return await work();
            },
        };

        // When - dev is made from the absent sequoia, then box from base, its record deleted before its make
        const gone = await code(host.create(phasedOn(context, empty), ordered('dev', 'sequoia')));
        const lost = await code(host.create(phasedOn(context, deleting), ordered('box', 'base')));

        // Then - dev is no image and left no record; box, whose record went, is no machine and made no guest
        expect([
            gone,
            await host.made(context, 'dev'),
            lost,
            technology.asked().filter((one) => one.startsWith('create')),
        ]).toStrictEqual([noImage.code, false, noMachine.code, []]);
    });

    test('testAMakeInterruptedBeforeItsGuestIsNotMadeAndDeleted: a record still unread with no guest is listed not made, and its delete takes the record alone', async () => {
        // Given - a record whose machine's make was cut before its guest, beside a machine dev
        const technology = new Technology({ name: 'dev' });
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux');
        keep(shelf, 'half', 'unread', 'Half');
        const host = owned(technology, shelf);

        // When - the fleet is read, half is deleted, and the fleet is read again
        const before = await host.machines(context);
        await host.delete(context, 'half');
        const after = await host.machines(context);

        // Then - half is listed not made, its delete asked nothing of the hypervisor, and its record is gone
        expect([
            before.map((one) => `${one.id} ${one.name} ${one.state}`),
            after.map((one) => one.id),
            technology.asked(),
            await host.made(context, 'half'),
        ]).toStrictEqual([['dev dev stopped', 'half Half not-made'], ['dev'], [], false]);
    });

    test('an image name outside its grammar is refused before the hypervisor is asked anything', async () => {
        // Given - the engine's own machines over an image that is there
        const technology = new Technology({ disk: imageDisk, name: image });
        const shelf = inProcess();
        const host = owned(technology, shelf);

        // When - a machine is ordered from a path that climbs, a word read as a flag, and other names no image has
        const refused = [];
        for (const asked of ['../../etc', '-rf', '--help', 'a/b', 'Base', '', 'x'.repeat(64)]) {
            const said = await code(host.create(context, ordered('dev', asked)));
            refused.push([asked, said]);
        }

        // Then - each is refused as no image, nothing is asked of the hypervisor, and no record is left
        expect([refused, technology.asked(), await host.made(context, 'dev')]).toStrictEqual([
            [
                ['../../etc', noImage.code],
                ['-rf', noImage.code],
                ['--help', noImage.code],
                ['a/b', noImage.code],
                ['Base', noImage.code],
                ['', noImage.code],
                ['x'.repeat(64), noImage.code],
            ],
            [],
            false,
        ]);
    });
});
