import { endedWithin, unmade } from '../__setup__/homes.ts';
import { openedOver, said, started } from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

async function choices(): Promise<void> {
    // Given - an engine with a Linux guest called dev
    const { engine, place } = await openedOver('linux');
    try {
        const made = await started(place);

        // When - set the time zone, read its levels and ask for the resolved value
        const set = said(place, ['settings', 'set', 'timezone', 'utc', '--on', 'dev', '--json']);
        const read = said(place, ['settings', 'levels', 'timezone', '--on', 'dev', '--json']);
        const shown = said(place, ['settings', 'show', 'timezone', '--on', 'dev', '--json']);

        // Then - both views report UTC for dev and identify the override as a machine choice
        expect([made, set.exit, read.exit, shown.exit]).toStrictEqual([[true, true], 0, 0, 0]);
        expect(JSON.parse(shown.stdout)).toStrictEqual({
            machine: 'dev',
            citation: null,
            data: { name: 'timezone', machine: 'dev', value: 'utc' },
        });
        expect(JSON.parse(read.stdout)).toMatchObject({
            data: {
                settings: [
                    {
                        name: 'timezone',
                        machines: [
                            ...(process.platform === 'darwin'
                                ? [{ machine: 'This Mac', device: 'This Mac', from: 'none' }]
                                : []),
                            { machine: 'dev', value: 'utc', resolved: 'utc', from: 'machine' },
                        ],
                    },
                ],
            },
        });
    } finally {
        await engine.stdin.end();
        await endedWithin(engine);
    }
}
describe('levels', () => {
    test('the shipped setting and its level share the engine and reach its guest', choices, 30_000);
});
