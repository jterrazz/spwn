import { brick } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const board = {
    'primitives/board/brick.yaml': brick(
        'board',
        'living',
        'needs: [core/kernel/call]\n',
        'publishes:\n    calls: [board.post]\n',
    ),
};

const bare = (file: string, line: number, command: string): string =>
    `${file}: line ${String(line)} shows \`${command}\` without its program, so it does not work as it is read: write \${program} before it`;

export const fixturesI39: readonly Fixture[] = [
    {
        rule: 'I-39',
        breaks: 'a sentence that shows a command with no program, whole or with a value in it',
        patch: {
            ...board,
            'core/kernel/call/told.ts':
                "export const told = 'write it again with `board post`';\nexport const named = (name: string) => `run \\`board post ${name}\\``;\n",
        },
        says: [
            bare('core/kernel/call/told.ts', 1, 'board post'),
            bare('core/kernel/call/told.ts', 2, 'board post'),
        ],
    },
    {
        rule: 'I-39',
        breaks: "a sentence that sends a person to a word that is macOS's own program",
        patch: { 'core/kernel/call/told.ts': "export const told = 'run `open` on your Mac';\n" },
        says: [bare('core/kernel/call/told.ts', 1, 'open')],
    },
];

// value: what the rule of the commands leaves alone: one shown with its program, one a contract or a declared failure
// says, words that are no command, and one in a comment.
export const commandsKept: Readonly<Record<string, string>> = {
    ...board,
    'core/kernel/call/told.ts':
        "// value: what `board post` answers.\nconst program = 'spwn';\nexport const told = `run \\`${program} board post\\``;\nexport const other = 'the key `board` and `open x`';\n",
    'core/kernel/call/modes.ts':
        "class Mode {\n    constructor(readonly said: object) {}\n}\nexport const gone = new Mode({ repair: 'run `board post`' });\n",
    'core/kernel/call/contract/post.ts': "export const says = 'what `board post` wrote';\n",
};
