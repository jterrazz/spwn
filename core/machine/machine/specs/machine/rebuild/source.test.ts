import { base, plant } from '../../../../image/specs/image/__setup__/images.ts';
import { store } from '../../../internal/infrastructure/own/record.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { another } from '../__setup__/owned.ts';

describe('source', () => {
    test.each(['unrecorded', 'unfinished', 'machine', 'absent', 'unchecked'])(
        'rejects the %s source before any change',
        async (kind) => {
            // Given - all but the absent guest exist locally and only dev has both kinds of record
            const { answers, context, host, rebuild, shelf, technology } = rebuilding(
                true,
                another,
            );
            const name = kind === 'machine' ? 'dev' : kind;
            if (kind === 'unchecked') {
                host.holds = undefined;
            }
            if (kind === 'unrecorded' || kind === 'unfinished' || kind === 'unchecked') {
                await technology.create(context, name, 'base');
            }
            if (kind !== 'unrecorded') {
                plant(shelf, {
                    name,
                    source: base,
                    guest:
                        kind === 'absent' ? 'absent-id' : await technology.identity(context, name),
                    fetched: kind === 'unfinished' ? '' : '2026-01-01T00:00:00Z',
                });
            }
            const create = host.create.bind(host);
            let attempts = 0;
            host.create = async (given, order) => {
                attempts += 1;
                return await create(given, order);
            };
            answers.image = name;
            const before = await shelf.get(context, store.name, 'dev');
            const journal = technology.asked();
            const result = await rebuild();
            const after = await shelf.get(context, store.name, 'dev');
            // Then - no guest was created, stopped, moved or deleted and the original record is identical
            expect(result).toStrictEqual([2, '', `machine.no-image: ${name}`]);
            expect(technology.asked()).toStrictEqual(journal);
            expect(after).toStrictEqual(before);
            expect(attempts).toBe(0);
        },
    );

    test('an unreadable final mark warns the owner that cleanup could still delete the disk', async () => {
        // Given - the last write and read both fail
        const { host, rebuild, shelf, technology } = rebuilding();
        const warnings: string[] = [];
        host.forget = {
            forget: async () => {
                await Promise.resolve();
            },
            warn: (title) => {
                warnings.push(title);
            },
        };
        const put = shelf.put.bind(shelf);
        shelf.put = async (context, book, id, bytes) => {
            await put(context, book, id, bytes);
            if (id === 'dev' && technology.asked().includes('delete rebuild-old')) {
                shelf.get = async () => await Promise.reject(new Error('unreadable'));
                throw new Error('acknowledgement lost');
            }
        };
        const result = await rebuild();
        // Then - never claim the replacement was kept
        expect(warnings).toStrictEqual(['Throwaway mark uncertain']);
        expect(result).toStrictEqual([
            0,
            '{"id":"dev","name":"Workshop","state":"stopped","disk":40,"ephemeral":true}\n',
            '',
        ]);
    });

    test('a mark that landed before the write failed is reported as a throwaway', async () => {
        // Given - the shelf commits the last write but loses the acknowledgement
        const { context, host, rebuild, shelf, technology, ask } = rebuilding();
        const warnings: string[] = [];
        host.forget = {
            forget: async () => {
                await Promise.resolve();
            },
            warn: (title) => {
                warnings.push(title);
            },
        };
        const put = shelf.put.bind(shelf);
        shelf.put = async (given, book, id, bytes) => {
            await put(given, book, id, bytes);
            if (id === 'dev' && technology.asked().includes('delete rebuild-old')) {
                throw new Error('acknowledgement lost');
            }
        };
        const result = await rebuild();
        const [record] = await host.book.get(context, 'dev');
        const cleaned = await ask('cleanup', '--yes');
        // Then - the answer and cleanup agree and the warning never says kept
        expect(result).toStrictEqual([
            0,
            '{"id":"dev","name":"Workshop","state":"stopped","disk":40,"ephemeral":true}\n',
            '',
        ]);
        expect(record?.ephemeral).toBe(true);
        expect(warnings).toStrictEqual(['Throwaway mark restored']);
        expect(cleaned).toStrictEqual([0, '{"deleted":["dev"],"running":[]}\n', '']);
    });
});
