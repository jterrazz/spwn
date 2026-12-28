import { settled } from '@spwn/test/double';

import {
    editor,
    global,
    setEditor,
    unsetEditor,
    unsetPager,
} from '../../../__tests__/effecttest/proof/effects.ts';
import { check, proves, reads, withholds } from '../../../__tests__/effecttest/proof/effecttest.ts';
import { Effect, writes } from '../../../plugin.ts';

// value: the families of secret the screen withholds, each one of the secrets an effect is handed.
const seven = 7;

describe('exports', () => {
    afterEach(settled);

    test('an effect whose setting takes any text is proved on the values its own proof names, every finding said', () => {
        // Given - an effect whose undo takes it back, and one whose undo is a step no case proved
        const whole = editor([setEditor], unsetEditor);
        const leaving = editor([setEditor], unsetPager);

        // Then - the first is proved with nothing said, and the second says each finding of the proof of a value
        expect(proves(whole, 'vi')).toBeUndefined();
        expect(proves(leaving, 'vi')?.message).toBe(check(leaving, 'vi').join('; '));
        expect(check(leaving, 'vi')).toHaveLength(16);
    });

    test('what each system reads once a value is set is told by the system, on a ground a case lays', () => {
        // Given - an effect that sets the editor
        const given = editor([setEditor], unsetEditor);

        // When - it is set on the ground of a signed git
        const read = reads(given, 'vi', 'git/signed');

        // Then - each system that has git tells what git reads, a ground no case lays and a value refused are errors
        expect(Object.entries(read).map(([system, seen]) => [system, seen.git])).toStrictEqual([
            ['ubuntu-24.04', ['gpg.format=ssh', 'commit.gpgsign=true', 'core.editor=vi']],
            ['macos', ['gpg.format=ssh', 'commit.gpgsign=true', 'core.editor=vi']],
        ]);
        expect(() => reads(given, 'vi', 'git/none')).toThrow('no case lays the ground git/none');
        expect(() => reads(given, 'emacs', 'git/signed')).toThrow('it is `vi`');
    });

    test('an effect that takes a secret, repeats it, or moves a private key is refused, and one that does none is not', () => {
        // Given - an effect that takes any text, one that repeats what it is refused, and one that copies a key
        const taking = new Effect({
            name: 'git-editor',
            set: () => [setEditor],
            summary: 'The editor git opens.',
            undo: [unsetEditor],
        });
        const repeating = new Effect({
            name: 'git-editor',
            set: (value) => {
                throw new Error(`no ${value}`);
            },
            summary: 'The editor git opens.',
            undo: [unsetEditor],
        });
        const copying = new Effect({
            name: 'git-editor',
            set: (value) => {
                if (value !== 'vi') {
                    throw new Error('it is `vi`');
                }
                return [
                    writes('copy a key', ['cp', '.ssh/id_ed25519', '.gitconfig'], '.gitconfig'),
                ];
            },
            summary: 'The editor git opens.',
            undo: [
                global(
                    'open the default',
                    'git',
                    'config',
                    '--global',
                    '--unset-all',
                    'core.editor',
                ),
            ],
        });

        // Then - each is said once for each secret it fails on, the key by what it names, and the whole effect is not
        expect([
            withholds(editor([setEditor], unsetEditor), 'vi'),
            withholds(taking)?.message,
            withholds(repeating)?.message,
            withholds(copying, 'vi')
                ?.message.split('; ')
                .filter((one) => one.includes('private key')),
        ]).toStrictEqual([
            undefined,
            Array.from({ length: seven }, () => 'git-editor: a secret is taken as a value').join(
                '; ',
            ),
            Array.from(
                { length: seven },
                () => 'git-editor: its refusal of a secret repeats it',
            ).join('; '),
            [
                'git-editor: its steps name or move a private key: .ssh/id_',
                'git-editor: its steps name or move a private key: cp ',
            ],
        ]);
    });
});
