import { dialedByTheRealSsh } from '../../../__tests__/environment/login.ts';
import { integration } from '../contract.specification.ts';

describe('login', () => {
    test('the real /usr/bin/ssh reads the words of a session and of a command as one machine to dial, and no word of them as an option', async () => {
        // Given - a configuration of Spwn's shape whose way to the machine is a proxy that writes what it was asked, on the Mac
        const result = await integration.call(
            async ({ vm }) => await Promise.resolve(dialedByTheRealSsh(vm)),
        );

        // Then - each login asked the proxy for the machine `build`, and ended as ssh ends when its way there closes
        expect(result.value).toStrictEqual({ dialed: ['build', 'build'], exits: [255, 255] });
    });
});
