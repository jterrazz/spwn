import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { base, code, images, plant } from '../../../../image/specs/image/__setup__/images.ts';
import { over } from '../../../composition.ts';
import { fingerprint } from '../../../internal/infrastructure/own/lockdown.ts';
import { store } from '../../../internal/infrastructure/own/record.ts';
import { Verification } from '../../../internal/infrastructure/own/renewal.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { another, owned, pinned } from '../__setup__/owned.ts';

async function interrupted() {
    const setup = rebuilding(true, another);
    const { shelf, technology } = setup;
    const names = ['rebuild-new', 'rebuild-old'].flatMap((id) => [id, `${id}-2`, `${id}-3`]);
    for (const name of names) {
        plant(shelf, {
            name,
            machinefile: `${name}.yaml`,
            source: base,
            system: 'linux',
            fetched: name.endsWith('-3') ? '' : '2026-01-01T00:00:00Z',
        });
    }
    const rename = technology.rename.bind(technology);
    technology.rename = async (context, from, to) => {
        await rename(context, from, to);
        throw new Error('first move interrupted');
    };
    const result = await setup.rebuild();
    const context = background();
    const again = owned(technology, shelf);
    const { calls } = over(again, []);
    const program = new Program({ calls, name: 'spwn' });
    return { result, context, again, program, names, shelf, technology };
}

describe('reserved', () => {
    test('only the verifying call can read a candidate until it commits', async () => {
        // Given - the boot has read the key and has not yet finished
        const { rebuild, host, context, shelf, technology } = rebuilding(false, another);
        const [old] = await host.book.get(context, 'dev');
        if (!old) {
            throw new Error('missing original');
        }
        const different = new Verification(old).boot(context);
        const seen: string[] = [];
        const start = host.start.bind(host);
        host.start = async (boot, id) => {
            await start(boot, id);
            const outsider = owned(technology, shelf);
            seen.push(
                await host.pinned(boot, id),
                await code(outsider.pinned(context, id)),
                await code(outsider.pinned(different, id)),
                String(await outsider.pinnedKey(context, pinned)),
            );
        };
        const result = await rebuild();
        const final = await host.pinned(context, 'dev');
        // Then - another engine and an unrelated rebuild cannot use the provisional pin
        expect(result[0]).toBe(0);
        expect(seen).toStrictEqual([
            fingerprint(pinned),
            'machine.unpinned',
            'machine.unpinned',
            'false',
        ]);
        expect(final).toBe(fingerprint(pinned));
    });

    test('a second rebuild cannot promote the refused clone to an original', async () => {
        // Given - no verification survived the failed boot
        const { technology, rebuild } = rebuilding(true, another);
        technology.answers('/bin/cat', { exit: 0, output: another });
        const failed = await rebuild();
        const before = technology.asked();
        const refused = await rebuild();
        // Then - neither existing guest moves again
        expect(failed[2]).toContain('the replacement needs a new host key');
        expect(refused[2]).toContain('unverified replacement');
        expect(technology.asked()).toStrictEqual(before);
    });

    test('a damaged machine record still reserves its key', async () => {
        // Given - the shelf holds damaged records at both temporary names
        const { rebuild, shelf, technology } = rebuilding();
        shelf.plant(store.name, 'rebuild-new', new Uint8Array([0]));
        shelf.plant(store.name, 'rebuild-old', new Uint8Array([0]));
        const result = await rebuild();
        // Then - the untouched keys force new names
        expect(result[2]).toBe('');
        expect(technology.asked().filter((line) => line.startsWith('rename '))).toStrictEqual([
            'rename dev rebuild-old-2',
            'rename rebuild-new-2 dev',
        ]);
    });

    test('failure to read reserved names leaves the machine untouched', async () => {
        // Given - no reader can tell whether a temporary name belongs to an absent image
        const { host, rebuild, technology } = rebuilding(true);
        host.imageNames = undefined;
        const result = await rebuild();
        // Then - no claim or switch begins
        expect(result[2]).toContain('cannot reserve image names');
        expect(technology.asked()).toStrictEqual([]);
    });

    test('image deletions after reopening cannot collect either disk of an interrupted switch', async () => {
        // Given - completed and unfinished built-image records with no local image at both temporary names and suffixes
        const { result, technology, shelf, names, context, again } = await interrupted();
        const reopened = images(technology, shelf);
        const refusals: string[] = [];
        for (const image of [...names, 'rebuild-new-4', 'rebuild-old-4']) {
            refusals.push(await code(reopened.delete(context, { image })));
        }
        const fleet = await again.machines(context);
        // Then - both disks remain kept under names reserved by no image
        expect(result[2]).toContain('original rebuild-old-4, replacement rebuild-new-4');
        expect(refusals).toStrictEqual(Array.from({ length: 8 }, () => 'image.no-image'));
        expect(technology.asked().filter((line) => line.startsWith('delete '))).toStrictEqual([]);
        expect(fleet.map((one) => [one.id, one.state, one.ephemeral])).toStrictEqual([
            ['rebuild-new-4', 'stopped', false],
            ['rebuild-old-4', 'stopped', false],
        ]);
    });

    test('the temporary replacement is already protected before the second rename', async () => {
        // Given - the original has moved and a replacement still holds its temporary name
        const { context, program, technology, again } = await interrupted();
        const before = technology.asked();
        const result = await program.told(context, ['machines', 'start', 'rebuild-new-4']);
        const [record] = await again.book.get(context, 'rebuild-new-4');
        // Then - it cannot start or publish a key
        expect(result).toStrictEqual([
            2,
            '',
            'machine.unpinned: rebuild-new-4: unverified replacement',
        ]);
        expect(technology.asked()).toStrictEqual(before);
        expect(record?.host_key).toBeUndefined();
    });
});
