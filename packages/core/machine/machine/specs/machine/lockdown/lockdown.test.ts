import { admitting } from '../../../../../engine/device/contract/presented.ts';
import { notMade, rootRefused } from '../../../../../engine/system/contract/errors.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    bridged,
    keyed,
    lockable,
    lockedAgain,
    lockedDown,
    order,
    rooted,
} from '../../../__tests__/machine/lockdown/lockable.ts';
import { another, code, pinned, sudoer } from '../../../__tests__/machine/owned.ts';
import { noMachine, unlocked } from '../../../contract/modes.ts';
import { closed, heard } from '../../../internal/infrastructure/own/closing.ts';
import { writable } from '../../../internal/infrastructure/own/full.ts';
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
        expect(l.host.told('mac-1')).toContain('no longer opens this machine');
        expect([
            first,
            l.handed[0],
            pin,
            behind !== -1 && onto > behind,
            l.ran.slice(before),
            l.technology.where('mac-1'),
        ]).toStrictEqual([lockedDown, true, pinned, true, lockedAgain, 'en0']);
    });

    test('the lockdown: root is handed exactly its fixed list, the print, the key, sign-in by password off, the public password tried and closed, the marker left and read, the same for every machine, nothing of the input in it', async () => {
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

        // Then - root was handed the one list twice, its steps those the lockdown runs and what its disk is asked by
        const list = [...new Set([...lockedDown.slice(0, 4), rooted(writable), ...lockedDown])]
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
        // Given - a guest whose dial drops on the step that changes the password
        const dropped = new Error('the guest connection dropped');
        const l = lockable(async (line) =>
            line === rooted(closed) ? await Promise.reject(dropped) : undefined,
        );
        await l.host.create(context, order);

        // When - it is started
        const started = await code(l.host.start(context, 'mac-1'));

        // Then - unlocked, the print and the key and its login ran, its disk was asked, the pin is kept, and it is never on the network
        expect([started, l.ran, await pinOf(l.host), bridged(l.technology)]).toStrictEqual([
            unlocked.code,
            [...lockedDown.slice(0, 11), rooted(writable)],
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

        // Then - unlocked, saying the password is kept: the print and its flush alone ran, the pin is kept, off the network
        expect([
            started,
            said.includes('password is kept'),
            l.ran,
            await pinOf(l.host),
            bridged(l.technology),
        ]).toStrictEqual([unlocked.code, true, lockedDown.slice(0, 4), pinned, ['', false]]);
    });

    test('testALockdownWhoseKeyLoginFailsKeepsThePassword', async () => {
        // Given - a key put in whose login is refused
        const l = lockable();
        l.host.keys = keyed(l.ran, true);
        await l.host.create(context, order);

        // When - the machine is started
        const started = await code(l.host.start(context, 'mac-1'));

        // Then - unlocked, the password never taken away, and off the network
        expect([started, l.ran.includes(rooted(closed)), bridged(l.technology)]).toStrictEqual([
            unlocked.code,
            false,
            ['', false],
        ]);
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
            lockedAgain.slice(0, 1),
            another,
            ['', false],
        ]);
    });

    test('testALockdownWhoseMarkerIsNotReadStopsTheMachine', async () => {
        // Given - a guest whose marker is not read back
        const unread = await Promise.resolve({ exit: 1, output: '' });
        const l = lockable(async (line) => (line.includes('/bin/test') ? unread : undefined));
        await l.host.create(context, order);

        // When - it is started
        const started = await code(l.host.start(context, 'mac-1'));

        // Then - unlocked, and never on the network
        expect([started, bridged(l.technology)]).toStrictEqual([unlocked.code, ['', false]]);
    });

    test.each([
        [
            'the public password still opens after it was changed',
            closed,
            3,
            'still opens with the public password of its image',
        ],
        [
            'cannot say whether the public password opens it',
            closed,
            2,
            'nothing says that the public password of its image is refused',
        ],
        [
            'has its account held locked by macOS after wrong passwords',
            closed,
            4,
            'macOS holds its user admin locked for some minutes after wrong passwords, so nothing says that the public password of its image is refused: start it again in five minutes',
        ],
        [
            'cannot say whether it signs admin in by itself',
            closed,
            5,
            'its password was left as it was',
        ],
        [
            'still takes passwords in its sshd',
            heard,
            3,
            'read back that its sshd takes no password answered exit 3',
        ],
    ])(
        'a guest that %s is said plainly, never marked and never on the network',
        async (_what, step, exit, why) => {
            // Given - a guest whose marker of an earlier Spwn is there, and that answers one step so, always
            const l = lockable(
                async (line) =>
                    await Promise.resolve(line === rooted(step) ? { exit, output: '' } : undefined),
            );
            await l.host.create(context, order);

            // When - it is started
            let said = '';
            const started = await code(
                l.host.start(context, 'mac-1').catch((error: unknown) => {
                    said = String(error);
                    throw error;
                }),
            );

            // Then - unlocked, in words that say what is open; no marker left nor read, off the network
            expect([
                started,
                said.includes(why),
                l.ran.some((line) => line.includes('/var/db/spwn/locked')),
                bridged(l.technology),
            ]).toStrictEqual([unlocked.code, true, false, ['', false]]);
        },
    );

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
        const kept = { id: 'mac-1', image: 'macos', made: '', name: 'mac-1', system: '' };
        const locking = lockdown(l.host, await l.host.open(context), kept);
        const said = await code(locking.lock(context, 'mac-1', '192.168.64.5'));

        // Then - root was told no record holds it, and refused as not made; nothing ran
        expect([said, l.handed, l.ran]).toStrictEqual([notMade.code, [false], []]);
    });
});
