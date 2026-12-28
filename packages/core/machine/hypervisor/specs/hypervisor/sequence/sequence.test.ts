import { background } from '../../../../../kernel/confirmation/context.ts';
import { bootCases, code, technologyCases } from '../../../__tests__/environment/contract.ts';
import { Technology } from '../../../__tests__/environment/technology.adapter.ts';
import { Lockdown } from '../../../__tests__/hypervisor/lockdown.adapter.ts';
import type { Outcome } from '../../../__tests__/hypervisor/lockdown.adapter.ts';
import { over } from '../../../composition.ts';
import type { Share, Start } from '../../../contract/hypervisor.ts';
import {
    unaddressed,
    unbridged,
    unguarded,
    unlocked,
    unpinned,
    unshared,
    unstopped,
} from '../../../contract/modes.ts';
import { Proof, proved } from '../../../internal/domain/proof.ts';

const context = background();

// value: a stopped guest that leases 192.168.64.5 behind the Mac and 10.0.0.5 on the network.
function macOS(): Technology {
    return new Technology({ name: 'dev' })
        .leases('dev', 'behind', '192.168.64.5')
        .leases('dev', 'bridged', '10.0.0.5');
}

// value: a start onto the network, with the lockdown and the folders given.
function onNetwork(lockdown: Lockdown | undefined, shares: readonly Share[] = []): Start {
    return { lockdown, network: 'bridged', shares };
}

// value: a start behind the Mac, with the lockdown and the folders given.
function behindTheMac(lockdown: Lockdown | undefined, shares: readonly Share[] = []): Start {
    return { lockdown, network: 'behind', shares };
}

// value: a start onto the network with a lockdown that locks.
const locking = onNetwork(new Lockdown());

const fake = [technologyCases, bootCases].flatMap((half) =>
    half(async (...guests) => await Promise.resolve(new Technology(...guests))).map(
        (one) => [one.name, one] as const,
    ),
);

describe('sequence', () => {
    test.each(fake)('testTheFakeKeepsTheContractOfTheTechnology: %s', async (_, one) => {
        // Given - a technology held in memory, laid with the guests the case names

        // When - the case acts on it and reads what it holds
        const [got, want] = await one.run();

        // Then - it answers what every adapter of the technology must
        expect(got).toStrictEqual(want);
    });

    test('testACommandThatFailsInARunningGuestIsAnAnswerWithItsStatus', async () => {
        // Given - a running guest whose command `false` says no and ends with 3
        const technology = new Technology({ name: 'dev', running: true }).answers('false', {
            exit: 3,
            output: 'no\n',
        });

        // When - the command runs in it
        const ran = await over(technology).exec(context, 'dev', ['false']);

        // Then - its output and its status are the answer
        expect(ran).toStrictEqual({ exit: 3, output: 'no\n' });
    });

    test('testAStartOntoTheNetworkBootsBehindTheMacLocksStopsThenBootsBridged', async () => {
        // Given - a stopped guest and a lockdown that locks
        const technology = macOS();
        const lockdown = new Lockdown();

        // When - it is started onto the network
        await over(technology).start(context, 'dev', onNetwork(lockdown));

        // Then - it booted behind the Mac, was locked there once, stopped, then booted bridged onto en0
        expect([technology.asked(), lockdown.asked(), technology.where('dev')]).toStrictEqual([
            ['boot dev', 'address dev behind', 'stop dev', 'onto dev en0'],
            ['dev at 192.168.64.5'],
            'en0',
        ]);
    });

    test.each([
        ['cut', 'cut'],
        ['no marker read', 'unmarked'],
    ] as const)(
        'testALockdownCutBeforeItLockedNeverBootsBridgedAndIsStopped: %s',
        async (_, ends: Outcome) => {
            // Given - a stopped guest and a lockdown that ends without its marker
            const technology = macOS();
            const asked = onNetwork(new Lockdown(ends));

            // When - it is started onto the network
            const said = await code(over(technology).start(context, 'dev', asked));

            // Then - it is refused unlocked, stopped, and never booted bridged
            expect([said, technology.asked(), technology.where('dev')]).toStrictEqual([
                unlocked.code,
                ['boot dev', 'address dev behind', 'stop dev'],
                '',
            ]);
        },
    );

    test('testAnUnlockedGuestWithNoAddressIsStoppedAndSaysWhy', async () => {
        // Given - a stopped guest that leases no address, and a lockdown
        const technology = new Technology({ name: 'dev' });
        const lockdown = new Lockdown();

        // When - it is started onto the network
        const said = await code(over(technology).start(context, 'dev', onNetwork(lockdown)));

        // Then - it is refused unaddressed and stopped, and no lockdown ran
        expect([said, technology.asked(), lockdown.asked(), technology.where('dev')]).toStrictEqual(
            [unaddressed.code, ['boot dev', 'address dev behind', 'stop dev'], [], ''],
        );
    });

    test('testEveryStartOntoTheNetworkRunsBehindTheMacFirst', async () => {
        // Given - a stopped guest, a lockdown, and one hypervisor over them
        const technology = macOS();
        const lockdown = new Lockdown();
        const machines = over(technology);

        // When - it is started onto the network and stopped, twice
        await machines.start(context, 'dev', onNetwork(lockdown));
        await machines.stop(context, 'dev');
        await machines.start(context, 'dev', onNetwork(lockdown));
        await machines.stop(context, 'dev');

        // Then - each start ran behind the Mac first
        const once = ['boot dev', 'address dev behind', 'stop dev', 'onto dev en0', 'stop dev'];
        expect(technology.asked()).toStrictEqual([...once, ...once]);
    });

    test('testABridgedStartWithNoDefaultInterfaceIsRefusedAndBootsNothing', async () => {
        // Given - a Mac with no default interface
        const technology = macOS().onto('');

        // When - a guest is started onto the network
        const said = await code(over(technology).start(context, 'dev', locking));

        // Then - it is refused unbridged, and nothing was asked of the technology
        expect([said, technology.asked()]).toStrictEqual([unbridged.code, []]);
    });

    test('testAStartOntoTheNetworkWithNoLockdownIsRefusedAndBootsNothing', async () => {
        // Given - a stopped guest
        const technology = macOS();

        // When - it is started onto the network with no lockdown
        const said = await code(over(technology).start(context, 'dev', onNetwork(undefined)));

        // Then - it is refused unguarded, and nothing was asked of the technology
        expect([said, technology.asked()]).toStrictEqual([unguarded.code, []]);
    });

    test('testAStartBehindTheMacBootsAtOnceAndRunsNoLockdown', async () => {
        // Given - a stopped guest, and a lockdown it is never handed
        const technology = macOS();
        const lockdown = new Lockdown();

        // When - it is started behind the Mac with no lockdown
        await over(technology).start(context, 'dev', behindTheMac(undefined));

        // Then - it booted at once, behind the Mac, and no lockdown ran
        expect([technology.asked(), lockdown.asked(), technology.where('dev')]).toStrictEqual([
            ['boot dev'],
            [],
            'behind',
        ]);
    });

    test('testAStopTheHypervisorRefusesIsNeverSaidDone', async () => {
        // Given - a running guest whose every stop leaves it running
        const technology = new Technology({ name: 'dev', running: true }).unstoppable('dev');

        // When - it is stopped
        const said = await code(over(technology).stop(context, 'dev'));

        // Then - it is refused unstopped after three asks, and still runs
        expect([said, technology.asked(), technology.where('dev')]).toStrictEqual([
            unstopped.code,
            ['stop dev', 'stop dev', 'stop dev'],
            'behind',
        ]);
    });

    test('testAGuestThatCannotBeStoppedAfterItsLockdownIsNeverBootedBridged', async () => {
        // Given - a guest that cannot be stopped
        const technology = macOS().unstoppable('dev');

        // When - it is started onto the network
        const said = await code(over(technology).start(context, 'dev', locking));

        // Then - it is refused unstopped, and never booted bridged
        expect([said, technology.asked()]).toStrictEqual([
            unstopped.code,
            ['boot dev', 'address dev behind', 'stop dev', 'stop dev', 'stop dev'],
        ]);
    });

    test.each([
        ['read again locked down', 'locks'],
        ['not read', 'unmarked'],
        ['cut', 'cut'],
    ] as const)(
        'testAnEngineKilledBetweenTheTwoBootsLeavesNoBridgedRun: %s',
        async (_, ends: Outcome) => {
            // Given - a guest left running behind the Mac by an engine killed between the two boots
            const technology = macOS();
            await technology.boot(context, 'dev', []);

            // When - the next engine opens, the guest asked onto the network
            const stopped = await over(technology).opened(context, ['dev'], new Lockdown(ends));

            // Then - nothing is booted onto the network; a guest read locked down is kept, any other stopped with its cause
            expect(technology.asked()).not.toContain('onto dev en0');
            expect(
                ends === 'locks'
                    ? [stopped, technology.where('dev')]
                    : [stopped.map((one) => [one.name, one.cause !== '']), technology.where('dev')],
            ).toStrictEqual(ends === 'locks' ? [[], 'behind'] : [[['dev', true]], '']);
        },
    );

    test('testAnEngineThatOpensLeavesAGuestBehindTheMacAsItFindsIt', async () => {
        // Given - a guest running behind the Mac, not asked onto the network
        const technology = macOS();
        await technology.boot(context, 'dev', []);

        // When - an engine opens, with a lockdown that would cut
        const stopped = await over(technology).opened(context, [], new Lockdown('cut'));

        // Then - the guest is left running behind the Mac
        expect([stopped, technology.where('dev')]).toStrictEqual([[], 'behind']);
    });

    test('testAProofOfLockdownHasNoFieldABookCouldHold', () => {
        // Given - a proof a marker read gives
        const proof = proved('dev', 1, { read: true });

        // When - it is described, and a description is read back
        const described = JSON.stringify(proof);
        const read: unknown = JSON.parse('{"guest":"dev","run":1}');

        // Then - it holds no field, says nothing, nothing read back is a proof, and a marker not read gives none
        expect([
            proof === undefined,
            Object.getOwnPropertyNames(proof),
            described,
            read instanceof Proof,
            proved('dev', 1, { read: false }),
            proof?.of('dev', 1),
        ]).toStrictEqual([false, [], '{}', false, undefined, true]);
    });

    test('testAStartSharesEachFolderUnderItsOwnTag', async () => {
        // Given - a stopped guest and two folders, one only read
        const technology = new Technology({ name: 'dev' });
        const shares: Share[] = [
            { folder: '/srv/src', readOnly: false, tag: 'spwn-1' },
            { folder: '/srv/refs', readOnly: true, tag: 'spwn-2' },
        ];

        // When - it is started behind the Mac with them
        await over(technology).start(context, 'dev', behindTheMac(undefined, shares));

        // Then - each is shared under its own tag, the one only read marked so
        expect(technology.asked()).toStrictEqual([
            'boot dev share /srv/src spwn-1 share /srv/refs spwn-2 ro',
        ]);
    });

    test('testAGuestNotYetReadLockedDownIsHandedNoFolder', async () => {
        // Given - a stopped guest and a folder to share
        const technology = macOS();

        // When - it is started onto the network with the folder
        const shares = [{ folder: '/srv/src', readOnly: false, tag: 'spwn-1' }];
        await over(technology).start(context, 'dev', onNetwork(new Lockdown(), shares));

        // Then - the run behind the Mac had no folder; the run onto the network had it
        expect(technology.asked()).toStrictEqual([
            'boot dev',
            'address dev behind',
            'stop dev',
            'onto dev en0 share /srv/src spwn-1',
        ]);
    });

    test.each([
        { folder: 'src', readOnly: false, tag: 'spwn-1' },
        { folder: '/', readOnly: false, tag: 'spwn-1' },
        { folder: '/srv/../srv/src', readOnly: false, tag: 'spwn-1' },
        { folder: '/srv/src/', readOnly: false, tag: 'spwn-1' },
        { folder: '/srv//src', readOnly: false, tag: 'spwn-1' },
        { folder: '/srv/a:ro', readOnly: false, tag: 'spwn-1' },
        { folder: '/srv/a,tag=x', readOnly: false, tag: 'spwn-1' },
        { folder: '/srv/a\nb', readOnly: false, tag: 'spwn-1' },
        { folder: '/srv/src', readOnly: false, tag: 'spwn 1' },
        { folder: '/srv/src', readOnly: false, tag: '' },
    ])('testAShareTheHypervisorCouldMisreadIsRefusedBeforeAnyBoot: %o', async (share) => {
        // Given - a stopped guest
        const technology = new Technology({ name: 'dev' });

        // When - it is started behind the Mac with a share `tart` could misread
        const said = await code(
            over(technology).start(context, 'dev', behindTheMac(undefined, [share])),
        );

        // Then - it is refused unshared, and nothing boots
        expect([said, technology.asked()]).toStrictEqual([unshared.code, []]);
    });

    test('testAnImageIsFetchedByItsDigestAlone', async () => {
        // Given - a registry holding an image under its digest and under a tag
        const source =
            'ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd';
        const technology = new Technology()
            .registry(source, 'macos')
            .registry('ghcr.io/cirruslabs/macos-tahoe-base:latest', 'macos');
        const machines = over(technology);

        // When - it is fetched by its tag, then by its digest
        const byTag = await code(
            machines.fetch(context, 'macos', 'ghcr.io/cirruslabs/macos-tahoe-base:latest'),
        );
        const askedByTag = technology.asked();
        const made = await machines.fetch(context, 'macos', source);

        // Then - the tag is refused before the technology is asked; the digest makes a guest running macOS
        expect([byTag, askedByTag, made, technology.asked()]).toStrictEqual([
            unpinned.code,
            [],
            { system: 'macos' },
            [`fetch macos ${source}`],
        ]);
    });

    test('testTheConsoleIsItsLastMeaningfulLinesThenTheHypervisorsOwn', async () => {
        // Given - a guest that wrote escapes, carriage returns and blank lines, and what its hypervisor said
        const esc = '\u001B';
        const written = `[    0.000000] Booting Linux\r\n\n${esc}[0;32m  OK  ${esc}[0m Started k3s.service.\r\n${esc}[?25h\n[ 4127.6] k3s.service: Main process exited\n[ 4131.0] Reached target Power-Off.\n`;
        const technology = new Technology({ name: 'dev' }).wrote(
            'dev',
            written,
            '\nError: The virtual machine stopped unexpectedly.\n',
        );
        const machines = over(technology);

        // When - the console of a guest that never ran, the last two lines of each, and all of it are read
        const never = await machines.console(context, 'lab', 40);
        const last = await machines.console(context, 'dev', 2);
        const all = await machines.console(context, 'dev', 0);

        // Then - none, the last two of each, and five lines, the words alone
        expect([never, last, all.length, all[1]]).toStrictEqual([
            [],
            [
                '[ 4127.6] k3s.service: Main process exited',
                '[ 4131.0] Reached target Power-Off.',
                'Error: The virtual machine stopped unexpectedly.',
            ],
            5,
            '  OK   Started k3s.service.',
        ]);
    });
});
