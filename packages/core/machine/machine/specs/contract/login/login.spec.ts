import { dialedByTheRealSsh, enteredByTheRealSsh } from '../../../__tests__/environment/login.ts';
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

    test('the real /usr/bin/ssh of a machine enters another through its own program, with no file, no password and nothing forwarded', async () => {
        // Given - the door of a machine in a folder whose name a shell would read as more, its program one that writes what it was asked
        const result = await integration.call(
            async ({ vm }) => await Promise.resolve(enteredByTheRealSsh(vm)),
        );

        // Then - ssh read every option as it was meant, asked the program for a session in lab, and ended as ssh ends
        expect(result.value).toStrictEqual({
            dialed: ['internal pipe lab'],
            exits: [255],
            unread: [],
        });
    });
});
