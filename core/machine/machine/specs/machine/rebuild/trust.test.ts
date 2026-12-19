import { Program } from '../../../../../kernel/command/command.ts';
import { base, forRebuild, plant } from '../../../../image/specs/image/__setup__/images.ts';
import { over } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';
import { hello, programPath } from '../../../internal/domain/program.ts';
import { fingerprint } from '../../../internal/infrastructure/own/lockdown.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { built, Guest, shippedOf } from '../__setup__/guest.ts';
import { another, owned, pinned } from '../__setup__/owned.ts';

type Setup = ReturnType<typeof rebuilding>;

async function again(setup: Setup, given: Given) {
    const { context, host } = setup;
    const { calls } = over(host, [], given);
    const program = new Program({ calls, name: 'spwn' });
    return await program.told(context, ['machines', 'rebuild', 'dev', '--confirm', 'dev']);
}

async function records({ shelf, context }: Setup) {
    return await Promise.all([
        shelf.get(context, 'machine.images', 'base'),
        shelf.get(context, 'machine.machines', 'dev'),
    ]);
}

describe('trust', () => {
    test.each(['different', 'missing', 'unreadable'])(
        'refuses a %s image identity twice without changing either record',
        async (kind) => {
            // Given - the image record requires an identity the local guest cannot prove
            const setup = rebuilding(true, another);
            const { shelf, technology, given, rebuild } = setup;
            plant(shelf, {
                name: 'base',
                source: base,
                fetched: '2026-01-01T00:00:00Z',
                guest: 'expected',
            });
            technology.identity = async () => {
                if (kind === 'unreadable') {
                    throw new Error('identity unavailable');
                }
                return await Promise.resolve(kind === 'missing' ? '' : 'different');
            };
            const before = await records(setup);
            const refused = [2, '', 'machine.no-image: base'] as const;
            // Then - both attempts refuse and leave the records untouched
            const first = await rebuild();
            const after = await records(setup);
            expect(first).toStrictEqual(refused);
            expect(after).toStrictEqual(before);
            const host = owned(technology, shelf);
            Object.assign(host, { volume: setup.host.volume }, forRebuild(shelf, host.open));
            const retry = await again({ ...setup, host }, given);
            const last = await records(setup);
            expect(retry).toStrictEqual(refused);
            expect(last).toStrictEqual(before);
            expect(technology.asked()).toStrictEqual([]);
        },
    );

    test.each([true, false])(
        'checks the program by id before restoring running=%s',
        async (running) => {
            // Given - a renamed machine already answers this build’s version
            const setup = rebuilding(running, another);
            const { host, context, technology, shelf } = setup;
            plant(shelf, {
                name: 'base',
                source: base,
                fetched: '2026-01-01T00:00:00Z',
                guest: 'expected',
            });
            const identity = technology.identity.bind(technology);
            technology.identity = async (given, id) =>
                id === 'base' ? 'expected' : await identity(given, id);
            const program = shippedOf('1.2.3');
            const guest = new Guest(fingerprint(pinned)).lay(programPath, built(program.version));
            const calls: string[] = [];
            const result = await again(setup, {
                ...setup.given,
                programs: new Map([['linux', program]]),
                made: host.made.bind(host),
                booted: {
                    pinned: host.pinned.bind(host),
                    dial: async (_context, id, key) => {
                        calls.push(id, key);
                        return await Promise.resolve(guest);
                    },
                },
            });
            const reopened = owned(technology, shelf);
            const [record] = await reopened.book.get(context, 'dev');
            const fleet = await reopened.machines(context);
            // Then - the version check uses its id and the new pin survives reopen
            expect(result[2]).toBe('');
            expect(calls).toStrictEqual(['dev', guest.print]);
            expect(guest.asked).toStrictEqual([hello()]);
            expect([record?.host_key, record?.operation ?? '', program.reads()]).toStrictEqual([
                pinned,
                '',
                0,
            ]);
            expect(fleet.map(({ id, name, state }) => [id, name, state])).toStrictEqual([
                ['dev', 'Workshop', running ? 'running' : 'stopped'],
            ]);
        },
    );

    test.each(['busy', 'interrupted'])(
        'the original still refuses a changed key after %s removal',
        async (kind) => {
            // Given - deletion leaves the original guest behind
            const { technology, shelf, context, rebuild, controller } = rebuilding(true, another);
            technology.delete = async () => {
                if (kind === 'interrupted') {
                    controller.abort();
                }
                throw new Error(kind);
            };
            const result = await rebuild();
            const reopened = owned(technology, shelf);
            const root = { ...context, signal: new AbortController().signal };
            const [original] = await reopened.book.get(root, 'rebuild-old');
            // Then - the original still requires its own key
            expect(result[2]).toContain('original rebuild-old, replacement dev');
            expect(original?.host_key).toBe(another);
            const refusal = await reopened.start(root, 'rebuild-old').catch(String);
            const print = await reopened.pinned(root, 'rebuild-old');
            expect(refusal).toContain('host key');
            expect(print).toBe(fingerprint(another));
            const machines = await reopened.machines(root);
            expect(machines.map((one) => one.id)).toStrictEqual(['dev', 'rebuild-old']);
        },
    );

    test('a failed final SSH rewrite warns only after the old disk has gone', async () => {
        // Given - publishing the verified pin fails
        const { host, technology, context, rebuild } = rebuilding(true, another);
        const warnings: string[] = [];
        host.forget = {
            forget: async () => {
                await Promise.resolve();
            },
            warn: (title) => {
                warnings.push(title);
            },
        };
        host.spell = async () => {
            const [next] = await host.book.get(context, 'dev');
            if (next?.host_key === pinned) {
                throw new Error('cannot rewrite');
            }
        };
        const result = await rebuild();
        // Then - the completed switch stands with a warning
        expect(result[0]).toBe(0);
        expect(technology.asked()).toContain('delete rebuild-old');
        expect(warnings).toStrictEqual(['Original disk removed']);
        const [, found] = await host.book.get(context, 'rebuild-old');
        expect(found).toBe(false);
    });
});
