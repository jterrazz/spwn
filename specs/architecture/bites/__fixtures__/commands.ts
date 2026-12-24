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

const typed = {
    'app/cli/commands.yaml':
        'commands:\n    - name: call\n      group: developer\n      inputs: [{ name: name, as: argument }, { name: input, as: option }]\n    - { name: memory dump, group: developer }\n',
    'core/engine/memory/skill/SKILL.md':
        '## memory dump\n\nUsage: `spwn-next memory dump [--store <store>] [--json]`\n',
};

const absent = (
    file: string,
    line: number,
    shown: string,
    wrong: string,
    by = 'docs/reference/commands.md',
): string =>
    `${file}: line ${String(line)} shows \`spwn ${shown}\`, which ${wrong} of ${by}: show one a person can run`;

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
        breaks: 'a guide that shows a command the reference does not have, in a block and in a sentence',
        patch: {
            ...page,
            'docs/start/board.md':
                '# Board\n\n```sh\nspwn board drop notes\n```\n\nThen run `spwn reset --fresh`.\n',
        },
        says: [
            absent('docs/start/board.md', 4, 'board drop notes', 'is no command'),
            absent('docs/start/board.md', 7, 'reset --fresh', 'has no option --fresh'),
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
    {
        rule: 'I-40',
        breaks: 'a command of a developer shown with an option the command line does not give it',
        patch: {
            ...page,
            ...typed,
            'core/kernel/call/contract/post.ts':
                "export const says = 'run `spwn call board.post --on dev`, then `spwn memory dump --all`';\n",
        },
        says: [
            ['call board.post --on dev', '--on', 'app/cli/commands.yaml'],
            ['memory dump --all', '--all', 'core/engine/memory/skill/SKILL.md'],
        ].map(([shown = '', flag = '', by]) =>
            absent(
                'core/kernel/call/contract/post.ts',
                1,
                shown,
                `has no option ${flag}`,
                by,
            ),
        ),
    },
    {
        rule: 'I-40',
        breaks: 'a command that does not exist, said to be named so',
        patch: {
            ...page,
            'core/kernel/call/contract/post.ts':
                "export const says = 'the command named `spwn notes`';\n",
        },
        says: [absent('core/kernel/call/contract/post.ts', 1, 'notes', 'is no command')],
    },
];

// value: what the rule of the reference leaves alone: a command it has, by its name or its call, with its options and
// those every command reads, a group alone, a value, what is handed to another program, a command of a developer with
// what the command line gives it, and the name a person gave a thing of theirs.
export const referencedKept: Readonly<Record<string, string>> = {
    ...page,
    ...typed,
    'core/kernel/call/contract/reset.ts':
        "export const says = 'run `spwn call board.post --input <json> --json` or `spwn memory dump --store board`';\nexport const about = 'a folder named `spwn notes`, one called `spwn board --draft`';\n",
    'core/kernel/call/contract/post.ts':
        "export const says = 'run `spwn board --json`, `spwn memory reset --record <record>` or `spwn memory`';\n",
    'core/kernel/call/told.ts':
        "const program = 'spwn';\nexport const told = (on: string) => `run \\`${program} board post${on} --on dev -- ls --all\\``;\n",
    'docs/start/board.md':
        '# Board\n\n```sh\nspwn board --json\n```\n\nA machine named `spwn notes` stays. `spwn reset --record all` empties it.\n',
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
