import { background } from '../../../../../kernel/confirmation/context.ts';
import { first, ground, later } from '../../../__tests__/checks/checks.ts';
import { following } from '../../../composition.ts';

describe('kept', () => {
    test('a later list preserves the run and its time without another read', async () => {
        // value: the systems in the fixture share a clock.
        // Given - two checks on dev and an unreachable guest

        const kit = ground();
        const answer = await kit.run();
        kit.advance();
        const fleet = await kit.list();

        // invariant: the answer and the recorded reads agree.
        // Then - a later list preserves the run and its time without another read

        expect(fleet.at).toBe(later);
        expect(fleet.machines[0]).toStrictEqual({
            ...answer,
            device: 'mini',
            machinefile: 'dev.yaml',
            observed: { filevault: first, sip: first },
        });
        expect(kit.dev.ran).toHaveLength(2);
    });

    test('memory.reset empties the observations', async () => {
        // value: the systems in the fixture share a clock.
        // Given - two checks on dev and an unreachable guest

        const kit = ground();
        await kit.run();

        // invariant: the answer and the recorded reads agree.
        // Then - memory.reset empties the observations

        const reset = await kit.reset();
        expect(reset).toStrictEqual({ emptied: ['checks.last'] });
        const {
            machines: [machine],
        } = await kit.list();
        expect(machine?.rows).toStrictEqual([]);
        expect(machine).not.toHaveProperty('at');
    });

    test('only replaces one observation and counts the combined rows again', async () => {
        // value: the systems in the fixture share a clock.
        // Given - two checks on dev and an unreachable guest

        const kit = ground();
        await kit.run();
        kit.advance();
        await kit.run('sip', kit.dev.unplug());
        const {
            machines: [machine],
        } = await kit.list();

        // invariant: the answer and the recorded reads agree.
        // Then - only replaces one observation and counts the combined rows again

        expect([
            machine?.at,
            machine?.observed,
            machine?.rows.map((row) => row.state),
            machine?.verdict,
        ]).toStrictEqual([
            later,
            { filevault: first, sip: later },
            ['as expected', 'unknown'],
            { says: '1 not read', differ: 0, unread: 1 },
        ]);
    });

    test('a reused name cannot read or merge a previous creation still on the shelf', async () => {
        // value: both machines use the same name and file.
        // Given - the previous record is still present when the second machine appears

        const kit = ground();
        await kit.run();
        kit.advance();
        kit.recreate();
        const before = await kit.list();
        await kit.run('sip');
        const after = await kit.list();

        // invariant: both the lookup and the atomic amendment use creation keys.
        // Then - only the new machine's single observation is visible

        expect(before.machines[0]).not.toHaveProperty('at');
        expect(before.machines[0]?.rows).toStrictEqual([]);
        expect(after.machines[0]?.observed).toStrictEqual({ sip: later });
    });

    test('a different file inherits no rows even after a partial run', async () => {
        // value: the second file also expects sip.
        // Given - a complete read followed by a change of Machinefile

        const kit = ground();
        await kit.run();
        kit.follow('other.yaml');
        const before = await kit.list();
        await kit.run('sip');
        const after = await kit.list();

        // invariant: observations belong to the followed file.
        // Then - only the new observation is visible

        expect(before.machines[0]).not.toHaveProperty('at');
        expect(after.machines[0]?.rows.map((row) => row.item)).toStrictEqual(['sip']);
    });

    test('a saved verdict distinguishes no file, no run, a partial run and stale observations', async () => {
        // Given - two checks with independent observation times
        const kit = ground();
        const says = async () => {
            const fleet = await kit.list();
            const verdict = fleet.machines[0]?.verdict;
            const summary = await kit.summary();
            expect(verdict).toStrictEqual(summary);
            return verdict?.says;
        };
        const none = await says();
        await kit.run('sip');
        const partial = await says();
        await kit.run('filevault');
        const complete = await says();
        kit.advance('2026-12-17T00:01:00.000Z');
        await kit.run('sip');
        const stale = await says();
        kit.follow('');
        const { machines } = await kit.list();
        const summary = await kit.summary();

        // Then - refreshing one check never refreshes its neighbour, and following nothing gives the overview no verdict
        expect([none, partial, complete, stale, machines[0]?.verdict.says]).toStrictEqual([
            'No observations',
            '1 of 2 checked',
            'In order',
            '1 stale',
            'No Machinefile',
        ]);
        expect(summary).toBeUndefined();
    });

    test('what the need of the checks read is the last check, dated, and one it did not read stays', async () => {
        // Given - a run of both checks, then the need that reads one of them otherwise
        const kit = ground();
        await kit.run();
        kit.advance();
        await kit.judged({ filevault: 'off' });

        // Then - the list says what the need says of it, and the other as it was
        const fleet = await kit.list();
        const { observed, rows } = fleet.machines[0] ?? {};
        expect(rows?.map((row) => [row.item, row.have])).toStrictEqual([
            ['filevault', 'off'],
            ['sip', 'on'],
        ]);
        expect(observed).toStrictEqual({ filevault: later, sip: first });
    });

    test('a need that reads the same again dates it anew only once its date grows old', async () => {
        // Given - a run, and the same read half an hour later, then half a day later
        const kit = ground();
        await kit.run();
        const dates: unknown[] = [];
        for (const at of [later, '2026-12-16T13:00:00.000Z']) {
            kit.advance(at);
            await kit.judged({ filevault: 'on' });
            const fleet = await kit.list();
            dates.push(fleet.machines[0]?.observed.filevault);
        }

        // Then - only the second was written
        expect(dates).toStrictEqual([first, '2026-12-16T13:00:00.000Z']);
    });

    test('a machine whose record cannot be read is said so, and hides none of the others', async () => {
        // Given - two machines, neither of which opens
        const follow = following(
            async () => await Promise.resolve(['one', 'two']),
            async () => await Promise.reject(new Error('the record is torn')),
        );

        // When - the files they follow are asked
        const followers = await follow(background());

        // Then - each is there, its file unknown
        expect(followers).toStrictEqual([
            { file: '', machine: 'one', unread: true },
            { file: '', machine: 'two', unread: true },
        ]);
    });
});
