import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { argsOf, none, told } from '../../../__tests__/hypervisor/told.ts';

const context = background();

// value: a boot onto en1 of the mini's Wi-Fi, its table read at the boot, and the address it kept.
const boot = {
    at: 1_765_400_000_000,
    atBoot: [{ address: '192.168.1.1', expires: 0 }],
    kept: '192.168.1.1',
    onto: 'en1',
};

describe('boots', () => {
    afterEach(settled);

    test("a boot onto the network kept for a guest is written in the engine's folder of data, closed to others, and read back by a technology opened again over that folder", async () => {
        // Given - a technology over a folder of data, which keeps the boot of dev
        const [technology, runner] = told(none);
        const folder = await disk();
        technology.reads(folder.files);
        await technology.keep(context, 'dev', boot);

        // When - a technology opened again over the same folder reads it
        const [again] = told(none);
        again.reads(folder.files);
        const read = await again.kept(context, 'dev');

        // Then - the same boot, in a file of mode 0600 under `boots/`, and `tart` ran nothing
        expect([read, folder.modeOf('boots/dev'), argsOf(runner)]).toStrictEqual([boot, 0o600, []]);
    });

    test('a boot kept for a guest is forgotten when it is kept as none, and a guest never kept, or a technology with no folder of data, reads none', async () => {
        // Given - a boot of dev kept, then kept as none; and a technology handed no folder of data
        const [technology] = told(none);
        const [unread] = told(none);
        const folder = await disk();
        technology.reads(folder.files);
        await technology.keep(context, 'dev', boot);
        await technology.keep(context, 'dev', undefined);
        await unread.keep(context, 'dev', boot);

        // When - dev and lab are read on the first, dev on the second
        const read = [
            await technology.kept(context, 'dev'),
            await technology.kept(context, 'lab'),
            await unread.kept(context, 'dev'),
        ];

        // Then - none each time, and no file left for dev
        expect([read, folder.there('boots/dev')]).toStrictEqual([
            [undefined, undefined, undefined],
            false,
        ]);
    });

    test('a guest deleted takes its kept boot with it, so a guest made again under its name reads none (FORGET-ON-DELETE)', async () => {
        // Given - a boot of dev kept in the folder of data
        const [technology] = told(none);
        const folder = await disk();
        technology.reads(folder.files);
        await technology.keep(context, 'dev', boot);

        // When - dev is deleted
        await technology.delete(context, 'dev');

        // Then - no boot of dev is read, and no file is left for it
        expect([await technology.kept(context, 'dev'), folder.there('boots/dev')]).toStrictEqual([
            undefined,
            false,
        ]);
    });

    test.each([
        ['words that are no JSON', 'not json'],
        ['an address that is no dotted address', JSON.stringify({ ...boot, kept: '-f' })],
        ['an interface that is no name', JSON.stringify({ ...boot, onto: '-b en1' })],
        ['a time of the boot that is no number', JSON.stringify({ ...boot, at: '1765400000000' })],
        [
            'an entry of the table with no time left',
            JSON.stringify({ ...boot, atBoot: [{ address: '192.168.1.1' }] }),
        ],
    ])('a file of a kept boot that holds %s is read as none, never a guess', async (_, written) => {
        // Given - a file of dev's boot that holds what is given
        const [technology] = told(none);
        const folder = await disk();
        folder.lay('boots/dev', written, 0o600);
        technology.reads(folder.files);

        // When - dev's boot is read
        const read = await technology.kept(context, 'dev');

        // Then - none
        expect(read).toBeUndefined();
    });
});
