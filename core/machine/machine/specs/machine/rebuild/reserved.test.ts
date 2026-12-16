import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { base, code, images, plant } from '../../../../image/specs/image/__setup__/images.ts';
import { over } from '../../../composition.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { another, owned } from '../__setup__/owned.ts';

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
