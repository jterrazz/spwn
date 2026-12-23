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

const listed = {
    'app/cli/commands.yaml':
        'commands:\n    - { name: open, group: spwn }\n    - { name: reset, group: spwn }\n',
};

const bare = (file: string, line: number, command: string, by = `\${program}`): string =>
    `${file}: line ${String(line)} shows \`${command}\` without its program, so it does not work as it is read: write ${by} before it`;

const released = (file: string, line: number, command: string): string =>
    `${file}: line ${String(line)} shows \`spwn ${command}\` whatever program is running, so it does not work as another build says it: write \${program} for spwn`;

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
        breaks: 'a row whose fix is a command whole, with no program',
        patch: { ...board, 'core/kernel/call/told.ts': "export const row = { fix: 'board post' };\n" },
        says: [bare('core/kernel/call/told.ts', 1, 'board post')],
    },
    {
        rule: 'I-39',
        breaks: 'a sentence that shows a command of one word with no program, alone or with its options',
        patch: {
            ...listed,
            'core/kernel/call/told.ts':
                "export const told = 'run `open` on your Mac';\nexport const aside = 'run `reset --record <record>`';\n",
        },
        says: [
            bare('core/kernel/call/told.ts', 1, 'open'),
            bare('core/kernel/call/told.ts', 2, 'reset'),
        ],
    },
    {
        rule: 'I-39',
        breaks: 'a sentence composed as it runs that names the release, whatever program says it',
        patch: {
            ...board,
            ...listed,
            'core/kernel/call/told.ts':
                "export const told = 'run `spwn board post`';\nexport const again = (name: string) => `${name}: run \\`spwn open\\``;\n",
        },
        says: [
            released('core/kernel/call/told.ts', 1, 'board post'),
            released('core/kernel/call/told.ts', 2, 'open'),
        ],
    },
    {
        rule: 'I-39',
        breaks: 'a declaration that shows a command with no program: a contract, a failure and a question',
        patch: {
            ...board,
            'core/kernel/call/contract/post.ts': "export const says = 'what `board post` wrote';\n",
            'core/kernel/call/modes.ts':
                "class Mode {\n    constructor(readonly said: object) {}\n}\nexport const gone = new Mode({ repair: 'run `board post`' });\n",
            'primitives/board/asked.ts':
                "export const asked = { question: { loses: 'nothing: `board post` brings it back' } };\n",
        },
        says: [
            bare('core/kernel/call/contract/post.ts', 1, 'board post', 'spwn'),
            bare('core/kernel/call/modes.ts', 4, 'board post', 'spwn'),
            bare('primitives/board/asked.ts', 1, 'board post', 'spwn'),
        ],
    },
];

const page = {
    'docs/reference/commands.md':
        '| `spwn board post`, `spwn board` | `board.post` | No |  | `--on <machine>` |\n| `spwn reset` | `memory.reset` | No |  | `--record <record>` |\n',
};

const absent = (file: string, line: number, shown: string, wrong: string): string =>
    `${file}: line ${String(line)} shows \`spwn ${shown}\`, which ${wrong} of docs/reference/commands.md: show one a person can run`;

export const fixturesI40: readonly Fixture[] = [
    {
        rule: 'I-40',
        breaks: 'a command shown that the reference does not have, whole, composed or in a plugin of the store',
        patch: {
            ...page,
            'core/kernel/call/told.ts':
                "const program = 'spwn';\nexport const told = (id: string) => ({ fix: `${program} board status ${id}` });\nexport const again = `run \\`${program} post\\``;\n",
            'store/plugins/board.yaml': "checks:\n    - fix: 'run `spwn board drop`'\n",
        },
        says: [
            absent('core/kernel/call/told.ts', 2, 'board status …', 'is no command'),
            absent('core/kernel/call/told.ts', 3, 'post', 'is no command'),
            absent('store/plugins/board.yaml', 2, 'board drop', 'is no command'),
        ],
    },
    {
        rule: 'I-40',
        breaks: 'a command shown with an option it does not read',
        patch: {
            ...page,
            'core/kernel/call/contract/post.ts':
                "export const says = 'run `spwn reset --fresh`';\n",
        },
        says: [
            absent(
                'core/kernel/call/contract/post.ts',
                1,
                'reset --fresh',
                'has no option --fresh',
            ),
        ],
    },
];

// value: what the rule of the reference leaves alone: a command it has, by its name or its call, with its options and
// those every command reads, a group alone, a value, and what is handed to another program.
export const referencedKept: Readonly<Record<string, string>> = {
    ...page,
    'core/kernel/call/contract/post.ts':
        "export const says = 'run `spwn board --json`, `spwn memory reset --record <record>` or `spwn memory`';\n",
    'core/kernel/call/told.ts':
        "const program = 'spwn';\nexport const told = (on: string) => `run \\`${program} board post${on} --on dev -- ls --all\\``;\n",
};

// value: what the rule of the commands leaves alone: one shown with its program, one a contract or a declared failure
// writes as the release's, words that are no command, and one in a comment.
export const commandsKept: Readonly<Record<string, string>> = {
    ...board,
    ...listed,
    'core/kernel/call/told.ts':
        "// value: what `board post` answers.\nconst program = 'spwn';\nexport const told = `run \\`${program} board post\\``;\nexport const other = 'the key `board` and `open x`';\n",
    'core/kernel/call/modes.ts':
        "class Mode {\n    constructor(readonly said: object) {}\n}\nexport const gone = new Mode({ repair: 'run `spwn board post`' });\n",
    'core/kernel/call/contract/post.ts': "export const says = 'what `spwn board post` wrote';\n",
};
