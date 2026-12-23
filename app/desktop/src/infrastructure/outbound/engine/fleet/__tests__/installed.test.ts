import { describe, expect, test } from 'vitest';

import { evidence } from '../installed.ts';

const program = { kind: 'item', item: 'ruff', state: 'present' };
const claude = {
    kind: 'check',
    item: 'claude-auth',
    state: 'needs a look',
    have: 'signed-out',
    want: 'signed-in',
    fix: 'In the machine run `claude auth login`. If Claude does not start, run `rm -rf ~/x`.',
};
const checked = (rows: readonly object[], differ: number) =>
    evidence(
        'checks.run',
        {
            machine: 'lab-2',
            rows,
            verdict: { says: `${String(differ)} differ`, differ, unread: 0 },
        },
        [],
        () => undefined,
    ).checks;

describe('installed', () => {
    test('a check that only waits for a sign-in leaves the computer ready', () => {
        // Given - the row every job of Spwn has on a new computer
        const checks = checked([program, claude], 1);

        // Then - ready, with the service and the first command its repair gives
        expect(checks).toMatchObject({
            ready: true,
            installed: ['ruff'],
            waits: [{ name: 'Claude', command: 'claude auth login' }],
        });
    });

    test.each([
        [
            'another difference',
            [program, claude, { ...claude, item: 'disk-used', have: 'over-90', want: 'under-80' }],
            2,
        ],
        ['a broken sign-in', [program, { ...claude, have: 'broken' }], 1],
        ['a count that does not match', [program, claude], 2],
        ['no row', [], 0],
    ])('%s is not ready', (_, rows, differ) => {
        // Given - more than a sign-in to do
        const checks = checked(rows, differ);

        // Then - nothing is promised
        expect(checks?.ready).toBe(false);
    });

    test('an account the engine can open is named by its key, and one read as signed in is said so', () => {
        // Given - the row of an engine that opens the sign-in, then the same account signed in
        const waits = checked([program, { ...claude, signin: 'claude' }], 1)?.waits;
        const { fix: _, ...row } = claude;
        const signed = checked([program, { ...row, have: 'signed-in', state: 'as expected' }], 0);

        // Then - nothing is taken from the sentence of the repair
        expect(waits).toMatchObject([{ name: 'Claude', service: 'claude' }]);
        expect(signed?.signed).toStrictEqual(['Claude']);
    });

    test('an account nobody could read is told apart only when nothing else is wrong', () => {
        // Given - a check with no value, alone, then beside a fault
        const lost = { kind: 'check', item: 'claude-auth', state: 'unknown', want: 'signed-in' };
        const verdict = { says: '1 not read', differ: 0, unread: 1 };
        const read = (rows: readonly object[]) =>
            evidence('checks.run', { machine: 'lab-2', rows, verdict }, [], () => undefined).checks;
        const alone = read([program, lost]);
        const beside = read([{ ...program, state: 'absent' }, lost]);

        // Then - it is neither ready nor signed out
        expect(alone).toMatchObject({ ready: false, unread: ['Claude'] });
        expect(alone?.waits).toBeUndefined();
        expect(beside?.unread).toBeUndefined();
    });

    test('what is wrong is named, and an account is never among it', () => {
        // Given - a check that differs, beside an account signed out and one nobody could read
        const disk = { ...claude, item: 'disk-used', have: 'over-90', want: 'under-80' };
        const lost = { kind: 'check', item: 'gh-auth', state: 'unknown', want: 'signed-in' };

        // Then - the check alone
        expect(checked([program, claude, disk, lost], 2)?.wrong).toStrictEqual(['disk-used']);
    });
});
