import { progressingOn } from '../../../../../kernel/call/progress.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Ran } from '../../../../hypervisor/contract/hypervisor.ts';
import { code, keep, owned } from '../../../__tests__/machine/owned.ts';
import { smallDisk } from '../../../contract/modes.ts';
import { macDisk } from '../../../internal/domain/machine.ts';
import type { Order } from '../../../internal/domain/machine.ts';

const context = background();

// value: what a guest answers through its dial when it is stopped: its poweroff line, then the question of whether it
// is going down. A dial dropped is a throw; going says the guest ends its run itself once it answered.
type Dial = {
    readonly down?: Ran;
    readonly dropDown?: boolean;
    readonly dropPoweroff?: boolean;
    readonly going?: boolean;
    readonly poweroff?: Ran;
};

const answered: Ran = { exit: 0, output: '' };

// value: a running machine of that system, the engine's own, whose guest answers its dial as told, stopped: whether
// the hypervisor stopped it hard, the lines it was sent, and where it runs after.
async function dialed(
    system: string,
    said: Dial,
): Promise<readonly [boolean, readonly string[], string]> {
    const technology = new Technology({ name: 'dev', running: true });
    const sent: string[] = [];
    technology.inside = async (name, command) => {
        const line = command.join(' ');
        sent.push(line);
        if (line.includes('is-system-running')) {
            if (said.going === true) {
                queueMicrotask(() => {
                    technology.halt(name);
                });
            }
            if (said.dropDown === true) {
                throw new Error('the dial dropped');
            }
            return await Promise.resolve(said.down ?? answered);
        }
        if (said.going === true && (said.poweroff?.exit ?? 0) === 0) {
            technology.halt(name);
        }
        if (said.dropPoweroff === true) {
            throw new Error('the dial dropped');
        }
        return await Promise.resolve(said.poweroff ?? answered);
    };
    const shelf = inProcess();
    keep(shelf, 'dev', system);
    await owned(technology, shelf).stop(context, 'dev');
    return [technology.asked().includes('stop dev'), sent, technology.where('dev')];
}

const ordered = (name: string, image: string, disk: number, ephemeral = false): Order => ({
    id: name,
    ephemeral,
    image,
    mounts: [],
    name,
    network: 'nat',
    size: { cpus: 0, disk, memory: 0 },
});

async function lowSpace(): Promise<void> {
    // Given - a guest request that would leave too little free space
    const technology = new Technology({ disk: 50, name: 'noble' });
    const shelf = inProcess();
    const host = owned(technology, shelf, async () => await Promise.resolve('14%'));

    // When - ask the host to create the guest
    const failure = await code(host.create(context, ordered('small', 'noble', 50)));
    const fleet = await host.machines(context);

    // Then - neither a guest nor a claim on its name survives the refusal
    expect([failure, fleet]).toStrictEqual(['machine.low-space', []]);
    await expect(shelf.all(context)).resolves.toStrictEqual([]);
}

describe('ending', () => {
    test.each([true, false])(
        'a hard stop is a distinct step and never follows cancellation (%s)',
        async (cancelled) => {
            // Given - the guest refuses its shutdown
            const technology = new Technology({ name: 'dev', running: true });
            const shelf = inProcess();
            keep(shelf, 'dev', 'macos');
            const [asked, cancel] = withCancel(context);
            const steps: string[] = [];
            technology.inside = async () => {
                if (cancelled) {
                    cancel();
                }
                return await Promise.resolve({ exit: 1, output: '' });
            };

            // When - the host tries to stop it
            const stop = owned(technology, shelf).stop(
                progressingOn(asked, {
                    step: (name) => {
                        steps.push(name);
                    },
                    measure: () => undefined,
                }),
                'dev',
            );
            const failed = await stop.then(() => false).catch(() => true);

            // Then - the last published boundary matches the last dispatched operation
            expect([failed, steps, technology.where('dev')]).toStrictEqual(
                cancelled
                    ? [true, ['request shutdown dev'], 'behind']
                    : [false, ['request shutdown dev', 'force stop dev'], ''],
            );
        },
    );

    test('a refused disk leaves no guest or claim', lowSpace);

    test.each(
        (
            [
                [
                    "a macOS machine is powered off by macOS's own shutdown",
                    'macos',
                    { going: true },
                    false,
                    1,
                ],
                ['a Linux machine is powered off by systemd', 'linux', { going: true }, false, 1],
                [
                    'a poweroff the guest refuses goes straight to the hard stop',
                    'macos',
                    { poweroff: { exit: 1, output: '' } },
                    true,
                    1,
                ],
                [
                    'a Linux guest that refuses and is not going down goes to the hard stop',
                    'linux',
                    { down: { exit: 1, output: '' }, poweroff: { exit: 1, output: '' } },
                    true,
                    2,
                ],
                [
                    'a dial that drops after a refused line goes to the hard stop',
                    'linux',
                    { dropPoweroff: true, poweroff: { exit: 1, output: 'Failed to power off' } },
                    true,
                    1,
                ],
                [
                    'a dial that drops before any answer goes to the hard stop',
                    'linux',
                    { dropPoweroff: true },
                    true,
                    1,
                ],
                [
                    'a Linux guest already going down that refuses its poweroff is left to its own shutdown',
                    'linux',
                    { going: true, poweroff: { exit: 1, output: '' } },
                    false,
                    2,
                ],
                [
                    'a Linux guest that refuses then drops the dial is left to its own shutdown',
                    'linux',
                    { dropDown: true, going: true, poweroff: { exit: 1, output: '' } },
                    false,
                    2,
                ],
                [
                    'a guest that took its poweroff and outlives its grace is stopped hard',
                    'linux',
                    {},
                    true,
                    1,
                ],
            ] as const
        ).map(([name, ...rest]) => [name, rest] as const),
    )(
        'testAMachineIsStoppedByItsOwnShutdownBeforeTheHardStop: %s',
        async (_, [system, said, hard, lines]) => {
            // Given - a running machine of the engine's own whose guest answers its dial as the case says

            // When - it is stopped
            const [stoppedHard, sent, where] = await dialed(system, said);

            // Then - the hard stop only when the case asks it, the lines counted, its poweroff first, and it is down
            expect([stoppedHard, sent.length, sent[0]?.includes('shutdown'), where]).toStrictEqual([
                hard,
                lines,
                system === 'macos',
                '',
            ]);
        },
    );

    test('testAGuestWithNoRecordOfSpwnsMakingIsHandedNoRoot', async () => {
        // Given - a running guest no record says Spwn made
        const technology = new Technology({ name: 'dev', running: true });
        const sent: string[] = [];
        technology.inside = async (_name, command) => {
            sent.push(command.join(' '));
            return await Promise.resolve(answered);
        };

        // When - it is stopped
        await owned(technology, inProcess()).stop(context, 'dev');

        // Then - no line was sent, and the stop was the hypervisor's own
        expect([sent, technology.asked().includes('stop dev')]).toStrictEqual([[], true]);
    });

    test('testADiskIsShownAndNeverShrinks', async () => {
        // Given - a Linux image of 50G and a macOS image of 100G
        const technology = new Technology(
            { disk: 50, name: 'noble' },
            { disk: 100, name: 'sequoia' },
        ).mac('sequoia');
        const host = owned(technology, inProcess());

        // When - a disk under its image's and a macOS disk under 256G are asked, then two machines are made
        const refused = [
            await code(host.create(context, ordered('small', 'noble', 20))),
            await code(host.create(context, ordered('mac', 'sequoia', 200))),
        ];
        await host.create(context, ordered('build', 'sequoia', 0));
        await host.create(context, ordered('tmp', 'noble', 80, true));
        const fleet = await host.machines(context);
        const laid = await technology.guests();
        const guests = laid.map((guest) => guest.name);

        // Then - both are refused and leave no guest; the macOS machine is given 256G, the throwaway its 80G
        expect([refused, fleet, guests]).toStrictEqual([
            [smallDisk.code, smallDisk.code],
            [
                {
                    disk: macDisk,
                    ephemeral: false,
                    id: 'build',
                    name: 'build',
                    state: 'stopped',
                    system: 'macos',
                },
                {
                    disk: 80,
                    ephemeral: true,
                    id: 'tmp',
                    name: 'tmp',
                    state: 'stopped',
                    system: 'linux',
                },
            ],
            ['build', 'noble', 'sequoia', 'tmp'],
        ]);
    });

    test('testAGuestMadeByHandOntoANameADeleteLeftIsNoMachine', async () => {
        // Given - a machine made, then deleted
        const technology = new Technology({ disk: 50, name: 'noble' });
        const host = owned(technology, inProcess());
        await host.create(context, ordered('dev', 'noble', 0));
        await host.delete(context, 'dev');

        // When - a guest is made by hand under its name
        await technology.create(context, 'dev', 'noble');

        // Then - it is no machine, and not Spwn's
        expect([await host.machines(context), await host.made(context, 'dev')]).toStrictEqual([
            [],
            false,
        ]);
    });
});
