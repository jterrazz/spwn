import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { noImage, noMachine, taken } from '../../../contract/modes.ts';
import type { Order } from '../../../internal/domain/machine.ts';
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
