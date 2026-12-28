import { background } from '../../../../../kernel/confirmation/context.ts';
import { told } from '../../../__tests__/hypervisor/told.ts';

// value: a guest whose every command prints these bytes.
function said(bytes: Uint8Array) {
    return told(() => ({
        bytes,
        errors: '',
        exit: 0,
        output: new TextDecoder().decode(bytes),
    }));
}

describe('encoded', () => {
    test('what a guest prints in another encoding is answered as its bytes too, and a text is not', async () => {
        // Given - a guest that prints a letter in Latin-1, and one that prints a text
        const latin = Uint8Array.from([0x63, 0x61, 0x66, 0xe9]);
        const [altered, runner] = said(latin);
        const [text] = said(new TextEncoder().encode('café'));

        // When - each runs a command
        const answers = [
            await altered.exec(background(), 'dev', ['cat', 'film']),
            await text.exec(background(), 'dev', ['cat', 'notes']),
        ];

        // Then - the bytes come with the first alone, and they were asked for
        expect(answers).toStrictEqual([
            { bytes: latin, exit: 0, output: 'caf\u{FFFD}' },
            { exit: 0, output: 'café' },
        ]);
        expect(runner.asked()[0]?.bytes).toBe(true);
    });
});
