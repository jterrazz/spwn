import { tightenedOnTheRealKernel } from '../../__setup__/tightened.ts';
import { integration } from '../cell.specification.ts';

describe('tightened', () => {
    test('on the real kernel a loose folder ends at 0700 and its files at 0600, and a link, a name not there and the way through a link are refused, the file a link names left as it was', async () => {
        // Given - a folder at 0777 holding files at 0666 and 0644, a link to a loose file, and a link to the folder, in a cell
        const result = await integration.call(
            async ({ cell }) => await tightenedOnTheRealKernel(cell),
        );

        // Then - the folder 0700, both files 0600; the link, the name not there and the way through a link refused,
        // and the loose file the link names still 0666
        expect(result.value).toStrictEqual([
            ['', '', '', 'system.link', 'system.no-file', 'system.link'],
            [0o700, 0o600, 0o600, 0o666],
        ]);
    });
});
