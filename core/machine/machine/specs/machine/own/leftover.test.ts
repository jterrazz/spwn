import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { Technology } from '../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { taken } from '../../../contract/modes.ts';
import { proven, unfinished } from '../../../internal/infrastructure/own/holder.ts';
import { markable } from '../../../internal/infrastructure/own/mark.ts';
import { code, keep, owned } from '../__setup__/owned.ts';

const context = background();
const base = 'ghcr.io/cirruslabs/ubuntu@sha256:2222';

describe('leftover', () => {
    test('a mark whose build guest was never made, or is gone, is taken over by the next build', async () => {
        // Given - the record an interrupted build left, and a machine of the same shape
        const shelf = inProcess();
        keep(shelf, 'build-lab', 'linux');
        const host = owned(new Technology({ name: 'dev' }), shelf);
        await host.mark(context, 'build-dev', base);

        // When - both names are marked
        const marks = [
            await code(host.mark(context, 'build-dev', base)),
            await code(host.mark(context, 'build-lab', base)),
        ];

        // Then - only the build's own leftover gives way
        expect(marks).toStrictEqual(['', taken.code]);
    });

    test('the name of a build is judged as its mark would be, and nothing is written', async () => {
        // Given - a leftover build without its guest, one with it, a machine renamed to a build's name, and a machine
        const shelf = inProcess();
        keep(shelf, 'build-lab', 'linux');
        keep(shelf, 'other', 'linux', 'build-kit');
        await owned(new Technology(), shelf).mark(context, 'build-here', base);
        const host = owned(new Technology({ name: 'build-here' }), shelf);
        await host.mark(context, 'build-dev', base);
        const opened = await host.open(context);
        const judge = async (name: string, clears: boolean): Promise<string> =>
            await code(markable(context, host, opened, { clears, name }).then(() => undefined));
        const before = await shelf.all(context);

        // When - each name is judged, the last as if the guest of its build went first
        const judged = [
            await judge('build-dev', false),
            await judge('build-here', false),
            await judge('build-kit', false),
            await judge('build-lab', false),
            await judge('build-here', true),
        ];
        const after = await shelf.all(context);

        // Then - only what a build left, once its guest is gone, gives way
        expect(judged).toStrictEqual(['', taken.code, taken.code, taken.code, '']);
        expect(after).toStrictEqual(before);
    });

    test('the builds never finished are the ones marked, each with the identity proved once its guest was made', async () => {
        // Given - a machine, a build cut before its guest was made, and one cut after
        const shelf = inProcess();
        keep(shelf, 'lab', 'linux');
        const host = owned(new Technology(), shelf);
        await host.mark(context, 'build-early', base);
        await host.mark(context, 'build-late', base);

        // When - the guest of one is proved, and so is a machine that is no build
        await proven(context, host.book, { id: 'build-late', identity: 'late' });
        const refused = await proven(context, host.book, { id: 'lab', identity: 'x' })
            .then(() => '')
            .catch(String);

        // Then - each build is read back as it was left, and the machine is as it was
        expect([refused, await unfinished(context, host.book)]).toStrictEqual([
            'Error: The record of lab is gone.',
            [
                { base, cloning: true, guest: 'build-early', identity: '' },
                { base, cloning: false, guest: 'build-late', identity: 'late' },
            ],
        ]);
    });
});
