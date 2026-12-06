import { phasedOn } from '../../../../../kernel/call/phased.ts';
import type { Phases } from '../../../../../kernel/call/phased.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { over } from '../../../composition.ts';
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

    test('a build guest is no machine: marked, then made by its build, it is never listed among the machines (LA-L8 F6)', async () => {
        // Given - a machine dev, and the build guest of ubuntu-24.04 marked before its guest is made
        const technology = new Technology({ name: 'dev' });
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux', 'dev');
        const host = owned(technology, shelf);
        await host.mark(context, 'build-ubuntu-24-04', 'ghcr.io/cirruslabs/ubuntu@sha256:2222');
        const listed = async (technologyNow: Technology): Promise<string> => {
            const program = new Program({
                calls: over(owned(technologyNow, shelf), []).calls,
                name: 'spwn',
            });
            const [, answered] = await program.told(context, ['machines', 'list']);
            return answered.trim();
        };
        const before = await listed(technology);

        // When - its build makes its guest
        const after = await listed(new Technology({ name: 'dev' }, { name: 'build-ubuntu-24-04' }));

        // Then - dev alone is listed, before and after its guest was made, while the engine still reaches the guest
        expect([
            before.includes('build-ubuntu'),
            after.includes('build-ubuntu'),
            after.includes('"dev"'),
        ]).toStrictEqual([false, false, true]);
    });

    test('a build guest is no machine to an act by name: stop, delete, edit, start, exec, restart and cleanup are refused, the engine still reaches it (LA-L9B read 1)', async () => {
        // Given - the build guest of ubuntu-24.04, marked and made, stopped, beside a machine dev
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux', 'dev');
        await owned(new Technology({ name: 'dev' }), shelf).mark(
            context,
            'build-ubuntu-24-04',
            'ghcr.io/cirruslabs/ubuntu@sha256:2222',
        );
        const technology = new Technology({ name: 'dev' }, { name: 'build-ubuntu-24-04' });
        const fleet = over(owned(technology, shelf), []);
        const program = new Program({ calls: fleet.calls, name: 'spwn' });
        const asked = async (...words: readonly string[]): Promise<string> => {
            const answer = await program.told(context, ['machines', ...words]);
            return answer[2].slice(0, answer[2].indexOf(':'));
        };

        // When - each act names the build guest, then the engine looks it up as its build's steps do
        const refused = [
            await asked('stop', 'build-ubuntu-24-04', '--yes'),
            await asked('delete', 'build-ubuntu-24-04', '--confirm', 'build-ubuntu-24-04'),
            await asked('edit', 'build-ubuntu-24-04', '--name', 'mine'),
            await asked('start', 'build-ubuntu-24-04'),
            await asked('exec', 'build-ubuntu-24-04', '--', 'uname'),
            await asked('restart', 'build-ubuntu-24-04', '--yes'),
            await asked('cleanup', 'build-ubuntu-24-04', '--yes'),
        ];
        const reached = await fleet.find?.(context, 'build-ubuntu-24-04');

        // Then - every act is refused as no machine, the hypervisor was asked nothing, and the engine finds the guest
        expect([refused, technology.asked(), reached]).toStrictEqual([
            Array.from({ length: 7 }, () => noMachine.code),
            [],
            'build-ubuntu-24-04',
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

        // Then - the claim came first, its record holding the make's token until made; sequoia alone was fetched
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
