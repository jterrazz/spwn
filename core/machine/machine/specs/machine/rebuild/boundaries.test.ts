import { base, plant } from '../../../../image/specs/image/__setup__/images.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { another, owned } from '../__setup__/owned.ts';

describe('boundaries', () => {
    test('withdrawal after clone prevents the first stop', async () => {
        // Given - the image store loses its proof while the replacement is made
        const { host, technology, shelf, rebuild } = rebuilding(true);
        const make = host.create.bind(host);
        host.create = async (context, order) => {
            const made = await make(context, order);
            plant(shelf, { name: 'base', source: base, fetched: '2026-01-01T00:00:00Z' });
            return made;
        };
        const result = await rebuild();
        // Then - neither the original nor the newly made disk is removed or moved
        expect(result[2]).toContain('original dev, replacement rebuild-new');
        expect(
            technology.asked().filter((line) => /^(?:delete|rename|stop) /u.test(line)),
        ).toStrictEqual([]);
    });

    test('a substitution after committed removal cannot inherit the throwaway mark', async () => {
        // Given - the replacement name changes hands while refreshing SSH files
        const { technology, host, rebuild, context } = rebuilding();
        const identity = technology.identity.bind(technology);
        host.led = async () => {
            technology.identity = async (given, id) =>
                id === 'dev' ? 'unknown' : await identity(given, id);
            await Promise.resolve();
        };
        const result = await rebuild();
        const [record] = await host.book.get(context, 'dev');
        // Then - do not grant cleanup permission or ask for another destructive attempt
        expect(result[0]).toBe(0);
        expect(record?.ephemeral).toBeUndefined();
    });

    test('a single lost proof before resize cannot be retried as permission to delete', async () => {
        // Given - the clone issues its identity but the first readback fails
        const { technology, rebuild } = rebuilding(true);
        const identity = technology.identity.bind(technology);
        let reads = 0;
        technology.identity = async (context, name) => {
            if (name === 'rebuild-new' && ++reads === 2) {
                return '';
            }
            return await identity(context, name);
        };
        const result = await rebuild();
        // Then - even a later positive answer cannot revive a failed operation
        expect(result[0]).not.toBe(0);
        expect(technology.asked()).toStrictEqual(['create rebuild-new base']);
    });

    test('an original moved away inside delete is not a committed removal', async () => {
        // Given - an unrelated rename wins the race before conditional deletion
        const { technology, host, rebuild, context } = rebuilding();
        const { open } = host;
        host.open = async (given) => {
            const opened = await open(given);
            const remove = opened.delete.bind(opened);
            return Object.assign(opened, {
                delete: async (read: typeof context, name: string, guest?: string) => {
                    await technology.rename(read, name, 'elsewhere');
                    await remove(read, name, guest);
                },
            });
        };
        const result = await rebuild();
        const [record] = await host.book.get(context, 'dev');
        // Then - the original still exists and the replacement remains protected
        expect(result[2]).toContain('original elsewhere, replacement dev');
        expect(record?.ephemeral).toBeUndefined();
    });

    test('a kept machine records its proof when created', async () => {
        // Given - a kept machine created beside a throwaway
        const { ask, host, context, technology } = rebuilding();
        const result = await ask('create', 'kept', '--image', 'base');
        const [record] = await host.book.get(context, 'kept');
        const guest = await technology.identity(context, 'kept');
        // Then - rebuilding will never have to enroll an unknown disk by name
        expect(result[2]).toBe('');
        expect(record).toMatchObject({ guest, completed: '2026-01-03T00:00:00.000Z' });
    });

    test('a clone which lands and throws stays unverified and named across reopen', async () => {
        // Given - creation has an ambiguous outcome
        const { rebuild, technology, shelf, context } = rebuilding(true);
        const create = technology.create.bind(technology);
        technology.create = async (given, id, from) => {
            await create(given, id, from);
            throw new Error('lost acknowledgement');
        };
        const result = await rebuild();
        const [record] = await owned(technology, shelf).book.get(context, 'rebuild-new');
        // Then - even an unknown replacement has a protected claim
        expect(result[2]).toContain('replacement uncertain (rebuild-new)');
        expect(record?.operation).toMatch(/^rebuild:/u);
        expect(technology.asked()).toStrictEqual(['create rebuild-new base']);
    });

    test('an unconfirmed successful delete leaves the spare pin and both disks kept', async () => {
        // Given - the port answers success but both guests are still present
        const { technology, rebuild, shelf, context } = rebuilding(false, another);
        technology.delete = async () => {
            await Promise.resolve();
        };
        const result = await rebuild();
        const host = owned(technology, shelf);
        const [original] = await host.book.get(context, 'rebuild-old');
        const [replacement] = await host.book.get(context, 'dev');
        // Then - the name and pin survive and cleanup cannot take either guest
        expect(result[2]).toContain('original rebuild-old, replacement dev');
        expect(original?.host_key).toBe(another);
        expect(replacement?.ephemeral).toBeUndefined();
    });

    test.each(['spare', 'replacement'])(
        'withdrawing the %s record prevents final deletion',
        async (which) => {
            // Given - one identity disappears during activation even though both guests still match
            const { host, context, technology, rebuild } = rebuilding(true);
            const start = host.start.bind(host);
            host.start = async (boot, id) => {
                await start(boot, id);
                const key = which === 'spare' ? 'rebuild-old' : id;
                const [record] = await host.book.get(context, key);
                if (!record) {
                    throw new Error('missing record');
                }
                await host.book.put(context, key, written({ ...record, guest: '' }));
            };
            const result = await rebuild();
            // Then - the persisted binding is necessary all the way to removal
            expect(result[2]).toContain('original rebuild-old, replacement dev');
            expect(technology.asked()).not.toContain('delete rebuild-old');
        },
    );

    test('a replacement swapped before restoring stopped power is never stopped by name', async () => {
        // Given - a stopped machine needs a temporary boot
        const { host, technology, rebuild } = rebuilding();
        const stop = host.stop.bind(host);
        const identity = technology.identity.bind(technology);
        host.stop = async (context, name) => {
            technology.identity = async (given, id) =>
                id === name ? 'other' : await identity(given, id);
            await stop(context, name);
        };
        const result = await rebuild();
        // Then - no unrelated guest was stopped and no original removed
        expect(result[2]).toContain('replacement uncertain');
        expect(technology.asked().filter((line) => /^(?:delete|stop) /u.test(line))).toStrictEqual(
            [],
        );
    });

    test.each(['base', 'dev'])('a folded alias makes %s ambiguous', async (name) => {
        // Given - a second local name folds to the same disk name
        const { technology, context, rebuild } = rebuilding();
        await technology.create(context, name.toUpperCase(), 'base');
        const before = technology.asked();
        const result = await rebuild();
        // Then - neither ambiguity permits cloning
        expect(result[0]).not.toBe(0);
        expect(technology.asked()).toStrictEqual(before);
    });

    test('a stale image claim at the destination refuses before creation', async () => {
        // Given - moving a replacement to the original id would expose it to image deletion
        const { technology, rebuild, shelf } = rebuilding();
        plant(shelf, { name: 'dev', source: base, fetched: '' });
        const result = await rebuild();
        // Then - the collision is never carried to the replacement
        expect(result[0]).not.toBe(0);
        expect(technology.asked()).toStrictEqual([]);
    });
});
