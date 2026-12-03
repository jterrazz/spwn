import { mkdirSync, renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

import type { Files } from '../../../../../engine/system/contract/files.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/specs/hypervisor/__setup__/technology.adapter.ts';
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
    name: 'dev',
    size: { cpus: 0, disk: 0, memory: 0 },
});

// value: the door of a home as a proof reads it, except that it reads one folder as another folder from its nth read
// on, as a folder swapped between the read before a boot and the hypervisor's own opening of its path reads once the
// run started.
function swapped(files: Files, folder: string, from: { at: number }): Files {
    let reads = 0;
    return new Proxy(files, {
        get(target, key) {
            if (key === 'identity') {
                return async (asked: typeof context, name: string) => {
                    const read = await target.identity(asked, name);
                    if (name !== folder) {
                        return read;
                    }
                    reads += 1;
                    return reads >= from.at ? { ...read, dev: read.dev + 1n } : read;
                };
            }
            const found: unknown = Reflect.get(target, key);
            return typeof found === 'function' ? found.bind(target) : found;
        },
    });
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

afterAll(cleaned);

describe('mount', () => {
    test('testAFolderSwappedBetweenItsReadAndTheBootStopsTheMachine', async () => {
        // Given - a machine sharing a folder its home's door reads as another from its third read on
        const technology = new Technology({ name: 'base' });
        const [host, at, files] = await housed(technology, ['code/app']);
        const from = { at: 3 };
        host.home = async () =>
            await Promise.resolve({ account: '', files: swapped(files, 'code/app', from), path: at });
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
            boot >= 0 && asked.slice(boot).includes('stop dev'),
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

        // When - it is started, two others are asked a folder not there and a link, then it is restarted once its
        // folder was swapped for a link
        await host.start(context, 'dev');
        const booted = technology.asked().includes(
            `boot dev share ${at}/code/app app share ${at}/notes notes`,
        );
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

        // Then - the record holds both folders, each shared by its path under its last name; a folder not there and a
        // link are refused and leave no record; the link at the start boots nothing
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
            let said = '';
            try {
                await host.create(context, ordered(mounts(folder, unshared)));
            } catch (error) {
                said = await code(Promise.reject(error));
            }
            refused.push([folder, said, await host.made(context, 'dev')]);
        }

        // Then - each is bad-mount, leaves no record, and asks the hypervisor nothing
        expect([refused, technology.asked()]).toStrictEqual([
            asked.map((folder) => [folder, badMount.code, false]),
            [],
        ]);
    });

    test('testAFolderSharedIsToldFromWhatNoMachineSharesByItsDeviceAndNumber', async () => {
        // Given - HOME above the account's own home, which keeps keys and a program's state, and a link of the home
        // to a folder that holds a program's state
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
            let said = '';
            try {
                await host.create(context, ordered(mounts(folder, unshared)));
            } catch (error) {
                said = await code(Promise.reject(error));
            }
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
        // Given - every share a home refuses: itself, a path that climbs or starts at the root, a folder of keys, of
        // the Mac's own data or of a Spwn's tree, one above them, caseless, two of one last name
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
