import { appendFileSync, truncateSync } from 'node:fs';

import { code, context, text } from '../../../__tests__/files/disk.ts';
import { asLaid, hazardous, link, untouched } from '../../../__tests__/files/hazardous.ts';
import { realKernels, settled } from '../../../__tests__/files/real.ts';

const gibi = 1024 * 1024 * 1024;

describe('tail', () => {
    afterEach(settled);

    test.each(realKernels())(
        'the end of a file longer than any read is given with what it left out, and a short one whole (%s)',
        async (_name, open) => {
            // Given - a file of a gibibyte, a hole but for its last word, and a short one
            const [files, home] = await hazardous(open);
            await home.lay('long', '', 0o600);
            truncateSync(home.at('long'), gibi);
            appendFileSync(home.at('long'), 'last');
            await home.lay('short', 'whole', 0o600);

            // When - the end of each is read
            const long = await files.tail(context, 'long', 3);
            const short = await files.tail(context, 'short', 1024);

            // Then - three bytes of the first, which says it was cut, and the second whole
            expect([text(long.bytes), long.cut, text(short.bytes), short.cut]).toStrictEqual([
                'ast',
                true,
                'whole',
                false,
            ]);
        },
    );

    test.each(realKernels())(
        'a file seen by its end is written over and removed though it grew, and not once another took its name (%s)',
        async (_name, open) => {
            // Given - two files seen, the first grown since and the second replaced
            const [files, home] = await hazardous(open);
            await home.lay('grown', 'one', 0o600);
            await home.lay('other', 'one', 0o600);
            const grown = await files.tail(context, 'grown', 0);
            const other = await files.tail(context, 'other', 0);
            appendFileSync(home.at('grown'), ' two');
            await home.lay('new', 'one', 0o600);
            await home.ground.rename(home.at('new'), home.at('other'));

            // When - each is written over, then removed
            const put = { data: new Uint8Array(), mode: 0o600 };
            const told = [
                await code(async () => {
                    await files.write(context, 'grown', { ...put, seen: grown.seen });
                }),
                await code(async () => {
                    await files.write(context, 'other', { ...put, seen: other.seen });
                }),
                await code(async () => {
                    await files.remove(context, 'other', other.seen);
                }),
            ];
            const emptied = await files.tail(context, 'grown', 0);
            await files.remove(context, 'grown', emptied.seen);

            // Then - the one that grew went, and the other is kept as its new owner wrote it
            expect(told).toStrictEqual(['none', 'system.changed', 'system.changed']);
            expect([await home.fileAt('grown'), await home.dataOf('other')]).toStrictEqual([
                false,
                'one',
            ]);
        },
    );

    test.each(realKernels())(
        'the end of a file is never read through a link (%s)',
        async (_name, open) => {
            // Given - a link to a file outside the home
            const [files, home, outside] = await hazardous(open);
            await link(home, outside.at('target'), 'out');

            // When - its end is read
            const told = await code(async () => await files.tail(context, 'out', 1024));

            // Then - it is refused as the link, and nothing outside changed
            expect([told, ...(await untouched(outside))]).toStrictEqual(['system.link', ...asLaid]);
        },
    );
});
