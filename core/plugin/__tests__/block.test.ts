import { Block } from '../block.ts';

const sound = { comment: '#', file: '.zshrc', lines: ['export A=1'], mode: 0o600 };

const closedToOthers = "and a file a setting makes is its user's to read and write alone";

describe('block', () => {
    test('a block lands in a clean file of the home, outside Spwn own folders, closed to others, with lines', () => {
        // Given - a sound block, and blocks that each break one rule
        const cases: readonly (readonly [Partial<Block>, string])[] = [
            [{}, ''],
            [{ file: '.config/spwn-next.bak/rc' }, ''],
            [{ mode: 0o700 }, ''],
            [{ file: '' }, 'its file "" is no clean path from the home'],
            [{ file: '/etc/zshrc' }, 'its file "/etc/zshrc" is no clean path from the home'],
            [{ file: 'a/../b' }, 'its file "a/../b" is no clean path from the home'],
            [{ file: 'a/' }, 'its file "a/" is no clean path from the home'],
            [{ file: '..' }, 'its file ".." is no clean path from the home'],
            [{ file: '../x' }, 'its file "../x" is no clean path from the home'],
            [{ file: '.spwn' }, 'its file .spwn is in a folder Spwn keeps its own files in'],
            [
                { file: '.config/spwn-next/rc' },
                'its file .config/spwn-next/rc is in a folder Spwn keeps its own files in',
            ],
            [
                { file: '.local/state/spwn/engine.lock' },
                'its file .local/state/spwn/engine.lock is in a folder Spwn keeps its own files in',
            ],
            [
                { file: '.local/share/spwn' },
                'its file .local/share/spwn is in a folder Spwn keeps its own files in',
            ],
            [{ file: '.config/spwnish/rc' }, ''],
            [{ file: '.config/spwn-/rc' }, ''],
            [{ mode: 0o644 }, `its file .zshrc takes the mode 644, ${closedToOthers}`],
            [{ mode: 0o400 }, `its file .zshrc takes the mode 400, ${closedToOthers}`],
            [{ mode: 0o1600 }, `its file .zshrc takes the mode 1600, ${closedToOthers}`],
            [{ comment: '' }, 'its file .zshrc has no comment to mark a block with'],
            [{ lines: [] }, 'its block in .zshrc holds no line'],
            [{ lines: ['a\rb'] }, 'a line of its block in .zshrc holds a line end'],
        ];

        // Then - each is sound, or says why it is not
        expect(
            cases.map(([given]) => new Block({ ...sound, ...given }).sound()?.message ?? ''),
        ).toStrictEqual(cases.map(([, says]) => says));
    });

    test('a file that is no clean path is named as Go quotes it with %q, a character no one sees escaped', () => {
        // Given - a block whose file holds a control character and a non-breaking space after a climb
        const block = new Block({ ...sound, file: `../a${String.fromCodePoint(0x1, 0xa0)}` });
        const slash = String.fromCodePoint(0x5c);

        // Then - the file is named between quotes, each character escaped as strconv.Quote escapes it
        expect(block.sound()?.message).toBe(
            `its file "../a${slash}x01${slash}u00a0" is no clean path from the home`,
        );
    });
});
