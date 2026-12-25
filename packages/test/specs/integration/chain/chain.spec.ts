import { integration } from '../machine.specification.ts';

const setName = ['git', 'config', '--global', 'user.name', 'Ada'];
const getName = ['git', 'config', '--global', '--get', 'user.name'];

// value: what an error says, or the thing thrown as a text.
const messageOf = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

describe('chain', () => {
    test('a chain hands the machine it composed, and its value once the machine settled', async () => {
        // Given - a chain on a fresh Ubuntu machine, which sets a key of the global git file and reads it back
        const result = await integration.call(({ machine }) => [
            machine.run({ argv: setName }),
            machine.run({ argv: getName }),
        ]);

        // Then - the answers the machine gave, whole
        expect(result.value).toStrictEqual([
            { attested: true, exit: 0, refused: false, stderr: '', stdout: '' },
            { attested: true, exit: 0, refused: false, stderr: '', stdout: 'Ada\n' },
        ]);
    });

    test('a refusal the subject caught still fails the chain, in the sentence of the refusal', async () => {
        // Given - a chain whose act asks a program no case has said, and swallows the refusal
        const [ended] = await Promise.allSettled([
            integration.call(({ machine }) => {
                try {
                    return machine.run({ argv: ['motd'] });
                } catch {
                    return 'swallowed';
                }
            }),
        ]);
        const failed =
            ended.status === 'fulfilled'
                ? `answered ${JSON.stringify(ended.value)}`
                : messageOf(ended.reason);

        // Then - the chain fails, naming the run no case has said
        expect(failed).toBe(
            'a proof ended with 0 bin(s) never closed and 1 refusal(s) it never read: nobody has proven what `motd` answers on ubuntu-24.04: add a case',
        );
    });

    test('every chain starts from a machine of its own: what one chain ran is not in the next', async () => {
        // Given - a chain that sets a key, then two chains that only look
        const written = await integration.call(({ machine }) => {
            machine.run({ argv: setName });
            return machine.snapshot();
        });
        const looked = await integration.call(({ machine }) => machine.snapshot());
        const again = await integration.call(({ machine }) => machine.snapshot());

        // Then - the two that looked hold the same fresh machine, and the one that wrote holds another
        expect(looked.value).toStrictEqual(again.value);
        expect(written.value).not.toStrictEqual(looked.value);
    });
});
