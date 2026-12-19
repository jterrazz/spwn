import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { base, plant } from '../../../../image/specs/image/__setup__/images.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { another, owned } from '../__setup__/owned.ts';

type Setup = ReturnType<typeof rebuilding>;
const spare = 'rebuild-old';
const fresh = 'rebuild-new';

function substitute({ technology }: Setup, name: string, guest = 'substitute') {
    const identity = technology.identity.bind(technology);
    technology.identity = async (context, id) =>
        id === name ? guest : await identity(context, id);
}

function change(setup: Setup, step: string) {
    const { host, shelf, technology } = setup;
    const create = host.create.bind(host);
    const stop = host.stop.bind(host);
    const put = shelf.put.bind(shelf);
    const rename = technology.rename.bind(technology);
    host.create = async (context, order) => {
        if (step === 'source') {
            substitute(setup, 'base');
        }
        if (step === 'withdraw') {
            plant(shelf, { name: 'base', source: base, fetched: '2026-01-01T00:00:00Z' });
        }
        if (step === 'original') {
            substitute(setup, 'dev');
        }
        return await create(context, order);
    };
    host.stop = async (context, id) => {
        if (step === 'stop') {
            substitute(setup, 'dev');
        }
        await stop(context, id);
    };
    shelf.put = async (context, book, id, bytes) => {
        await put(context, book, id, bytes);
        if (step === 'first' && id === spare) {
            substitute(setup, 'dev');
        }
        if (
            step === 'second' &&
            id === 'dev' &&
            technology.asked().includes('rename dev rebuild-old')
        ) {
            substitute(setup, fresh);
        }
        if (technology.asked().includes('boot dev') && id === 'dev') {
            if (step === 'remove') {
                substitute(setup, spare);
            }
            if (step === 'verified') {
                substitute(setup, 'dev');
            }
        }
    };
    technology.rename = async (context, from, to) => {
        await rename(context, from, to);
        if (step === 'moved' && to === spare) {
            substitute(setup, spare);
        }
        if (step === 'boot' && to === 'dev') {
            substitute(setup, 'dev');
        }
    };
}

function conditional({ host, technology }: Setup, expected: string[]) {
    const { open } = host;
    host.open = async (context) => {
        const opened = await open(context);
        const remove = opened.delete.bind(opened);
        return Object.assign(opened, {
            delete: async (given: Context, id: string, guest?: string) => {
                expected.push(guest ?? '');
                await technology.rename(given, id, 'inspect');
                await technology.create(given, id, 'base');
                await remove(given, id, guest);
            },
        });
    };
}

describe('disks', () => {
    test.each(['missing', 'different', 'unreadable', 'withdrawn', 'empty'])(
        'an original with %s evidence cannot authorize even the clone',
        async (kind) => {
            // Given - the recording and the local identity cannot both vouch for the original
            const setup = rebuilding(true);
            const { host, context, technology, rebuild } = setup;
            const [old] = await host.book.get(context, 'dev');
            if (!old) {
                throw new Error('missing original');
            }
            if (kind === 'withdrawn' || kind === 'missing') {
                await host.book.put(
                    context,
                    'dev',
                    written({ ...old, guest: '', completed: kind === 'withdrawn' ? '' : old.made }),
                );
            } else if (kind === 'unreadable') {
                const identity = technology.identity.bind(technology);
                technology.identity = async (given, id) => {
                    if (id === 'dev') {
                        throw new Error('unreadable');
                    }
                    return await identity(given, id);
                };
            } else {
                substitute(setup, 'dev', kind === 'empty' ? '' : 'different');
            }
            let attempts = 0;
            const create = host.create.bind(host);
            host.create = async (given, order) => {
                attempts += 1;
                return await create(given, order);
            };
            const before = await host.book.get(context, 'dev');
            const result = await rebuild();
            const after = await host.book.get(context, 'dev');
            // Then - proof failure leaves the machine and its record alone
            expect(result[2]).toContain('machine.host-failed');
            expect(technology.asked()).toStrictEqual([]);
            expect(after).toStrictEqual(before);
            expect(attempts).toBe(0);
        },
    );

    test('a moved guest must prove its identity before the original id is reassigned', async () => {
        // Given - the rename returns success but the guest at the destination is different
        const setup = rebuilding();
        change(setup, 'moved');
        const result = await setup.rebuild();
        const [dev] = await setup.host.book.get(setup.context, 'dev');
        // Then - the original record still holds its own identity and both possible names are shown
        expect(result[2]).toContain('original uncertain (dev or rebuild-old)');
        expect(dev?.guest).toBe('original-disk');
    });

    test('the original must be verified before even requesting conditional removal', async () => {
        // Given - substitution happens after the final verification write
        const setup = rebuilding(true);
        const { host } = setup;
        const { open } = host;
        const requests: string[] = [];
        host.open = async (context) => {
            const opened = await open(context);
            const remove = opened.delete.bind(opened);
            return Object.assign(opened, {
                delete: async (given: Context, id: string, expected?: string) => {
                    requests.push(id);
                    await remove(given, id, expected);
                },
            });
        };
        change(setup, 'remove');
        const result = await setup.rebuild();
        // Then - the outer check fails before the port has to protect the spare
        expect(result[2]).toContain('original uncertain (rebuild-old)');
        expect(requests).toStrictEqual([]);
    });

    test.each([
        ['source', 'create'],
        ['withdraw', 'create'],
        ['original', 'create'],
        ['stop', 'stop'],
        ['first', 'rename dev'],
        ['second', 'rename rebuild-new'],
        ['moved', 'rename rebuild-new'],
        ['boot', 'boot'],
        ['remove', 'delete'],
        ['verified', 'delete'],
    ])('substitution at %s prevents %s', async (step, forbidden) => {
        // Given - the recorded or local identity changes between admission and the next act
        const setup = rebuilding(true);
        change(setup, step);
        const result = await setup.rebuild();
        const journal = setup.technology.asked();
        // Then - a name alone never authorizes that act or cleanup
        expect(result[0]).not.toBe(0);
        expect(
            journal.filter((line) => line.startsWith(forbidden) || line.startsWith('delete')),
        ).toStrictEqual([]);
        const required = forbidden === 'create' ? [] : ['original ', 'replacement ', 'uncertain'];
        expect(required.filter((phrase) => !result[2].includes(phrase))).toStrictEqual([]);
    });

    test.each(['missing', 'same', 'changed'])(
        'a %s replacement identity refuses before any unsafe cleanup',
        async (kind) => {
            // Given - the new disk cannot be identified, repeats an identity, or changes during resize
            const setup = rebuilding(true);
            const { technology, rebuild, host, context } = setup;
            if (kind === 'changed') {
                technology.resize = async () => {
                    substitute(setup, fresh);
                    await Promise.reject(new Error('resize refused'));
                };
            } else {
                substitute(setup, fresh, kind === 'same' ? 'original-disk' : '');
            }
            const result = await rebuild();
            const [pending] = await host.book.get(context, fresh);
            // Then - no name-only removal of the new guest, no stop and no ordinary boot
            expect(result[2]).toContain('replacement uncertain');
            expect(result[2]).toContain(fresh);
            expect(technology.asked()).toStrictEqual(['create rebuild-new base']);
            expect(pending?.operation).toMatch(/^rebuild:/u);
        },
    );

    test.each(['rollback', 'removal'])(
        'the conditional delete for %s will not collect a guest swapped inside the port',
        async (step) => {
            // Given - after the last application check the requested name changes hands
            const setup = rebuilding();
            const { technology, context, rebuild } = setup;
            const expected: string[] = [];
            conditional(setup, expected);
            if (step === 'rollback') {
                technology.resize = async () => {
                    await Promise.reject(new Error('resize failed'));
                };
            }
            const result = await rebuild();
            const moved = await technology.identity(context, 'inspect');
            // Then - delete carried exactly the identity that moved away
            expect(expected).toStrictEqual([moved]);
            expect(technology.asked().filter((line) => line.startsWith('delete'))).toStrictEqual(
                [],
            );
            expect(result[2]).toContain('uncertain');
        },
    );

    test('a second rebuild uses the new disk and completion while preserving the follow creation', async () => {
        // Given - two successful replacements print different keys
        const { technology, shelf, context, rebuild, host } = rebuilding();
        const first = await rebuild();
        const [one] = await owned(technology, shelf).book.get(context, 'dev');
        const original = await technology.identity(context, 'dev');
        technology.answers('/bin/cat', { exit: 0, output: another });
        Object.assign(host, { clock: () => new Date('2026-01-05T00:00:00Z') });
        const second = await rebuild();
        const [two] = await owned(technology, shelf).book.get(context, 'dev');
        const latest = await technology.identity(context, 'dev');
        // Then - each replacement has independent upkeep credentials at the same creation
        expect([first[2], second[2]]).toStrictEqual(['', '']);
        expect(original).not.toBe(latest);
        const kept = { id: 'dev', made: '2026-01-01T00:00:00Z', ephemeral: true };
        expect(one).toMatchObject({
            ...kept,
            guest: original,
            completed: '2026-01-03T00:00:00.000Z',
        });
        expect(two).toMatchObject({
            ...kept,
            guest: latest,
            completed: '2026-01-05T00:00:00.000Z',
        });
    });
});
