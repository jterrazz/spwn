import { namedStderr } from '../../../__tests__/environment/system.ts';
import { integration } from '../contract.specification.ts';

describe('streams', () => {
    test('a program that writes to /dev/stderr by name is refused on Linux, whose stream of errors is a socket, and heard on macOS', async () => {
        // Given - a program that opens /dev/stderr by its name, then says how that went on its output, run on the Mac
        const result = await integration.call(async ({ vm }) => await namedStderr(vm));

        // Then - on macOS the name is the stream itself
        expect(result.value).toStrictEqual(['opened', true]);
    });
});
