import { written } from '../../../internal/infrastructure/own/record.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { printed, sudoer } from '../__setup__/owned.ts';

async function legacy(before: boolean, after: boolean, running: boolean) {
    const setup = rebuilding(running, '', 256);
    const { host, context, technology } = setup;
    setup.answers.free = 300_000_000_000;
    await host.book.put(
        context,
        'dev',
        written({
            id: 'dev',
            name: 'Workshop',
            guest: 'original-disk',
            made: '2026-01-01T00:00:00Z',
            image: 'before',
            system: before ? 'macos' : 'linux',
        }),
    );
    host.locks = async (_context, image) =>
        await Promise.resolve(image === 'before' ? before : after);
    if (after) {
        technology
            .mac('base')
            .leases('rebuild-new', 'behind', '192.168.64.5')
            .leases('rebuild-new', 'bridged', '10.0.0.5');
        technology.answers('as-root', { exit: 0, output: printed });
        host.root = sudoer;
        host.keys = {
            install: async () => await Promise.resolve([]),
            prove: async () => {
                await Promise.resolve();
            },
        };
    }
    return setup;
}

describe('network', () => {
    test('a legacy guest behind the Mac stays behind it during verification', async () => {
        // Given - the new image alone declares lockdown
        const { rebuild, host, context, technology } = await legacy(false, true, false);
        const result = await rebuild();
        const [record] = await host.book.get(context, 'dev');
        // Then - even the temporary boot never bridges
        expect(result[2]).toBe('');
        expect(technology.asked().filter((line) => /^(?:boot|onto) /u.test(line))).toStrictEqual([
            'boot dev',
        ]);
        expect(record?.network).toBe('nat');
    });

    test('a legacy bridged guest refuses an image without lockdown before making a disk', async () => {
        // Given - the original alone declares lockdown
        const { rebuild, technology } = await legacy(true, false, true);
        const result = await rebuild();
        // Then - the running original remains untouched
        expect(result[2]).toContain('machine.bad-network');
        expect(technology.asked()).toStrictEqual([]);
    });

    test('an explicit private network overrides the old lockdown default', async () => {
        // Given - a locked image with an explicit request to stay behind the Mac
        const { rebuild, host, context, technology } = await legacy(true, true, true);
        const [record] = await host.book.get(context, 'dev');
        if (!record) {
            throw new Error('missing original');
        }
        await host.book.put(context, 'dev', written({ ...record, network: 'nat' }));
        const result = await rebuild();
        // Then - the replacement boots and remains behind the Mac
        expect(result[2]).toBe('');
        expect(technology.where('dev')).toBe('behind');
        expect(technology.asked().some((line) => line.startsWith('onto '))).toBe(false);
    });

    test('a legacy bridged guest returns to the LAN with a compatible image', async () => {
        // Given - both images declare lockdown
        const { rebuild, host, context, technology } = await legacy(true, true, true);
        const result = await rebuild();
        const [record] = await host.book.get(context, 'dev');
        // Then - the replacement actually runs on the bridge
        expect(result[2]).toBe('');
        expect(technology.where('dev')).toBe('en0');
        expect(record?.network).toBe('bridged');
    });
});
