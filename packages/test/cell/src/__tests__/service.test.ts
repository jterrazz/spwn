import { markerForm, openCell } from '../linux/cell.ts';
import { mounted } from '../linux/folder.ts';
import { markedMacos } from '../macos/contract.ts';
import { cell, contract } from '../service.ts';

const told = async (act: () => Promise<unknown>): Promise<string> =>
    await act()
        .then(() => 'started')
        .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));

// invariant: a service of a real tier never starts on a host that cannot hold it, and says where it runs instead;
// a specification never declares both, since no host holds both. What decides where a cell opens is pure and holds on
// any host: the marker's words, the ceilings it is declared under, and the mount that holds a folder it hands.
describe('service', () => {
    test('a cell chain started outside a cell, and a contract chain started off the macOS VM, are refused with the target that runs each', async () => {
        // Given - a cell and a contract, each started on this host, which stands in no cell, and is the marked VM or not
        const onTheVm = markedMacos();
        const started = [
            await told(async () => await cell().start({})),
            await told(async () => {
                const held = await contract().start({});
                held.reset();
            }),
        ];

        // Then - the cell is refused, naming the target that routes it; the contract too, but on the VM that holds it
        expect(started).toStrictEqual([
            'refused: a chain of a cell specification runs in a cell the router entered, and this process stands in none: run it by `make real` on a marked Linux guest; `make test` names it',
            onTheVm
                ? 'started'
                : 'refused: a chain of a contract specification runs in the marked macOS VM, and this host is not it: run it by `make mac-real` there; `make test` names it',
        ]);
    });

    test('a specification that declares a cell and a contract is refused as it is declared', async () => {
        // Given - one specification with both services, loaded
        const loaded = await import('./__fixtures__/both.specification.ts')
            .then(() => 'declared')
            .catch((error: unknown) => (error instanceof Error ? error.message : String(error)));

        // Then - it is refused before any chain
        expect(loaded).toBe(
            'refused: a specification declares a cell() and a contract(): no host holds both, so declare each in a specification of its own',
        );
    });

    test('the marker of R takes the guests the owner named and the runner of real.yaml, and no other words', () => {
        // Given - each marker a guest or a runner holds, and words that are not one
        const taken = [
            'tmp-bench3',
            'tmp-bench4',
            'tmp-bench5',
            'tmp-bench6',
            'tmp-desktop1-build',
            'tour-mac',
        ]
            .map(
                (guest) =>
                    `${guest} throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01`,
            )
            .concat(
                'github-actions throwaway runner, marked for TIER-R by amendment 61, 2026-12-02',
            );
        const refused = [
            'domekitchen-linux throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01',
            'tmp-bench2 throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01',
            'tmp-bench3 throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01 and more',
            '',
            ...['', 'tour-mac2', 'tour-macs', 'my-tour-mac', 'tour_mac', 'Tour-mac', 'tour-'].map(
                (near) => `${near} throwaway guest, marked for T0-KIT by amendment 10, 2026-12-01`,
            ),
        ];

        // Then - each guest is taken by its own name, and the others refused
        expect(taken.filter((words) => !markerForm.test(words))).toStrictEqual([]);
        expect(refused.filter((words) => markerForm.test(words))).toStrictEqual([]);
    });

    test('a cell declared past the ceiling of its root or its memory is refused before it opens', async () => {
        // Given - a root of 513 MiB, a memory of 3 GiB, and a memory of 2048 MiB, each asked of openCell
        const opened = await Promise.all(
            [{ size: '513m' }, { memory: '3g' }, { memory: '2048m' }].map(
                async (declared) =>
                    await openCell(['true'], declared)
                        .then(() => 'opened')
                        .catch((error: unknown) =>
                            error instanceof Error ? error.message : String(error),
                        ),
            ),
        );

        // Then - the first two are refused with their ceiling; the third is under it, and wants only a run
        expect(opened).toStrictEqual([
            'refused: a cell is declared with the size 513m, at most 512m, which enter.sh cannot take',
            'refused: a cell is declared with the memory 3g, at most 2g, which enter.sh cannot take',
            'refused: a cell opens inside a run that make real began, and none is going on',
        ]);
    });

    test('the folder a cell hands is held by the longest mount that leads to it, the last mounted when two stand at one place', () => {
        // Given - a table of mounts as /proc/self/mountinfo writes it
        const table = [
            '22 1 0:20 / / rw - overlay spwn-root rw',
            '23 22 0:21 / /tmp rw - tmpfs spwn-box rw',
            '24 22 7:0 /cells/cell-1/tmp /tmp rw - ext4 /dev/loop0 rw',
            '25 22 0:22 / /run rw - tmpfs spwn-run rw',
            String.raw`26 22 0:23 / /my\040folder rw - ext4 /dev/vda1 rw`,
        ].join('\n');

        // Then - each folder is held by the mount that says it
        expect(mounted(table, '/tmp/held-1')).toBe('ext4');
        expect(mounted(table, '/run/user')).toBe('tmpfs');
        expect(mounted(table, '/etc')).toBe('overlay');
        expect(mounted(table, '/tmpfiles')).toBe('overlay');
        expect(mounted(table, '/my folder/x')).toBe('ext4');
    });
});
