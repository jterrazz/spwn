import { caveat, setup } from '../../../__tests__/rules/calls.ts';

async function first(): Promise<void> {
    const { call, lines } = setup();
    const expected = [
        {
            on: false,
            id: 'difference',
            kind: 'reports',
            sentence: 'A machine that differs from its Machinefile raises a need.',
        },
        {
            on: false,
            id: 'security',
            kind: 'acts',
            sentence:
                'Install security updates nightly with DNF or security-only unattended APT where authorized. Skip Homebrew and unsupported managers.',
        },
        {
            on: false,
            id: 'old-benches',
            kind: 'acts',
            sentence: 'Delete stopped throwaway benches older than a day.',
            caveat,
        },
        {
            on: false,
            id: 'disk',
            kind: 'blocks',
            sentence: 'Block a new machine if its disk would leave less than 15% free.',
        },
        {
            on: false,
            id: 'accounts',
            kind: 'blocks',
            sentence: 'Keep vault accounts off throwaway benches.',
        },
        {
            on: false,
            id: 'images',
            kind: 'acts',
            sentence: 'Free unused system images on Sunday.',
            caveat,
        },
    ];
    const result1 = await call('rules.list');
    expect(result1).toStrictEqual({ rules: expected, upkeep: '03:00' });
    lines.push(
        { at: '2026-12-12T03:00:00Z', rule: 'disk', outcome: 'done' },
        { at: '2026-12-13T03:00:00Z', rule: 'disk', outcome: 'refused' },
    );
    const latest = expected.map((one) =>
        one.id === 'disk'
            ? { ...one, last: { at: '2026-12-13T03:00:00Z', machines: 1, failed: 1, retried: 0 } }
            : one,
    );
    const result2 = await call('rules.list');
    expect(result2).toStrictEqual({ rules: latest, upkeep: '03:00' });
}

describe('list', () => {
    test('six switches start off and only a journaled run has counts', first);
});
