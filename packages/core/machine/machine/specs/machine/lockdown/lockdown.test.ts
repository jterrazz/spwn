import { admitting } from '../../../../../engine/device/contract/presented.ts';
import { notMade, rootRefused } from '../../../../../engine/system/contract/errors.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import {
    bridged,
    keyed,
    lockable,
    lockedDown,
    order,
} from '../../../__tests__/machine/lockdown/lockable.ts';
import { another, code, keep, owned, pinned, sudoer } from '../../../__tests__/machine/owned.ts';
import { noMachine, unlocked } from '../../../contract/modes.ts';
import type { Host } from '../../../internal/infrastructure/own/host.ts';
import { lockdown } from '../../../internal/infrastructure/own/lockdown.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';

const context = background();

async function pinOf(host: Host): Promise<string | undefined> {
    const [kept] = await host.book.get(context, 'mac-1');
    return kept?.host_key;
}

describe('lockdown', () => {
    test('testTheFirstLockdownOfAMacOSMachinePinsItsKeyThenPutsItOnTheNetwork', async () => {
        // Given - a machine made from an image that declares a lockdown
        const l = lockable();
        await l.host.create(context, order);

        // When - it is started, stopped and started again
        await l.host.start(context, 'mac-1');
        const first = [...l.ran];
        const asked = l.technology.asked();
        const pin = await pinOf(l.host);
        await l.host.stop(context, 'mac-1');
        const before = l.ran.length;
        await l.host.start(context, 'mac-1');

        // Then - each start runs the lockdown as root, handed its record, pins the key, then boots onto the network
        const behind = asked.indexOf('boot mac-1');
        const onto = asked.indexOf('onto mac-1 en0');
        expect([
            first,
            l.handed[0],
            pin,
            behind !== -1 && onto > behind,
            l.ran.slice(before),
            l.technology.where('mac-1'),
        ]).toStrictEqual([lockedDown, true, pinned, true, lockedDown, 'en0']);
    });

    test('the lockdown: root is handed exactly its fixed list, the print, the key, the password, the marker made, left and read, the same for every machine, nothing of the input in it', async () => {
        // Given - two machines made from the image that declares a lockdown, and a port of root that keeps each list
        const l = lockable();
        const lists: string[][] = [];
        l.host.root = (name, spwns, run) => {
            const port = sudoer(name, spwns, run);
            return {
                authorize: async (asked, steps) => {
                    lists.push(
                        steps.map((step) =>
                            [step.command.program, ...(step.command.args ?? [])].join(' '),
                        ),
                    );
                    return await port.authorize(asked, steps);
                },
            };
        };
        await l.host.create(context, order);
        await l.host.create(context, { ...order, id: 'mac-2', name: 'mac-2' });

        // When - each is started
        await l.host.start(context, 'mac-1');
        await l.host.start(context, 'mac-2');

        // Then - root was handed the one list twice, its steps those the lockdown runs
        const list = lockedDown
            .filter((line) => line.startsWith('as-root '))
            .map((line) => line.slice(8));
        expect(lists).toStrictEqual([list, list]);
    });

    test('a paired device that starts a machine whose image declares a lockdown is refused system.root-refused before any step, and the same start on This Mac runs the lockdown', async () => {
        // Given - a machine made from an image that declares a lockdown, and a start a paired Mac asked
        const l = lockable();
        await l.host.create(context, order);
        const far = admitting(context, {
            channels: [],
            fingerprint: 'SHA256:paired',
            name: 'mini',
            paired: '',
        });
        const before = l.technology.asked().length;

        // When - the paired Mac starts it, then This Mac does
        const refused = await code(l.host.start(far, 'mac-1'));
        const between = [[...l.ran], [...l.handed], l.technology.asked().slice(before)];
        await l.host.start(context, 'mac-1');

        // Then - refused with nothing run, root never handed, the hypervisor asked nothing; This Mac's start locked it
        expect([refused, between, l.ran]).toStrictEqual([
            rootRefused.code,
            [[], [], []],
            lockedDown,
        ]);
    });

    test('testALockdownDroppedAfterItsPrintKeepsThePinAndStopsTheMachine', async () => {
        // Given - a guest whose dial drops on the step that takes the password away
        const l = lockable(async (line) => {
            if (line.includes('dscl')) {
                throw new Error('the guest connection dropped');
            }
            return await Promise.resolve({ exit: 0, output: '' });
        });
        await l.host.create(context, order);

        // When - it is started
        const started = await code(l.host.start(context, 'mac-1'));

        // Then - unlocked, the print and the key and its login ran, the pin is kept, and it is never on the network
        expect([started, l.ran, await pinOf(l.host), bridged(l.technology)]).toStrictEqual([
            unlocked.code,
            lockedDown.slice(0, 4),
            pinned,
            ['', false],
        ]);
    });

    test('testALockdownWithNoKeyRefusesAndLeavesThePasswordInPlace', async () => {
        // Given - a Mac with no key to put in for admin
        const l = lockable();
        l.host.keys = undefined;
        await l.host.create(context, order);

        // When - the machine is started
        let said = '';
        const started = await code(
            l.host.start(context, 'mac-1').catch((error: unknown) => {
                said = String(error);
                throw error;
            }),
        );

        // Then - unlocked, saying the password is kept: the print alone ran, the pin is kept, off the network
        expect([
            started,
            said.includes('password is kept'),
            l.ran,
            await pinOf(l.host),
            bridged(l.technology),
        ]).toStrictEqual([unlocked.code, true, lockedDown.slice(0, 1), pinned, ['', false]]);
    });

    test('testALockdownWhoseKeyLoginFailsKeepsThePassword', async () => {
        // Given - a key put in whose login is refused
        const l = lockable();
        l.host.keys = keyed(l.ran, true);
        await l.host.create(context, order);

        // When - the machine is started
        const started = await code(l.host.start(context, 'mac-1'));

        // Then - unlocked, the password never taken away, and off the network
        expect([
            started,
            l.ran.some((line) => line.includes('dscl')),
            bridged(l.technology),
        ]).toStrictEqual([unlocked.code, false, ['', false]]);
    });

    test('testAMachineAnsweringAnotherHostKeyIsStoppedAndThePinKept', async () => {
        // Given - a machine whose record pins another key than the one its guest prints
        const l = lockable();
        await l.host.create(context, order);
        await l.host.book.amend(context, 'mac-1', (kept) =>
            written({
                ...(kept ?? { id: '', image: '', made: '', name: '', system: '' }),
                host_key: another,
            }),
        );

        // When - it is started
        const started = await code(l.host.start(context, 'mac-1'));

        // Then - unlocked at once, the print alone ran, the first pin kept, off the network
        expect([started, l.ran, await pinOf(l.host), bridged(l.technology)]).toStrictEqual([
            unlocked.code,
            lockedDown.slice(0, 1),
            another,
            ['', false],
        ]);
    });

    test('testALockdownWhoseMarkerIsNotReadStopsTheMachine', async () => {
        // Given - a guest whose marker is not read back
        const l = lockable(
            async (line) =>
                await Promise.resolve({ exit: line.includes('/bin/test') ? 1 : 0, output: '' }),
        );
        await l.host.create(context, order);

        // When - it is started
        const started = await code(l.host.start(context, 'mac-1'));

        // Then - unlocked, and never on the network
        expect([started, bridged(l.technology)]).toStrictEqual([unlocked.code, ['', false]]);
    });

    test('testAGuestWithNoRecordIsNeverLockedDown', async () => {
        // Given - a guest made by hand from the image that declares a lockdown
        const l = lockable();
        await l.technology.create(context, 'mac-1', 'macos');
        const before = l.technology.asked().length;

        // When - it is started
        const started = await code(l.host.start(context, 'mac-1'));

        // Then - no machine: the hypervisor was asked nothing, nothing ran, root was never handed
        expect([started, l.technology.asked().slice(before), l.ran, l.handed]).toStrictEqual([
            noMachine.code,
            [],
            [],
            [],
        ]);
    });

    test("a lockdown asked of a guest with no record tells root it is not Spwn's, and nothing runs in it", async () => {
        // Given - a guest made by hand from the image that declares a lockdown
        const l = lockable();
        await l.technology.create(context, 'mac-1', 'macos');

        // When - its lockdown is asked directly, over the hypervisor's own opening
        const locking = lockdown(l.host, await l.host.open(context));
        const said = await code(locking.lock(context, 'mac-1', '192.168.64.5'));

        // Then - root was told no record holds it, and refused as not made; nothing ran
        expect([said, l.handed, l.ran]).toStrictEqual([notMade.code, [false], []]);
    });

    test('testTheOwnLoginOfAGuestAnImageIsMadeFromIsLocked', async () => {
        // Given - two build guests Spwn made, Linux and macOS, and one made by hand, all running
        let exit = 0;
        const ran: string[] = [];
        const technology = new Technology(
            { name: 'build-dev', running: true },
            { name: 'byhand', running: true },
            { name: 'build-mac', running: true },
        );
        technology.inside = async (_name, command) => {
            ran.push(command.join(' '));
            return await Promise.resolve({ exit, output: '' });
        };
        const shelf = inProcess();
        keep(shelf, 'build-dev', 'linux');
        keep(shelf, 'build-mac', 'macos');
        const host = owned(technology, shelf);

        // When - each is sealed, then the Linux one again with a lock that answers exit 1
        const sealed = [
            await code(host.seal(context, 'build-dev', 'linux')),
            [...ran],
            await code(host.seal(context, 'byhand', 'linux')),
            await code(host.seal(context, 'build-mac', 'macos')),
            ran.length,
        ];
        exit = 1;
        const failing = await code(host.seal(context, 'build-dev', 'linux'));

        // Then - Linux's password locked as root, nothing in a guest made by hand nor a macOS one, a failing lock refused
        expect([sealed, failing === '']).toStrictEqual([
            ['', ['as-root /usr/bin/passwd -l admin'], notMade.code, '', 1],
            false,
        ]);
    });
});
