import { describe, expect, test } from 'vitest';

import { openedOf } from '../folders.ts';

const failed = (code: string, subject: string, when = ''): string =>
    JSON.stringify({ failure: { code, subject, when } });

describe('folders', () => {
    test('a folder chosen is open under the name the engine gave it, and none chosen says nothing', () => {
        // Given - the engine's answer, and a panel closed without a choice

        // When - each is read
        const read = [openedOf('{"answer":{"name":"work"}}', 'Spwn'), openedOf(null, 'Spwn')];

        // Then - opened by its name, then cancelled
        expect(read).toStrictEqual([{ name: 'work', state: 'opened' }, { state: 'cancelled' }]);
    });

    test('a refused folder says why and what to do, in the words of the window', () => {
        // Given - each refusal a choice in the panel can meet, then a line of no shape
        const said = [
            failed('library.taken', '/Users/you/work is open as work'),
            failed('library.taken', 'work'),
            failed('library.folder-refused', '/Users/you'),
            failed('library.unreadable', 'macOS does not let Spwn read /Users/you/work'),
            'nothing of a shape',
        ];

        // When - each is read
        const why = said.map((one) => {
            const became = openedOf(one, 'Spwn');
            return became.state === 'refused' ? became.why : became.state;
        });

        // Then - each with its own way out
        expect(why).toStrictEqual([
            'This folder is already open, as work.',
            'Another folder is open as work. Close it first, or rename one of the two.',
            'Choose a folder inside your home. Your home itself, the whole disk and the data of Spwn cannot be opened.',
            'macOS does not let Spwn read this folder. Allow it in System Settings, under Privacy & Security, Files & Folders, then open the folder again.',
            'Spwn could not tell whether the folder opened',
        ]);
    });
});
