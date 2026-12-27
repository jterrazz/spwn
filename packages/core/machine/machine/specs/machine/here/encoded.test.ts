import { thisMac } from '../../../../../extension/machine.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { thisMacBeside } from '../../../composition.ts';

async function refused(): Promise<never> {
    return await Promise.reject(new Error('no other machine'));
}

describe('encoded', () => {
    test('what This Mac prints in another encoding is answered as its bytes too', async () => {
        // Given - a program of this Mac that prints a letter in Latin-1
        const bytes = Uint8Array.from([0x63, 0x61, 0x66, 0xe9]);
        const output = new TextDecoder().decode(bytes);
        const reached = thisMacBeside(
            {
                home: { path: '/Users/admin' },
                mac: true,
                system: {
                    programs: {
                        run: async (_context, command) =>
                            await Promise.resolve({
                                ...(command.bytes === true ? { bytes } : {}),
                                errors: '',
                                exit: 0,
                                output,
                            }),
                    },
                },
            },
            { find: refused, run: refused },
        );

        // When - it is run
        const ran = await reached.run(background(), thisMac, ['cat', 'film']);

        // Then - the bytes come with the text that is not them
        expect(ran).toStrictEqual({ bytes, exit: 0, output });
    });
});
