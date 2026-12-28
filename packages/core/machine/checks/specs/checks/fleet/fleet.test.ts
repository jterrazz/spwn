import { ground } from '../../../__tests__/checks/checks.ts';

describe('fleet', () => {
    test('one cell per check and machine, unread outside the fraction', async () => {
        // value: the systems in the fixture share a clock.
        // Given - two checks on dev and an unreachable guest

        const kit = ground();
        await kit.run();
        await kit.run(null, kit.away);
        const { machines } = await kit.list();

        // invariant: the answer and the recorded reads agree.
        // Then - one cell per check and machine, unread outside the fraction

        expect(machines.map((machine) => [machine.machine, machine.rows.length])).toStrictEqual([
            ['dev', 2],
            ['away', 2],
            ['new', 0],
        ]);
        expect(machines[2]).not.toHaveProperty('at');
        const cells = machines.flatMap((machine) => machine.rows);
        expect([
            cells.filter((row) => row.state === 'as expected').length,
            cells.filter((row) => row.state !== 'unknown').length,
        ]).toStrictEqual([2, 2]);
    });
});
