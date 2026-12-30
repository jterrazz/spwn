import { brick } from '../../__fixtures__/sound.ts';
import type { Fixture } from '../../__setup__/bites.ts';

const shelf = {
    'packages/primitives/library/brick.yaml': brick(
        'shelf',
        'living',
        'needs: [packages/core/kernel/call]\n',
        'publishes:\n    calls: [shelf.post]\n',
    ),
};

const listed = {
    'apps/cli/commands.yaml':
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
            ...shelf,
            'packages/core/kernel/call/told.ts':
                "export const told = 'write it again with `shelf post`';\nexport const named = (name: string) => `run \\`shelf post ${name}\\``;\n",
        },
        says: [
            bare('packages/core/kernel/call/told.ts', 1, 'shelf post'),
            bare('packages/core/kernel/call/told.ts', 2, 'shelf post'),
        ],
    },
    {
        rule: 'I-39',
        breaks: 'a row whose fix is a command whole, with no program',
        patch: { ...shelf, 'packages/core/kernel/call/told.ts': "export const row = { fix: 'shelf post' };\n" },
        says: [bare('packages/core/kernel/call/told.ts', 1, 'shelf post')],
    },
    {
        rule: 'I-39',
        breaks: 'a sentence that shows a command of one word with no program, alone or with its options',
        patch: {
            ...listed,
            'packages/core/kernel/call/told.ts':
                "export const told = 'run `open` on your Mac';\nexport const aside = 'run `reset --record <record>`';\n",
        },
        says: [
            bare('packages/core/kernel/call/told.ts', 1, 'open'),
            bare('packages/core/kernel/call/told.ts', 2, 'reset'),
        ],
    },
    {
        rule: 'I-39',
        breaks: 'a sentence composed as it runs that names the release, whatever program says it',
        patch: {
            ...shelf,
            ...listed,
            'packages/core/kernel/call/told.ts':
                "export const told = 'run `spwn shelf post`';\nexport const again = (name: string) => `${name}: run \\`spwn open\\``;\n",
        },
        says: [
            released('packages/core/kernel/call/told.ts', 1, 'shelf post'),
            released('packages/core/kernel/call/told.ts', 2, 'open'),
        ],
    },
    {
        rule: 'I-39',
        breaks: 'a declaration that shows a command with no program: a contract, a failure and a question',
        patch: {
            ...shelf,
            'packages/core/kernel/call/contract/post.ts': "export const says = 'what `shelf post` wrote';\n",
            'packages/core/kernel/call/modes.ts':
                "class Mode {\n    constructor(readonly said: object) {}\n}\nexport const gone = new Mode({ repair: 'run `shelf post`' });\n",
            'packages/primitives/library/asked.ts':
                "export const asked = { question: { loses: 'nothing: `shelf post` brings it back' } };\n",
        },
        says: [
            bare('packages/core/kernel/call/contract/post.ts', 1, 'shelf post', 'spwn'),
            bare('packages/core/kernel/call/modes.ts', 4, 'shelf post', 'spwn'),
            bare('packages/primitives/library/asked.ts', 1, 'shelf post', 'spwn'),
        ],
    },
];

const page = {
    'docs/reference/commands.md':
        '| `spwn shelf post`, `spwn shelf` | `shelf.post` | No |  | `--on <machine>` |\n| `spwn reset` | `memory.reset` | No |  | `--record <record>` |\n',
};

const typed = {
    'apps/cli/commands.yaml':
        'commands:\n    - name: call\n      group: developer\n      inputs: [{ name: name, as: argument }, { name: input, as: option }]\n    - { name: memory dump, group: developer }\n',
    'packages/core/engine/memory/skill/SKILL.md':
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
            'packages/core/kernel/call/told.ts':
                "const program = 'spwn';\nexport const told = (id: string) => ({ fix: `${program} shelf status ${id}` });\nexport const again = `run \\`${program} post\\``;\n",
            'store/machines/plugins/shelf.yaml': "checks:\n    - fix: 'run `spwn shelf drop`'\n",
        },
        says: [
            absent('packages/core/kernel/call/told.ts', 2, 'shelf status …', 'is no command'),
            absent('packages/core/kernel/call/told.ts', 3, 'post', 'is no command'),
            absent('store/machines/plugins/shelf.yaml', 2, 'shelf drop', 'is no command'),
        ],
    },
    {
        rule: 'I-40',
        breaks: 'a guide that shows a command the reference does not have, in a block and in a sentence',
        patch: {
            ...page,
            'docs/start/shelf.md':
                '# Shelf\n\n```sh\nspwn shelf drop notes\n```\n\nThen run `spwn reset --fresh`.\n',
        },
        says: [
            absent('docs/start/shelf.md', 4, 'shelf drop notes', 'is no command'),
            absent('docs/start/shelf.md', 7, 'reset --fresh', 'has no option --fresh'),
        ],
    },
    {
        rule: 'I-40',
        breaks: 'a command shown with an option it does not read',
        patch: {
            ...page,
            'packages/core/kernel/call/contract/post.ts':
                "export const says = 'run `spwn reset --fresh`';\n",
        },
        says: [
            absent(
                'packages/core/kernel/call/contract/post.ts',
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
            'packages/core/kernel/call/contract/post.ts':
                "export const says = 'run `spwn call shelf.post --on dev`, then `spwn memory dump --all`';\n",
        },
        says: [
            ['call shelf.post --on dev', '--on', 'apps/cli/commands.yaml'],
            ['memory dump --all', '--all', 'packages/core/engine/memory/skill/SKILL.md'],
        ].map(([shown = '', flag = '', by]) =>
            absent(
                'packages/core/kernel/call/contract/post.ts',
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
            'packages/core/kernel/call/contract/post.ts':
                "export const says = 'the command named `spwn notes`';\n",
        },
        says: [absent('packages/core/kernel/call/contract/post.ts', 1, 'notes', 'is no command')],
    },
];

// value: what the rule of the reference leaves alone: a command it has, by its name or its call, with its options and
// those every command reads, a group alone, a value, what is handed to another program, a command of a developer with
// what the command line gives it, and the name a person gave a thing of theirs.
export const referencedKept: Readonly<Record<string, string>> = {
    ...page,
    ...typed,
    'packages/core/kernel/call/contract/reset.ts':
        "export const says = 'run `spwn call shelf.post --input <json> --json` or `spwn memory dump --store shelf`';\nexport const about = 'a folder named `spwn notes`, one called `spwn shelf --draft`';\n",
    'packages/core/kernel/call/contract/post.ts':
        "export const says = 'run `spwn shelf --json`, `spwn memory reset --record <record>` or `spwn memory`';\n",
    'packages/core/kernel/call/told.ts':
        "const program = 'spwn';\nexport const told = (on: string) => `run \\`${program} shelf post${on} --on dev -- ls --all\\``;\n",
    'docs/start/shelf.md':
        '# Shelf\n\n```sh\nspwn shelf --json\n```\n\nA machine named `spwn notes` stays. `spwn reset --record all` empties it.\n',
};

// value: what the rule of the commands leaves alone: one shown with its program, one a contract or a declared failure
// writes as the release's, words that are no command, and one in a comment.
export const commandsKept: Readonly<Record<string, string>> = {
    ...shelf,
    ...listed,
    'packages/core/kernel/call/told.ts':
        "// value: what `shelf post` answers.\nconst program = 'spwn';\nexport const told = `run \\`${program} shelf post\\``;\nexport const other = 'the key `shelf` and `open x`';\n",
    'packages/core/kernel/call/modes.ts':
        "class Mode {\n    constructor(readonly said: object) {}\n}\nexport const gone = new Mode({ repair: 'run `spwn shelf post`' });\n",
    'packages/core/kernel/call/contract/post.ts': "export const says = 'what `spwn shelf post` wrote';\n",
};
