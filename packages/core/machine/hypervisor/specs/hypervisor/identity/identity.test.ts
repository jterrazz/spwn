import { background } from '../../../../../kernel/confirmation/context.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { provedBy } from '../../../contract/hypervisor.ts';
import { bearer, identity } from '../../../internal/infrastructure/tart/identity.ts';

const context = background();
const folder = 'vms/vms/dev';
const marker = `${folder}/.spwn-guest`;
const image = `${folder}/disk.img`;

async function diskChanged() {
    // Given - a disk and an identity issued for its current guest
    const place = await disk();
    const { files } = place.lay(image, 'one', 0o600);
    const read = async (issue = false) => await identity(context, files, 'dev', issue);
    const issued = await read(true);
    const fresh = await read();
    const prior = await files.read(context, image, 10);

    // When - replace the disk, request a new identity and empty its marker
    await files.write(context, image, {
        data: new TextEncoder().encode('two'),
        mode: 0o600,
        seen: prior.seen,
    });
    const other = await read();
    const renewed = await read(true);
    place.lay(marker, '', 0o600);

    // Then - the identity is stable until replacement and an empty marker authorizes nothing
    expect([
        issued.length > 0,
        issued === fresh,
        issued !== other,
        other !== renewed,
        await read(),
    ]).toStrictEqual([true, true, true, true, '']);
}

async function linked() {
    // Given - the disk path links to an unrelated file
    const place = await disk();
    place.lay('other', 'unrelated', 0o600).link(image, '../../other');
    const outcome = await identity(context, place.files, 'dev', true).catch(() => 'refused');

    // Then - identity issuance fails without leaving a marker
    expect([outcome, place.there(marker)]).toStrictEqual(['refused', false]);
}

// value: what is said of a guest gone from `dev` whose mark was read while it stood there, over what is laid since.
async function gone(
    change: (place: Awaited<ReturnType<typeof disk>>, mark: Uint8Array) => unknown,
) {
    const place = await disk();
    const { files } = place.lay(image, 'one', 0o600);
    const kept = await identity(context, files, 'dev', true);
    const { bytes } = await files.read(context, marker, 64);
    const after = await disk();
    change(after, bytes);
    return await bearer(context, after.files, 'dev', kept).catch(() => 'cannot tell');
}

describe('identity', () => {
    test('a disk made later under the numbers of the first is told from it', async () => {
        // Given - a file system that gives the numbers of a removed disk to the next one
        const place = await disk();
        const { files } = place.lay(image, 'one', 0o600);
        const at = async (born: bigint) => {
            Object.assign(files, { fileBorn: async () => await Promise.resolve(born) });
            return await identity(context, files, 'dev');
        };
        await identity(context, files, 'dev', true);

        // When - it is read of the first disk, twice, then of the next
        const [first, again, next] = [await at(70n), await at(70n), await at(80n)];

        // Then - only the next is another
        expect([provedBy(first, again), provedBy(first, next)]).toStrictEqual(['same', 'unproved']);
    });

    test('a guest gone from its name is told by its mark alone, and what cannot be read is no answer', async () => {
        // Given - a store with another guest, one with the guest renamed, one with its folder left, and no store
        const other = await gone((place) => place.lay('vms/vms/lab/disk.img', 'two', 0o600));
        const renamed = await gone((place, mark) =>
            place.lay('vms/vms/lab/.spwn-guest', mark, 0o600),
        );
        const left = await gone((place) => place.lay('vms/vms/dev/config.json', '{}', 0o600));

        // When - there is no store at all
        const none = await gone(() => undefined);

        // Then - only the first is gone, the second has its new name, and the two others cannot be told
        expect([other, renamed, left, none]).toStrictEqual([
            '',
            'lab',
            'cannot tell',
            'cannot tell',
        ]);
    });

    test('a replaced disk or marker invalidates the original guest identity', diskChanged);

    test('a link cannot provide disk identity', linked);
});
