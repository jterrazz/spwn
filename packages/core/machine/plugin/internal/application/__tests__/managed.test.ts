import { background } from '../../../../../kernel/confirmation/context.ts';
import { allOf } from '../managed.ts';

async function batchReads(): Promise<void> {
    // Given - two full batches and a tail, with one unreadable and one missing plugin
    const names = Array.from({ length: 17 }, (_, at) => `@fleet/tool-${at}`);
    const plugins = ['broken', ...names, 'missing'];
    let reading = 0;
    let peak = 0;

    // When - read the Library through the plugin gateway
    const { read, unread } = await allOf(background(), {
        plugins: async () => await Promise.resolve(plugins),
        pack: async () => {
            await Promise.resolve();
            return;
        },
        plugin: async (_, name) => {
            reading += 1;
            peak = Math.max(peak, reading);
            await Promise.resolve();
            reading -= 1;
            if (name === 'broken') {
                throw new Error('broken manifest');
            }
            if (name === 'missing') {
                return [undefined, false, '', ''];
            }
            return [{ internal: false, summary: name }, true, '', ''];
        },
    });

    // Then - eight reads overlap, even the last tools arrive and only the broken one is unreadable
    expect(peak).toBe(8);
    expect([...read]).toStrictEqual(
        names.map((name) => [name, { internal: false, summary: name }]),
    );
    expect(unread.map((error) => error.message)).toStrictEqual(['broken manifest']);
}

describe('managed', () => {
    test(
        'the Library reads overlap within a bounded batch and reach the last partial batch',
        batchReads,
    );
});
