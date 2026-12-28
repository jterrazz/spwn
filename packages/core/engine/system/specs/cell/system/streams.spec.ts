import { namedStderr } from '../../../__tests__/environment/system.ts';
import { integration } from '../cell.specification.ts';

describe('streams', () => {
    test('a program that writes to /dev/stderr by name is refused on Linux, whose stream of errors is a socket, and heard on macOS', async () => {
        // Given - a program that opens /dev/stderr by its name, then says how that went on its output, run in a cell
        const result = await integration.call(async ({ cell }) => await namedStderr(cell));

        // Then - on Linux the name leads to a socket no file can open
        expect(result.value).toStrictEqual(['refused', false]);
    });
});
