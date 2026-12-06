import { mkdirSync, renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import type { Files } from '../../../../../engine/system/contract/files.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { over, unshared } from '../../../composition.ts';
import { badMount } from '../../../contract/modes.ts';
import { mounts } from '../../../internal/domain/machine.ts';
import type { Order } from '../../../internal/domain/machine.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';
import { cleaned, fresh } from '../__setup__/copying.ts';
import { Host as Fake } from '../__setup__/host.adapter.ts';
import { code, owned } from '../__setup__/owned.ts';

const context = background();

const ordered = (shared: readonly string[]): Order => ({
    ephemeral: false,
    image: 'base',
    mounts: shared,
    id: 'dev',
    name: 'dev',
    size: { cpus: 0, disk: 0, memory: 0 },
});

// value: the door of a home as a proof reads it, except that it reads one folder as another folder from its nth read
// on, as a folder swapped between the read before a boot and the hypervisor's own opening of its path reads once the
// run started.
function swapped(files: Files, folder: string, from: { at: number }): Files {
    let reads = 0;
    return {
        discard: files.discard.bind(files),
        erase: files.erase.bind(files),
        exchange: files.exchange.bind(files),
        identity: async (asked, name) => {
            const read = await files.identity(asked, name);
            if (name !== folder) {
                return read;
            }
            reads += 1;
            return reads >= from.at ? { ...read, dev: read.dev + 1n } : read;
        },
        list: files.list.bind(files),
        make: files.make.bind(files),
        move: files.move.bind(files),
        private: files.private.bind(files),
        read: files.read.bind(files),
        remove: files.remove.bind(files),
        seen: files.seen.bind(files),
        tighten: files.tighten.bind(files),
        under: files.under.bind(files),
        unlink: files.unlink.bind(files),
        unpack: files.unpack.bind(files),
        write: files.write.bind(files),
    };
}

// value: the engine's own machines sharing folders of a home of the proofs, a real folder under the system's temporary
// files, whose door is the one handed.
async function housed(
    technology: Technology,
    folders: readonly string[],
): Promise<readonly [Host, string, Files]> {
    const [files, at] = await fresh();
    for (const folder of folders) {
        mkdirSync(join(at, folder), { recursive: true });
    }
    const host = owned(technology, inProcess());
    host.unshared = unshared;
    host.home = async () => await Promise.resolve({ account: '', files, path: at });
    return [host, at, files];
}

// value: a machine made sharing the folders written as the owner writes them, read by the grammar first.
async function sharing(host: Host, written: string): Promise<void> {
    await Promise.resolve();
    await host.create(context, ordered(mounts(written, unshared)));
}

afterAll(cleaned);

describe('mount', () => {
    test('testAFolderSwappedBetweenItsReadAndTheBootStopsTheMachine', async () => {
        // Given - a machine sharing a folder its home's door reads as another from its third read on
        const technology = new Technology({ name: 'base' });
        const [host, at, files] = await housed(technology, ['code/app']);
        const from = { at: 3 };
        const door = swapped(files, 'code/app', from);
        host.home = async () => await Promise.resolve({ account: '', files: door, path: at });
        await host.create(context, ordered(['code/app']));

        // When - it is started, then started again once the folder stays the one read
        const started = await code(host.start(context, 'dev'));
        const asked = technology.asked();
        const fleet = await host.machines(context);
        from.at = 2 ** 30;
        const again = await code(host.start(context, 'dev'));

        // Then - the boot, then the hard stop, the start refused as bad-mount; the second start runs
        const boot = asked.indexOf(`boot dev share ${at}/code/app app`);
        expect([
            started,
            boot !== -1 && asked.slice(boot).includes('stop dev'),
            fleet.map((one) => one.state),
            again,
        ]).toStrictEqual([badMount.code, true, ['stopped'], '']);
    });

    test('testAMachineSharesTheFoldersOfTheHomeItWasMadeWith', async () => {
        // Given - a home with two folders, and a machine made sharing both
        const technology = new Technology({ name: 'base' });
        const [host, at] = await housed(technology, ['code/app', 'notes']);
        await host.create(context, ordered(['code/app', 'notes']));
        const [kept] = await host.book.get(context, 'dev');

        // When - started, two others asked a folder not there and a link, then restarted once its folder became a link
        await host.start(context, 'dev');
        const booted = technology
            .asked()
            .includes(`boot dev share ${at}/code/app app share ${at}/notes notes`);
        const gone = await code(host.create(context, { ...ordered(['gone']), name: 'lab' }));
        mkdirSync(join(at, 'code/real'));
        symlinkSync(join(at, 'code/real'), join(at, 'code/link'));
        const linked = await code(host.create(context, { ...ordered(['code/link']), name: 'lab' }));
        const lab = await host.made(context, 'lab');
        await host.stop(context, 'dev');
        renameSync(join(at, 'notes'), join(at, 'notes-real'));
        symlinkSync(join(at, 'notes-real'), join(at, 'notes'));
        const before = technology.asked().length;
        const restarted = await code(host.start(context, 'dev'));

        // Then - both folders kept and shared under their last names; one not there and a link refused; a link boots none
        expect([
            kept?.mounts,
            booted,
            gone,
            linked,
            lab,
            restarted,
            technology.asked().slice(before),
        ]).toStrictEqual([
            ['code/app', 'notes'],
            true,
            badMount.code,
            badMount.code,
            false,
            badMount.code,
            [],
        ]);
    });

    test('testTheStateAProgramKeepsInTheHomeIsNeverSharedNorAFolderAboveIt', async () => {
        // Given - a home whose door reaches the state a program keeps as folders, beside one of the owner's
        const technology = new Technology({ name: 'base' });
        const [host] = await housed(technology, ['.local/state/program/known_hosts', 'code/app']);
        const asked = [
            '.local/state/program',
            '.local/state/program/known_hosts',
            '.local/state',
            '.local',
            '.LOCAL/State/Program',
            'code/app,.local/state/program',
        ];

        // When - each is asked as a share
        const refused = [];
        for (const folder of asked) {
            const said = await code(sharing(host, folder));
            refused.push([folder, said, await host.made(context, 'dev')]);
        }

        // Then - each is bad-mount, leaves no record, and asks the hypervisor nothing
        expect([refused, technology.asked()]).toStrictEqual([
            asked.map((folder) => [folder, badMount.code, false]),
            [],
        ]);
    });

    test('testAFolderSharedIsToldFromWhatNoMachineSharesByItsDeviceAndNumber', async () => {
        // Given - HOME above the account's home of keys and a program's state, and a link to a program's state
        const technology = new Technology({ name: 'base' });
        const [host, users, files] = await housed(technology, [
            'owner/.ssh',
            'owner/.local/state/program',
            'owner/code',
            'vault/state/program',
            'code/app',
        ]);
        symlinkSync(join(users, 'vault'), join(users, '.local'));
        host.home = async () =>
            await Promise.resolve({ account: join(users, 'owner'), files, path: users });
        const asked = [
            'owner',
            'owner/.ssh',
            'owner/.local/state',
            'owner/.LOCAL/state',
            'vault',
            'vault/state/program',
            'code/app,owner',
        ];

        // When - each is asked as a share, then two folders apart from all of them
        const refused = [];
        for (const folder of asked) {
            const said = await code(sharing(host, folder));
            refused.push([folder, said, await host.made(context, 'dev')]);
        }
        const nothing = technology.asked();
        const apart = await code(host.create(context, ordered(['code/app', 'owner/code'])));

        // Then - each is bad-mount, leaves no record and asks the hypervisor nothing; the two apart are shared
        expect([refused, nothing, apart]).toStrictEqual([
            asked.map((folder) => [folder, badMount.code, false]),
            [],
            '',
        ]);
    });

    test('testOnlyAFolderInsideTheHomeAndOutsideWhatItKeepsIsShared', async () => {
        // Given - every share a home refuses: itself, a climb, a root, keys, the Mac's data, Spwn's, caseless, two tags
        const refused = [
            '.',
            '..',
            '/etc',
            'a/../b',
            'a//b',
            'code/',
            '.ssh',
            '.SSH/keys',
            '.gnupg',
            'library/Keychains',
            '.local',
            '.local/state',
            '.config',
            '.local/share/spwn-next/vms',
            'code/app,other/app',
            'code/app,code/app',
            'a:b',
            'a,,b',
            'my notes',
            ...unshared.flatMap((kept) => [kept, `${kept}/inside`]),
        ];

        // When - each is asked of `machines create`, then three folders of the home
        const said = [];
        for (const mount of refused) {
            const program = new Program({ calls: over(new Fake(), []).calls, name: 'spwn' });
            const [exit, answered, refusal] = await program.told(context, [
                'machines',
                'create',
                'box',
                '--mount',
                mount,
            ]);
            said.push([mount, exit, answered, refusal.startsWith('machine.bad-mount')]);
        }
        const program = new Program({ calls: over(new Fake(), []).calls, name: 'spwn' });
        const [exit, answered] = await program.told(context, [
            'machines',
            'create',
            'box',
            '--mount',
            'code/app,notes,Documents/work',
        ]);

        // Then - each is refused as bad-mount, exit 2, nothing answered; the three are made
        expect([said, exit, answered.includes('"name":"box"')]).toStrictEqual([
            refused.map((mount) => [mount, 2, '', true]),
            0,
            true,
        ]);
    });
});
