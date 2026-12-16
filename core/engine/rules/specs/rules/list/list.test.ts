import { setup } from '../__setup__/calls.ts';

test('six switches start off and only a journaled run has counts', async () => {
    const { call, lines } = setup();
    const ids = ['difference','security','old-benches','disk','accounts','images'];
    const expected = ids.map((id) => ({ id, on: false, sentence: expect.any(String), kind: expect.any(String) }));
    expect(await call('rules.list')).toStrictEqual({ rules: expected, upkeep: '03:00' });
    lines.push({ at: '2026-12-12T03:00:00Z', rule: 'disk', outcome: 'done' },
        { at: '2026-12-13T03:00:00Z', rule: 'disk', outcome: 'refused' });
    expect(await call('rules.list')).toMatchObject({ rules: expect.arrayContaining([
        { ...expected[3], last: { at: '2026-12-13T03:00:00Z', machines: 1, failed: 1, retried: 0 } },
    ]) });
});
