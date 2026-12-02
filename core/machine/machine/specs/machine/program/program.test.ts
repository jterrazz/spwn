import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { over } from '../../../composition.ts';
import { Machines } from '../../../internal/application/machines.ts';
import { Keeper } from '../../../internal/application/program.ts';
import { macOS, unshared } from '../../../internal/domain/machine.ts';
import { before, hello, programPath, sum, swap } from '../../../internal/domain/program.ts';
import { Host } from '../../__setup__/host.adapter.ts';
import { Guest, Guests, built } from '../__setup__/guest.adapter.ts';

const pin = 'SHA256:Zm9yLXRoZS1ndWVzdC1kZXYtb25seS10aGlzLXByaW50';
const other = 'SHA256:YW5vdGhlci1tYWNoaW5lLWFuc3dlcnMtd2l0aC10aGlz';
const version = '0.2.0';
const older = 'spwn-next 0.1.0\n';

// value: one machine of this Mac, running the system named, made by the engine as made says, its guest answering
// under the print pinned for it, and a keeper of this build's program over them.
function kept(system: string, made: boolean, guest: Guest): [Keeper, Guests] {
    const host = new Host({ name: 'dev', state: 'running', system }, { name: 'off', state: 'stopped', system });
    const guests = new Guests(
        new Map([
            ['dev', pin],
            ['off', pin],
        ]),
        new Map([
            ['dev', guest],
            ['off', guest],
        ]),
    );
    const keeper = new Keeper({
        guests: guests.port(),
        machines: new Machines({ host, pages: [], unshared }),
        made: async () => await Promise.resolve(made),
        program: { bytes: built(version), version },
    });
    return [keeper, guests];
}

// value: the code of the failure a keep threw, empty when it threw none.
async function codeOf(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
    } catch (error) {
        return held(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

function same(one: readonly string[], other: readonly string[]): boolean {
    return one.length === other.length && one.every((word, at) => word === other[at]);
}

const context: Context = background();

describe('program', () => {
    test.each(['linux', macOS])('testAMachineOnAnOlderProgramIsGivenThisBuildsAndKeepsTheOneBefore: %s', async (system) => {
        // Given - a machine of that system whose program is of an older build
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        const [keeper] = kept(system, true, guest);

        // When - its program is kept
        const got = await keeper.keep(context, 'dev');

        // Then - this build's is in its place, the one before kept beside it, summed by its system's program
        expect([got, guest.files(), guest.asked.some((words) => same(words, sum(system)))]).toStrictEqual([
            { machine: 'dev', version, written: true },
            { [before]: older, [programPath]: `spwn-next ${version}\n` },
            true,
        ]);
    });

    test('testAMachineOnThisBuildsProgramIsLeftAsItIs', async () => {
        // Given - a machine whose program answers this build's version
        const guest = new Guest(pin).lay(programPath, built(version));
        const [keeper] = kept('linux', true, guest);

        // When - its program is kept
        const got = await keeper.keep(context, 'dev');

        // Then - it was asked its version alone, and nothing was written
        expect([got.written, guest.asked]).toStrictEqual([false, [hello()]]);
    });

    test.each([
        ['a write cut midway', (guest: Guest) => {
            guest.cut = true;
        }],
        ['a sum of other bytes', (guest: Guest) => {
            guest.lies = true;
        }],
    ])('testACopyWhoseSumDiffersIsTakenAwayAndReplacesNothing: %s', async (_name, bend) => {
        // Given - a machine on an older program whose copy does not sum to this build's
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        bend(guest);
        const [keeper] = kept('linux', true, guest);

        // When - its program is kept
        const code = await codeOf(async () => await keeper.keep(context, 'dev'));

        // Then - unverified, the program before in its place, nothing staged, the copy never run nor put in place
        expect([code, guest.files(), guest.ran.length, guest.asked.some((words) => same(words, swap()))]).toStrictEqual([
            'machine.unverified',
            { [programPath]: older },
            1,
            false,
        ]);
    });

    test.each([
        ['bytes no program runs', new TextEncoder().encode('garbage'), false, true],
        ['a program of another version', built('0.3.0'), false, true],
        ['a program that never answers', built(version), true, true],
        ['a machine that had no program', new TextEncoder().encode('garbage'), false, false],
    ])('testANewProgramThatDoesNotAnswerPutsTheOneBeforeBack: %s', async (_name, bytes, mute, laid) => {
        // Given - a machine, with an older program or none, and a new one that does not answer this build's version
        const guest = new Guest(pin);
        if (laid) {
            guest.lay(programPath, built('0.1.0'));
        }
        const [keeper] = kept('linux', true, guest);
        const asked = new Keeper({ ...keeper, program: { bytes, version } });
        guest.mute = mute;

        // When - its program is kept
        const code = await codeOf(async () => await asked.keep(context, 'dev'));

        // Then - rolled back: the program before is in its place again, or none when there was none
        expect([code, guest.files()]).toStrictEqual(['machine.rolled-back', laid ? { [programPath]: older } : {}]);
    });

    test('testAProgramBeforeThatCannotBePutBackSaysWhereItLies', async () => {
        // Given - a machine whose put back fails, and a new program that runs nothing
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        guest.breaks = new Set(['back']);
        const [keeper] = kept('linux', true, guest);
        const asked = new Keeper({ ...keeper, program: { bytes: new TextEncoder().encode('garbage'), version } });

        // When - its program is kept
        let said = '';
        const code = await codeOf(async () => {
            try {
                await asked.keep(context, 'dev');
            } catch (error) {
                said = error instanceof Error ? error.message : '';
                throw error;
            }
        });

        // Then - failed, never rolled back, naming where the program before lies, which is left there
        expect([code, said.includes(before), guest.files()]).toStrictEqual([
            'machine.rollback-failed',
            true,
            { [before]: older, [programPath]: 'garbage' },
        ]);
    });

    test.each([
        ["this build's put in", built(version), '', { [before]: older, [programPath]: `spwn-next ${version}\n` }],
        ['a broken one again, put back', new TextEncoder().encode('garbage'), 'machine.rolled-back', { [programPath]: older }],
    ])('testAProgramThatAnsweredNoVersionNeverBecomesTheCopyBefore: %s', async (_name, bytes, code, want) => {
        // Given - a machine whose first keep left a broken program in place, the good one as the copy before
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        guest.breaks = new Set(['back']);
        const [keeper] = kept('linux', true, guest);
        const first = await codeOf(
            async () => await new Keeper({ ...keeper, program: { bytes: new TextEncoder().encode('garbage'), version } }).keep(context, 'dev'),
        );
        guest.breaks = new Set();

        // When - it is kept again
        const second = await codeOf(async () => await new Keeper({ ...keeper, program: { bytes, version } }).keep(context, 'dev'));

        // Then - the broken one never became the copy before: the good one is still the way back
        expect([first, second, guest.files()]).toStrictEqual(['machine.rollback-failed', code, want]);
    });

    test('testTheProgramBeforeIsPutBackEvenWhenTheCallerGivesUp', async () => {
        // Given - a caller that gives up while the new program is asked its version
        const [given, cancel] = withCancel(background());
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        guest.leave = cancel;
        const [keeper] = kept('linux', true, guest);

        // When - its program is kept
        const code = await codeOf(async () => await keeper.keep(given, 'dev'));

        // Then - rolled back, the program before in its place
        expect([code, guest.files()]).toStrictEqual(['machine.rolled-back', { [programPath]: older }]);
    });

    test.each([
        ["no record of Spwn's making", 'dev', false, undefined, pin, 'machine.not-made', false, false, false],
        ['stopped', 'off', true, undefined, pin, 'machine.not-running', false, false, false],
        ['no pin', 'dev', true, new Map<string, string>(), pin, 'machine.unpinned', true, false, false],
        ['another host key', 'dev', true, undefined, other, 'machine.unreached', true, true, false],
    ])(
        'testTheProgramReachesOnlyARunningMachineSpwnMadeUnderItsPinnedHostKey: %s',
        async (_name, machine, made, pins, print, code, pinned, dialed, asks) => {
            // Given - a machine and its guest, as the case has them
            const guest = new Guest(print).lay(programPath, built('0.1.0'));
            const [keeper, guests] = kept('linux', made, guest);
            if (pins !== undefined) {
                guests.pins = pins;
            }

            // When - its program is kept
            const got = await codeOf(async () => await keeper.keep(context, machine));

            // Then - refused at the first step it fails, nothing written
            expect([
                got,
                guests.pinned.length > 0,
                guests.dialed.length > 0,
                guest.asked.length > 0,
                guest.files(),
            ]).toStrictEqual([code, pinned, dialed, asks, { [programPath]: older }]);
        },
    );

    test('a fleet that holds no record of Spwn making a machine writes no program there', async () => {
        // Given - a fleet over a host, composed with no record of what Spwn made, and a guest pinned and answering
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        const guests = new Guests(new Map([['dev', pin]]), new Map([['dev', guest]]));
        const fleet = over(new Host({ name: 'dev', state: 'running', system: 'linux' }), []);

        // When - its program is kept
        const code = await codeOf(
            async () => await fleet.keep(context, 'dev', guests.port(), { bytes: built(version), version }),
        );

        // Then - not made: no pin read, nothing dialed, nothing asked
        expect([code, guests.pinned, guests.dialed, guest.asked]).toStrictEqual(['machine.not-made', [], [], []]);
    });
});
