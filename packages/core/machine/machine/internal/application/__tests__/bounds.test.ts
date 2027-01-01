import { callingAs } from '../../../../../kernel/call/caller.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { bounded } from '../bounds.ts';

const asked = callingAs(background(), { creation: 'dev@20261130T000000Z', id: 'dev' });

const mac = {
    memory: async () => await Promise.resolve(16_384),
    processors: async () => await Promise.resolve(8),
};

// value: what the bound says of a size, `passes` when it lets it.
async function said(
    host: Parameters<typeof bounded>[0],
    size: Parameters<typeof bounded>[2],
    context = asked,
): Promise<string> {
    try {
        await bounded(host, context, size);
        return 'passes';
    } catch (error) {
        return String(error);
    }
}

describe('bounds', () => {
    test.each([
        ['all this Mac has', mac, { cpus: 8, memory: 16_384 }, 'passes'],
        ['a size left to the image', mac, { cpus: 0, memory: 0 }, 'passes'],
        ['one processor more', mac, { cpus: 9, memory: 0 }, '9 processors asked, this Mac has 8'],
        [
            'one megabyte more',
            mac,
            { cpus: 0, memory: 16_385 },
            '16385M of memory asked, this Mac has 16G',
        ],
        ['any size on a Mac that does not say', {}, { cpus: 512, memory: 524_288 }, 'passes'],
    ])('%s', async (_what, host, size, says) => {
        // Given - a Mac of that many processors and that memory, or one that says neither
        // When - a machine asks for one of that size
        const answer = await said(host, size);

        // Then - it passes, or the refusal names the bound
        expect(answer).toContain(says);
    });

    test('the owner is never held to it', async () => {
        // Given - a Mac of 8 processors and 16 gigabytes
        // When - its owner asks for more of both
        const answer = await said(mac, { cpus: 512, memory: 524_288 }, background());

        // Then - it passes, as before
        expect(answer).toBe('passes');
    });
});
