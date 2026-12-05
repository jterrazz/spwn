import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import { keyed } from '../../../../../kernel/record/record.ts';
import type { Hypervisor } from '../../../../hypervisor/contract/hypervisor.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { hostKey, Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { over } from '../../../composition.ts';
import { badName, running, taken } from '../../../contract/modes.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';
import { image } from '../__setup__/gateway.ts';
import { Host as Fake } from '../__setup__/host.adapter.ts';
import { code, keep, made, owned } from '../__setup__/owned.ts';

const context = background();
const encoder = new TextEncoder();

// value: a history some part keeps of each machine, keyed by its name, as the engine hands its store to the fleet.
const history = 'example.history';

// value: a machine the engine made and pinned, sharing a folder, with a history kept of it, beside another machine
// whose rows no rename of the first may touch.
function renamable(): readonly [Technology, Process, Host] {
    const technology = new Technology({ name: image }, { name: 'dev' }, { name: 'lab' });
    const shelf = inProcess();
    shelf.plant(
        store.name,
        'dev',
        written({
            host_key: hostKey,
            image,
            made: made.toISOString().replace('.000Z', 'Z'),
            mounts: ['code'],
            name: 'dev',
            system: 'linux',
        }),
    );
    keep(shelf, 'lab', 'linux');
    shelf.plant(history, 'dev', encoder.encode('{"documents":["follows dev.yaml"]}'));
    shelf.plant(history, 'lab', encoder.encode('{"documents":["follows lab.yaml"]}'));
    const host = owned(technology, shelf);
    host.carries = [keyed(history)];
    return [technology, shelf, host];
}

async function rows(shelf: Process, kept: string): Promise<readonly string[]> {
    const listed = await shelf.list(context, kept);
    return listed.map((row) => row.key);
}

async function names(technology: Technology): Promise<readonly string[]> {
    const guests = await technology.guests();
    return guests.map((guest) => guest.name);
}

async function fleetNames(host: Host): Promise<readonly string[]> {
    const fleet = await host.machines(context);
    return fleet.map((one) => one.name);
}

// value: the hypervisor of the proofs, whose rename renames the guest, then never answers, as a Mac that loses power.
function dying(opened: Hypervisor): Hypervisor {
    return {
        console: opened.console.bind(opened),
        create: opened.create.bind(opened),
        delete: opened.delete.bind(opened),
        exec: opened.exec.bind(opened),
        fetch: opened.fetch.bind(opened),
        guests: opened.guests.bind(opened),
        leased: opened.leased.bind(opened),
        located: opened.located.bind(opened),
        opened: opened.opened.bind(opened),
        rename: async (asked, from, to) => {
            await opened.rename(asked, from, to);
            await new Promise(() => {});
        },
        resize: opened.resize.bind(opened),
        sized: opened.sized.bind(opened),
        start: opened.start.bind(opened),
        stop: opened.stop.bind(opened),
    };
}

describe('rename', () => {
    test('testARenameCarriesEveryRecordOfTheMachine', async () => {
        // Given - a pinned machine sharing a folder, with a history, beside another
        const [technology, shelf, host] = renamable();

        // When - it is renamed
        await host.rename(context, 'dev', 'build');
        const [kept] = await host.book.get(context, 'build');

        // Then - its guest, its record with its pin and folder, and its history all take the new name alone
        expect([
            await names(technology),
            await rows(shelf, store.name),
            await rows(shelf, history),
            [kept?.name, kept?.host_key, kept?.mounts, kept?.renaming],
            (await host.pinned(context, 'build')) !== '',
            await fleetNames(host),
        ]).toStrictEqual([
            [image, 'build', 'lab'],
            ['build', 'lab'],
            ['build', 'lab'],
            ['build', hostKey, ['code'], undefined],
            true,
            ['build', 'lab'],
        ]);
    });

    test.each([
        ['onto a guest', 'lab', taken.code, false],
        ['onto a record', 'gone', taken.code, false],
        ['onto a history', 'spare', taken.code, true],
        ['while it runs', 'build', running.code, false],
    ] as const)('testARenameRefusedLeavesTheOldNameWhole: %s', async (refusal, to, mode, moved) => {
        // Given - the machine, and what the case lays in the way
        const [technology, shelf, host] = renamable();
        if (refusal === 'onto a record') {
            keep(shelf, 'gone', 'linux');
        }
        if (refusal === 'onto a history') {
            shelf.plant(history, 'spare', encoder.encode('{"documents":[]}'));
        }
        if (refusal === 'while it runs') {
            await technology.boot(context, 'dev', []);
        }

        // When - it is renamed
        const said = await code(host.rename(context, 'dev', to));
        const [kept] = await host.book.get(context, 'dev');
        const guests = await names(technology);
        const histories = await rows(shelf, history);

        // Then - refused in its mode, a rename asked only when the case moved it, the machine whole under its old name
        expect([
            said,
            technology.asked().some((asked) => asked.startsWith('rename ')),
            guests.includes('dev') && (to === 'lab' || !guests.includes(to)),
            [kept?.host_key, kept?.renaming],
            histories.includes('dev'),
        ]).toStrictEqual([mode, moved, true, [hostKey, undefined], true]);
    });

    test.each([
        ['before its guest was renamed', false, []],
        ['after its guest was renamed', true, ['rename build dev']],
    ] as const)(
        'testARenameCutShortIsPutBackUnderTheOldName: %s',
        async (_, guestMoved, wanted) => {
            // Given - a record that says a rename no rename runs, its guest moved or not
            const [technology, shelf, host] = renamable();
            await host.book.amend(context, 'dev', (kept) =>
                written({
                    ...(kept ?? { image, made: '', name: 'dev', system: 'linux' }),
                    renaming: 'build',
                }),
            );
            if (guestMoved) {
                await technology.rename(context, 'dev', 'build');
            }
            const before = technology.asked().length;

            // When - the fleet is read
            const fleet = await host.machines(context);
            const [kept] = await host.book.get(context, 'dev');

            // Then - the machine is back whole under its old name, its guest renamed back when it had moved
            expect([
                fleet.map((one) => one.name),
                technology
                    .asked()
                    .slice(before)
                    .filter((asked) => asked.startsWith('rename')),
                [kept?.renaming, kept?.host_key],
                await rows(shelf, history),
            ]).toStrictEqual([['dev', 'lab'], wanted, [undefined, hostKey], ['dev', 'lab']]);
        },
    );

    test('testAnEngineThatEndsInARenameLeavesTheOldNameWhole', async () => {
        // Given - a hypervisor whose rename renames the guest, then never answers, as a Mac that loses power
        const [technology, shelf, host] = renamable();
        const cut = dying(fake(technology));
        host.open = async () => await Promise.resolve(cut);
        void host.rename(context, 'dev', 'build');
        let moved = await names(technology);
        for (let turn = 0; turn < 50 && !moved.includes('build'); turn += 1) {
            moved = await names(technology);
        }

        // When - the next engine reads the fleet
        const next = owned(technology, shelf);
        next.carries = [keyed(history)];
        const fleet = await next.machines(context);
        const after = await names(technology);

        // Then - the guest had moved; the next engine puts it back whole under its old name
        expect([
            moved.includes('build'),
            fleet.map((one) => one.name),
            after.includes('build'),
        ]).toStrictEqual([true, ['dev', 'lab'], false]);
    });

    test('testAnEditRenamesAStoppedMachine', async () => {
        // Given - a stopped machine of 50G beside one that runs
        const host = new Fake(
            { disk: 50, name: 'dev', state: 'stopped' },
            { name: 'lab', state: 'running' },
        );
        const program = new Program({ calls: over(host, []).calls, name: 'spwn' });
        const edit = async (...words: readonly string[]): Promise<string> => {
            const [, answered, refused] = await program.told(context, [
                'machines',
                'edit',
                ...words,
            ]);
            return refused === '' ? answered : refused.slice(0, refused.indexOf(':'));
        };

        // When - renamed to no name, to This Mac, the running one, onto a name taken, then renamed and resized at once
        const refused = [
            await edit('dev', '--name', 'Not A Name', '--disk', '60G'),
            await edit('dev', '--name', 'This Mac'),
            await edit('lab', '--name', 'build'),
            await edit('dev', '--name', 'lab'),
        ];
        const renamed = await edit('dev', '--name', 'build', '--disk', '60G');
        const fleet = await host.machines();

        // Then - each refusal in its mode; build of 60G, then lab
        expect([
            refused,
            renamed.includes('"name":"build"'),
            fleet.map((one) => [one.name, one.disk]),
        ]).toStrictEqual([
            [badName.code, badName.code, running.code, taken.code],
            true,
            [
                ['build', 60],
                ['lab', undefined],
            ],
        ]);
    });
});
