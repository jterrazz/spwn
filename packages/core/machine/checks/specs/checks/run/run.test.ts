import { calls, unreachable } from '../../../../../engine/host/host.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { first, ground } from '../../../__tests__/checks/checks.ts';
import { list, run } from '../../../contract/checks.ts';

describe('run', () => {
    test('reads every check as the user and leaves the machine unchanged', async () => {
        // value: the systems in the fixture share a clock.
        // Given - two checks on dev and an unreachable guest

        const kit = ground();
        const answer = await kit.run();

        // invariant: the answer and the recorded reads agree.
        // Then - reads every check as the user and leaves the machine unchanged

        expect(answer).toStrictEqual({
            machine: 'dev',
            at: first,
            verdict: { says: 'In order', differ: 0, unread: 0 },
            rows: ['filevault', 'sip'].map((item) => ({
                item,
                kind: 'check',
                state: 'as expected',
                have: 'on',
                want: 'on',
            })),
        });
        expect(kit.dev.ran).toStrictEqual(['fdesetup status', 'csrutil status']);
    });

    test('only runs the named check alone', async () => {
        // value: the systems in the fixture share a clock.
        // Given - two checks on dev and an unreachable guest

        const kit = ground();
        const answer = await kit.run('sip');

        // invariant: the answer and the recorded reads agree.
        // Then - only runs the named check alone

        expect([answer.rows.map((row) => row.item), kit.dev.ran]).toStrictEqual([
            ['sip'],
            ['csrutil status'],
        ]);
    });

    test('an undeclared check refuses before reading or saving', async () => {
        // value: the systems in the fixture share a clock.
        // Given - two checks on dev and an unreachable guest

        const kit = ground();
        const code = await kit.run('missing').catch((error: unknown) => held(error)?.mode.code);
        const fleet = await kit.list();

        // invariant: the answer and the recorded reads agree.
        // Then - an undeclared check refuses before reading or saving

        expect([code, kit.dev.ran, fleet.machines[0]?.at]).toStrictEqual([
            'checks.no-check',
            [],
            undefined,
        ]);
    });

    test('an unreachable machine answers unknown for each check', async () => {
        // value: the systems in the fixture share a clock.
        // Given - two checks on dev and an unreachable guest

        const kit = ground();
        const answer = await kit.run(null, kit.away);

        // invariant: the answer and the recorded reads agree.
        // Then - an unreachable machine answers unknown for each check

        expect([answer.rows.map((row) => row.state), answer.verdict]).toStrictEqual([
            ['unknown', 'unknown'],
            { says: '2 not read', differ: 0, unread: 2 },
        ]);
    });

    test('both reads are available remotely and placement can refuse before a read', async () => {
        // value: placement precedes any check.
        // Given - a host that cannot open a machine

        const kit = ground();
        const [placed] = calls(
            kit.part,
            async () => await Promise.reject(unreachable.of('dev')),
            undefined,
        );
        const code = await placed
            ?.invoke(background(), '{"machine":"dev"}')
            .catch((error: unknown) => held(error)?.mode.code);

        // invariant: neither read needs a word.
        // Then - the host refusal survives and no check runs

        expect([run.mark, run.far, list.mark, list.far]).toStrictEqual([
            'reads',
            true,
            'reads',
            true,
        ]);
        expect([code, kit.dev.ran]).toStrictEqual(['extension.machine-unreachable', []]);
    });
});
