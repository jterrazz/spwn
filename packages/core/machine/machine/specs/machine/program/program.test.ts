import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { built, Guest, shippedOf } from '../../../__tests__/machine/guest.ts';
import { Guests } from '../../../__tests__/machine/guests.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { codeOf, kept, pin, version } from '../../../__tests__/machine/program/kept.ts';
import { over } from '../../../composition.ts';
import { macOS } from '../../../internal/domain/machine.ts';
import { before, hello, programPath, sum, swap, write } from '../../../internal/domain/program.ts';

const elsewhere = 'SHA256:YW5vdGhlci1tYWNoaW5lLWFuc3dlcnMtd2l0aC10aGlz';
const older = 'spwn-next 0.1.0\n';
const garbage = new TextEncoder().encode('garbage');

function same(one: readonly string[], two: readonly string[]): boolean {
    return one.length === two.length && one.every((word, at) => word === two[at]);
}

const context: Context = background();

describe('program', () => {
    test.each(['linux', macOS])(
        'testAMachineOnAnOlderProgramIsGivenThisBuildsAndKeepsTheOneBefore: %s',
        async (system) => {
            // Given - a machine of that system whose program is of an older build
            const guest = new Guest(pin).lay(programPath, built('0.1.0'));
            const [keeper] = kept(system, true, guest);

            // When - its program is kept
            const got = await keeper.keep(context, 'dev');

            // Then - this build's is in its place, the one before kept beside it, summed by its system's program
            const summed = guest.asked.some((words) => same(words, sum(system)));
            expect([got, guest.files(), summed]).toStrictEqual([
                { machine: 'dev', version, written: true },
                { [before]: older, [programPath]: `spwn-next ${version}\n` },
                true,
            ]);
        },
    );

    test('testAMachineOnThisBuildsProgramIsLeftAsItIs', async () => {
        // Given - a machine whose program answers this build's version
        const guest = new Guest(pin).lay(programPath, built(version));
        const [keeper] = kept('linux', true, guest);

        // When - its program is kept
        const got = await keeper.keep(context, 'dev');

        // Then - both the version and the installed bytes matched, and nothing was written
        expect([got.written, guest.asked, guest.closed]).toStrictEqual([
            false,
            [hello(), ['sha256sum', programPath]],
            1,
        ]);
    });

    test.each([
        { previous: 'dev first', system: 'linux' },
        { previous: 'dev second damaged', system: macOS },
    ])(
        'a matching version cannot hide different bytes on $system',
        async ({ previous, system }) => {
            // Given - the previous program still answers dev, as does the new build
            const guest = new Guest(pin).lay(programPath, built(previous)).lay('neighbor', garbage);
            const program = shippedOf('dev', built('dev second'));
            const [keeper] = kept(system, true, guest, program);

            // When - an interrupted write is followed by a repair and a clean restart
            guest.cut = true;
            const cut = await codeOf(async () => await keeper.keep(context, 'dev'));
            const untouched = guest.files();
            guest.cut = false;
            const repaired = await keeper.keep(context, 'dev');
            const [reopened] = kept(system, true, guest, program);
            const current = await reopened.keep(context, 'dev');

            // Then - one successful replacement keeps the old bytes for rollback and an exact match needs no loan
            const old = `spwn-next ${previous}\n`;
            expect([
                cut,
                untouched,
                repaired.written,
                current.written,
                program.reads(),
                guest.files(),
            ]).toStrictEqual([
                'machine.unverified',
                { [programPath]: old, neighbor: 'garbage' },
                true,
                false,
                2,
                { [programPath]: 'spwn-next dev second\n', [before]: old, neighbor: 'garbage' },
            ]);
        },
    );

    test('a failed same-version replacement restores the first development build', async () => {
        // Given - the second build passes its sum check but does not answer
        const guest = new Guest(pin).lay(programPath, built('dev first'));
        const [keeper] = kept('linux', true, guest, shippedOf('dev', built('dev second')));
        guest.mute = true;

        // When - the new program fails its first run
        const code = await codeOf(async () => await keeper.keep(context, 'dev'));

        // Then - the first build is back in place
        expect([code, guest.files()]).toStrictEqual([
            'machine.rolled-back',
            { [programPath]: 'spwn-next dev first\n' },
        ]);
    });

    test.each([
        { bend: 'cut', name: 'a write cut midway' },
        { bend: 'lies', name: 'a sum of other bytes' },
    ])('testACopyWhoseSumDiffersIsTakenAwayAndReplacesNothing: $name', async ({ bend }) => {
        // Given - a machine on an older program whose copy does not sum to this build's
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        guest.cut = bend === 'cut';
        guest.lies = bend === 'lies';
        const [keeper] = kept('linux', true, guest);

        // When - its program is kept
        const code = await codeOf(async () => await keeper.keep(context, 'dev'));

        // Then - unverified, the program before in its place, nothing staged, the copy never run nor put in place
        const swapped = guest.asked.some((words) => same(words, swap()));
        expect([code, guest.files(), guest.ran.length, swapped]).toStrictEqual([
            'machine.unverified',
            { [programPath]: older },
            1,
            false,
        ]);
    });

    test.each([
        { bytes: garbage, laid: true, mute: false, name: 'bytes no program runs' },
        { bytes: built('0.3.0'), laid: true, mute: false, name: 'a program of another version' },
        { bytes: built(version), laid: true, mute: true, name: 'a program that never answers' },
        { bytes: garbage, laid: false, mute: false, name: 'a machine that had no program' },
    ])(
        'testANewProgramThatDoesNotAnswerPutsTheOneBeforeBack: $name',
        async ({ bytes, laid, mute }) => {
            // Given - a machine, with an older program or none, and a new one that does not answer this build's version
            const guest = new Guest(pin);
            if (laid) {
                guest.lay(programPath, built('0.1.0'));
            }
            const [keeper] = kept('linux', true, guest, bytes);
            guest.mute = mute;

            // When - its program is kept
            const code = await codeOf(async () => await keeper.keep(context, 'dev'));

            // Then - rolled back: the program before is in its place again, or none when there was none
            expect([code, guest.files()]).toStrictEqual([
                'machine.rolled-back',
                laid ? { [programPath]: older } : {},
            ]);
        },
    );

    test('testAProgramBeforeThatCannotBePutBackSaysWhereItLies', async () => {
        // Given - a machine whose put back fails, and a new program that runs nothing
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        guest.breaks = new Set(['back']);
        const [keeper] = kept('linux', true, guest, garbage);

        // When - its program is kept
        let said = '';
        try {
            await keeper.keep(context, 'dev');
        } catch (error) {
            said = `${held(error)?.mode.code ?? ''} ${error instanceof Error ? error.message : ''}`;
        }

        // Then - failed, never rolled back, naming where the program before lies, which is left there
        expect([
            said.startsWith('machine.rollback-failed '),
            said.includes(before),
            guest.files(),
        ]).toStrictEqual([true, true, { [before]: older, [programPath]: 'garbage' }]);
    });

    test.each([
        {
            bytes: built(version),
            code: '',
            name: "this build's put in",
            want: { [before]: older, [programPath]: `spwn-next ${version}\n` },
        },
        {
            bytes: garbage,
            code: 'machine.unreached',
            name: 'a broken one again, not written again',
            want: { [before]: older, [programPath]: 'garbage' },
        },
    ])(
        'testAProgramThatAnsweredNoVersionNeverBecomesTheCopyBefore: $name',
        async ({ bytes, code, want }) => {
            // Given - a machine whose first keep left a broken program in place, the good one as the copy before
            const guest = new Guest(pin).lay(programPath, built('0.1.0'));
            guest.breaks = new Set(['back']);
            const [broken] = kept('linux', true, guest, garbage);
            const first = await codeOf(async () => await broken.keep(context, 'dev'));
            guest.breaks = new Set();
            const [keeper] = kept('linux', true, guest, bytes);

            // When - it is kept again
            const second = await codeOf(async () => await keeper.keep(context, 'dev'));

            // Then - the broken one never became the copy before: the good one is still the way back
            expect([first, second, guest.files()]).toStrictEqual([
                'machine.rollback-failed',
                code,
                want,
            ]);
        },
    );

    test('testTheProgramBeforeIsPutBackEvenWhenTheCallerGivesUp', async () => {
        // Given - a caller that gives up while the new program is asked its version
        const [given, cancel] = withCancel(background());
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        guest.leave = cancel;
        const [keeper] = kept('linux', true, guest);

        // When - its program is kept
        const code = await codeOf(async () => await keeper.keep(given, 'dev'));

        // Then - rolled back, the program before in its place
        expect([code, guest.files()]).toStrictEqual([
            'machine.rolled-back',
            { [programPath]: older },
        ]);
    });

    test.each([
        {
            code: 'machine.not-made',
            made: false,
            machine: 'dev',
            name: "no record of Spwn's making",
            reached: [false, false, false],
        },
        {
            code: 'machine.not-running',
            made: true,
            machine: 'off',
            name: 'stopped',
            reached: [false, false, false],
        },
        {
            code: 'machine.unpinned',
            made: true,
            machine: 'dev',
            name: 'no pin',
            pins: new Map<string, string>(),
            reached: [true, false, false],
        },
        {
            code: 'machine.unreached',
            made: true,
            machine: 'dev',
            name: 'another host key',
            print: elsewhere,
            reached: [true, true, false],
        },
    ])(
        'testTheProgramReachesOnlyARunningMachineSpwnMadeUnderItsPinnedHostKey: $name',
        async (given) => {
            // Given - a machine and its guest, as the case has them
            const guest = new Guest(given.print ?? pin).lay(programPath, built('0.1.0'));
            const [keeper, guests] = kept('linux', given.made, guest);
            guests.pins = given.pins ?? guests.pins;

            // When - its program is kept
            const code = await codeOf(async () => await keeper.keep(context, given.machine));

            // Then - refused at the first step it fails, nothing written
            const reached = [
                guests.pinned.length > 0,
                guests.dialed.length > 0,
                guest.asked.length > 0,
            ];
            expect([code, reached, guest.files()]).toStrictEqual([
                given.code,
                [...given.reached],
                { [programPath]: older },
            ]);
        },
    );

    // invariant: a written guest's sum is checked against the sum the build recorded for the program, never against a
    // sum taken again here of bytes held for it.
    test("a written program's sum in the guest is held to the sum its build recorded", async () => {
        // Given - a machine on an older program, and this build's program recorded under the sum of other bytes
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        const recorded = shippedOf(version, built(version), 'a'.repeat(64));
        const [keeper] = kept('linux', true, guest, recorded);

        // When - its program is kept
        const code = await codeOf(async () => await keeper.keep(context, 'dev'));

        // Then - unverified: the copy is taken away and the program before stays in its place
        expect([code, guest.files()]).toStrictEqual([
            'machine.unverified',
            { [programPath]: older },
        ]);
    });

    // invariant: the program is read only when it is written, once a keep, and never for a machine left as it is; a
    // program that cannot be read is never written and nothing is staged.
    test('the program is read only to be written, and one that cannot be read is never written', async () => {
        // Given - a machine already on this build, one on an older program, and a program that refuses to be read
        const current = new Guest(pin).lay(programPath, built(version));
        const behind = new Guest(pin).lay(programPath, built('0.1.0'));
        const refusing = new Guest(pin).lay(programPath, built('0.1.0'));
        const program = shippedOf(version);
        const [left] = kept('linux', true, current, program);
        const [written] = kept('linux', true, behind, program);
        const [unread] = kept('linux', true, refusing, {
            lend: async () => await Promise.reject(new Error('does not unpack')),
            sum: program.sum,
            version,
        });

        // When - each is kept
        await left.keep(context, 'dev');
        const readsLeft = program.reads();
        await written.keep(context, 'dev');
        const code = await codeOf(async () => await unread.keep(context, 'dev'));

        // Then - no read for the machine left as it is, one for the write, and the unread one wrote nothing
        expect([
            readsLeft,
            program.reads(),
            code,
            refusing.asked.some((words) => same(words, write())),
            refusing.files(),
        ]).toStrictEqual([0, 1, 'machine.unverified', false, { [programPath]: older }]);
    });

    // invariant: the program is written inside its loan and let go once its write ended, before the copy is summed,
    // so the turn it was lent in covers the whole write and no more.
    test('the program is lent for the whole of its write, and let go before the copy is summed', async () => {
        // Given - a machine on an older program, and this build's program whose loan notes what the guest was asked by its end
        const behind = new Guest(pin).lay(programPath, built('0.1.0'));
        const program = shippedOf(version);
        const atTheEnd: boolean[] = [];
        const [keeper] = kept('linux', true, behind, {
            lend: async <T>(use: (bytes: Uint8Array) => Promise<T>) => {
                const out = await program.lend(use);
                atTheEnd.push(
                    behind.asked.some((words) => same(words, write())),
                    behind.asked.some((words) => same(words, sum('linux'))),
                );
                return out;
            },
            sum: program.sum,
            version,
        });

        // When - its program is kept
        const outcome = await keeper.keep(context, 'dev');

        // Then - the write was asked inside the loan, the sum after it, and the program took its place
        expect([outcome.written, atTheEnd]).toStrictEqual([true, [true, false]]);
    });

    test('a fleet that holds no record of Spwn making a machine writes no program there', async () => {
        // Given - a fleet over a host, composed with no record of what Spwn made, and a guest pinned and answering
        const guest = new Guest(pin).lay(programPath, built('0.1.0'));
        const guests = new Guests(new Map([['dev', pin]]), new Map([['dev', guest]]));
        const fleet = over(new Host({ name: 'dev', state: 'running', system: 'linux' }), []);

        // When - its program is kept
        const program = shippedOf(version);
        const code = await codeOf(
            async () => await fleet.keep(context, 'dev', guests.port(), program),
        );

        // Then - not made: no pin read, nothing dialed, nothing asked
        expect([code, guests.pinned, guests.dialed, guest.asked]).toStrictEqual([
            'machine.not-made',
            [],
            [],
            [],
        ]);
    });
});
