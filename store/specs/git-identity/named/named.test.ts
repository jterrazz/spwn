import { effect } from '../../../machines/plugins/git-identity/effect.ts';
import { refusal } from '../../__setup__/said.ts';

describe('named', () => {
    test('testTheStepsNameTheKeysAndNeverTheirValues', () => {
        // Given - the steps an identity takes, and values that are no identity: no address, no name, bare brackets, two lines, a trailing word
        const steps = effect().set?.('Ada Lovelace <ada@example.com>') ?? [];
        const values = [
            'Ada',
            'ada@example.com',
            '<ada@example.com>',
            'Ada <ada@example.com>\nx',
            'Ada <ada@example.com> trailing',
            '"" <ada@example.com>',
            'Ada <ada@example.com> (a comment)',
            '=?utf-8?q?Ada=0AX?= <ada@example.com>',
            '=?utf-8?q?=FF?= <ada@example.com>',
        ];

        // When - the words of the steps are read together, and each value is handed to the effect
        const words = steps.map((step) => step.does()).join('; ');
        const said = values.map((value) => refusal(() => effect().set?.(value)));

        // Then - the steps name user.name and user.email and repeat neither the name nor the address, and each value is refused in a sentence that never repeats it
        expect([
            words.includes('Ada'),
            words.includes('ada@'),
            words.includes('user.name'),
            words.includes('user.email'),
        ]).toStrictEqual([false, false, true, true]);
        const none =
            'it is no identity: a name, then an address in angle brackets, `Name <address>`';
        expect(said).toStrictEqual([
            none,
            none,
            none,
            'it is more than one line: `Name <address>`',
            none,
            none,
            none,
            'it holds a control character: `Name <address>` is one line of plain text',
            'it holds a byte that is no text: `Name <address>` is plain text',
        ]);
        expect(said.filter((sentence) => sentence?.includes('ada') === true)).toStrictEqual([]);
    });
});
