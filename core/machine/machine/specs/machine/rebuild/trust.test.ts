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

function records({ shelf, context }: Setup) {
    return Promise.all([
        shelf.get(context, 'machine.images', 'base'),
        shelf.get(context, 'machine.machines', 'dev'),
    ]);
}

describe('trust', () => {
    test.each(['different', 'missing', 'unreadable'])('refuses a %s image identity twice without changing either record', async (kind) => {
        const setup = rebuilding(true, another);
        const { shelf, technology, given, rebuild } = setup;
        plant(shelf, { name: 'base', source: base, fetched: '2026-01-01T00:00:00Z', guest: 'expected' });
        technology.identity = async () => {
            if (kind === 'unreadable') {
                throw new Error('identity unavailable');
            }
            return await Promise.resolve(kind === 'missing' ? '' : 'different');
        };
        const before = await records(setup);
        const refused = [2, '', 'machine.no-image: base'];
        expect(await rebuild()).toStrictEqual(refused);
        expect(await records(setup)).toStrictEqual(before);
        const host = owned(technology, shelf);
        Object.assign(host, {volume: setup.host.volume}, forRebuild(shelf, host.open));
        expect(await again({...setup, host}, given)).toStrictEqual(refused);
        expect(await records(setup)).toStrictEqual(before);
        expect(technology.asked()).toStrictEqual([]);
    });

    test.each([true, false])('checks the program by id before restoring running=%s', async (running) => {
        const setup = rebuilding(running, another);
        const { host, context, technology, shelf } = setup;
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
        expect(result[2]).toBe('');
        expect(calls).toStrictEqual(['dev', guest.print]);
        expect(guest.asked).toStrictEqual([hello()]);
        expect([record?.host_key, record?.operation ?? '', program.reads()]).toStrictEqual([pinned, '', 0]);
        expect(fleet.map(({id,name,state})=>[id,name,state])).toStrictEqual([['dev','Workshop',running?'running':'stopped']]);
    });

    test.each(['busy', 'interrupted'])('the original still refuses a changed key after %s removal', async (kind) => {
        const { technology, shelf, context, rebuild, controller } = rebuilding(true, another);
        technology.delete = async () => {
            if (kind === 'interrupted') {
                controller.abort();
            }
            throw new Error(kind);
        };
        const result = await rebuild();
        const reopened = owned(technology, shelf);
        const root = {...context, signal: new AbortController().signal};
        const [original] = await reopened.book.get(root, 'rebuild-old');
        expect(result[2]).toContain('original rebuild-old, replacement dev');
        expect(original?.host_key).toBe(another);
        await expect(reopened.start(root,'rebuild-old')).rejects.toThrow('host key');
        expect(await reopened.pinned(root,'rebuild-old')).toBe(fingerprint(another));
        expect((await reopened.machines(root)).map(one=>one.id)).toStrictEqual(['dev','rebuild-old']);
    });

    test('a failed final SSH rewrite warns only after the old disk has gone', async () => {
        const {host, technology, context, rebuild} = rebuilding(true,another);
        const warnings: string[] = [];
        host.forget = {forget: async () => {await Promise.resolve();}, warn: title => {warnings.push(title);}};
        host.spell = async () => {
            const [next] = await host.book.get(context,'dev');
            if (next?.host_key === pinned) {
                throw new Error('cannot rewrite');
            }
        };
        const result = await rebuild();
        expect(result[0]).toBe(0);
        expect(technology.asked()).toContain('delete rebuild-old');
        expect(warnings).toStrictEqual(['Original disk removed']);
        expect((await host.book.get(context,'rebuild-old'))[1]).toBe(false);
    });
});
