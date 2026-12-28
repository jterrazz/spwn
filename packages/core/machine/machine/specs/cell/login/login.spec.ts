import { dialedByTheRealSsh } from '../../../__tests__/environment/login.ts';
import { integration } from '../cell.specification.ts';

describe('login', () => {
    test('the real /usr/bin/ssh reads the words of a session and of a command as one machine to dial, and no word of them as an option', async () => {
        // Given - a configuration of Spwn's shape whose way to the machine is a proxy that writes what it was asked
        const result = await integration.call(
            async ({ cell }) => await Promise.resolve(dialedByTheRealSsh(cell)),
        );

        // Then - each login asked the proxy for the machine `build`, and ended as ssh ends when its way there closes
        expect(result.value).toStrictEqual({ dialed: ['build', 'build'], exits: [255, 255] });
    });
});
