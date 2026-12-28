import { tightenedOnTheRealKernel } from '../../../__tests__/environment/tightened.ts';
import { integration } from '../cell.specification.ts';

describe('tightened', () => {
    test('on the real kernel a loose folder ends at 0700 and its files at 0600, and a link, a name not there and the way through a link are refused, the file a link names left as it was', async () => {
        // Given - in a cell, a folder at 0777 with files at 0666 and 0644, a link to a loose file and one to the folder
        const result = await integration.call(
            async ({ cell }) => await tightenedOnTheRealKernel(cell),
        );

        // Then - 0700 and 0600; the link, the name not there and the way through refused; the loose file still 0666
        expect(result.value).toStrictEqual([
            ['', '', '', 'system.link', 'system.no-file', 'system.link'],
            [0o700, 0o600, 0o600, 0o666],
        ]);
    });
});
