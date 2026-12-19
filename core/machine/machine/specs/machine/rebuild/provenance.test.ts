import { Program } from '../../../../../kernel/command/command.ts';
import {
    base,
    bookOn,
    builder,
    forRebuild,
    from,
    images,
    pinned,
    plant,
    reclaimable,
} from '../../../../image/specs/image/__setup__/images.ts';
import { over } from '../../../composition.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { owned, printed, sudoer } from '../__setup__/owned.ts';

type Setup = ReturnType<typeof rebuilding>;

async function reopen({ context, technology, shelf, host, given }: Setup) {
    const next = owned(technology, shelf);
    Object.assign(
        next,
        { volume: host.volume, keys: host.keys, locks: host.locks },
        forRebuild(shelf, next.open),
    );
    const { calls } = over(next, [], given);
    return await new Program({ calls, name: 'spwn' }).told(context, [
        'machines',
        'rebuild',
        'dev',
        '--confirm',
        'dev',
    ]);
}

async function substituted() {
    const setup = rebuilding(false, '', 256);
    const { host, answers, technology, context, shelf } = setup;
    answers.free = 300_000_000_000;
    answers.image = 'macos';
    await technology.create(context, 'macos', 'base');
    technology
        .mac('macos')
        .leases('rebuild-new', 'behind', '192.168.64.5')
        .answers('as-root', { exit: 0, output: printed });
    host.root = sudoer;
    host.locks = async () => await Promise.resolve(true);
    host.keys = {
        install: async () => await Promise.resolve([]),
        prove: async () => {
            await Promise.resolve();
        },
    };
    plant(shelf, {
        name: 'macos',
        source: pinned,
        fetched: '2026-01-01T00:00:00Z',
        guest: 'other-disk',
    });
    return setup;
}

describe('provenance', () => {
    test.each(['list', 'show', 'upkeep'])(
        'a mismatch stays refused after %s and reopening',
        async (read) => {
            // Given - a local guest replaced a completed system image
            const setup = await substituted();
            const { technology, context, shelf, rebuild } = setup;
            const before = technology.asked();
            const expected = [2, '', 'machine.no-image: macos'] as const;
            const first = await rebuild();
            const inventory = images(technology, shelf);
            if (read === 'show') {
                await inventory.show(context, { image: 'macos' });
            } else if (read === 'list') {
                await inventory.list(context, {});
            } else {
                await reclaimable({
                    shelf,
                    open: setup.host.open,
                    clock: setup.host.clock,
                    builds: {},
                    recipes: undefined,
                }).candidates(context);
            }
            const [record] = await bookOn(shelf).get(context, 'macos');
            const retry = await reopen(setup);
            // Then - withdrawing evidence cannot enable a clone, a stop or a deletion
            expect(first).toStrictEqual(expected);
            expect(record?.guest).toBeUndefined();
            expect(retry).toStrictEqual(expected);
            expect(technology.asked()).toStrictEqual(before);
        },
    );

    test('a legacy fetch can be replaced after its guest is moved aside without trusting or removing it', async () => {
        // Given - a fetch from before guest identities were recorded
        const setup = await substituted();
        const { technology, shelf, context, rebuild } = setup;
        plant(shelf, { name: 'macos', source: pinned, fetched: '2026-01-01T00:00:00Z' });
        const before = await technology.identity(context, 'macos');
        const refused = await rebuild();
        // Then - a fresh pinned fetch has its own identity and the unknown disk survives
        expect(refused).toStrictEqual([2, '', 'machine.no-image: macos']);
        expect(technology.asked()).toStrictEqual(['create macos base']);
        await technology.rename(context, 'macos', 'inspect');
        const updated = await images(technology, shelf).update(context, { image: 'macos' });
        const [record] = await bookOn(shelf).get(context, 'macos');
        const result = await reopen(setup);
        const preserved = await technology.identity(context, 'inspect');
        const now = await technology.identity(context, 'macos');
        expect(updated.fetched).toStrictEqual(['macos']);
        expect([record?.guest, preserved]).toStrictEqual([now, before]);
        expect(result[2]).toBe('');
    });

    test('a built image has its own identity from completion and cannot be substituted', async () => {
        // Given - an image built on this host from a pinned base
        const setup = rebuilding(false, '', 50);
        const { technology, shelf, context, answers, rebuild } = setup;
        const file = 'machines/custom.yaml';
        const [building] = builder(technology, shelf, new Map([[file, from(base)]]));
        await building.build(context, { machinefile: file });
        const [record] = await bookOn(shelf).get(context, 'custom');
        const id = await technology.identity(context, 'custom');
        answers.image = 'custom';
        const ok = await rebuild();
        await technology.rename(context, 'custom', 'inspect');
        await technology.create(context, 'custom', 'base');
        const journal = technology.asked();
        const result = await reopen(setup);
        // Then - even a real build record cannot vouch for a different guest
        expect(record?.guest).toBe(id);
        expect(ok[2]).toBe('');
        expect(result).toStrictEqual([2, '', 'machine.no-image: custom']);
        expect(technology.asked()).toStrictEqual(journal);
    });
});
