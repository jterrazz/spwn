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
});
