import type { Fixture } from '../../__setup__/bites.ts';

const folder = 'extensions/accounts/internal/domain';

const bare = (file: string, line: number, program: string): string =>
    `${file}: line ${String(line)} runs ${program} by its name, so a program of that name on the person's PATH would answer in its place: name /usr/bin/${program}`;

export const fixturesW06: readonly Fixture[] = [
    {
        rule: 'W-06',
        breaks: 'a command that opens with a program of the system by its name',
        patch: { [`${folder}/asks.ts`]: "export const asks = ['curl', '-fsS'];\n" },
        says: [bare(`${folder}/asks.ts`, 1, 'curl')],
    },
    {
        rule: 'W-06',
        breaks: 'a run of a machine that names a program of the system by its name',
        patch: {
            [`${folder}/size.ts`]:
                "export const size = (machine: { run: (...words: string[]) => string }) =>\n    machine.run('now', 'du', '-sk');\n",
        },
        says: [bare(`${folder}/size.ts`, 2, 'du')],
    },
    {
        rule: 'W-06',
        breaks: 'a script that sets no folders of its own and runs a program of the system by its name',
        patch: {
            'core/plugin/ends.ts': "export const ends = 'killall \"$1\" || :';\n",
            'core/plugin/reads.ts': "export const reads = 'v=$(defaults read a b)';\n",
        },
        says: [bare('core/plugin/ends.ts', 1, 'killall'), bare('core/plugin/reads.ts', 1, 'defaults')],
    },
    {
        rule: 'W-06',
        breaks: 'the lines of a script one of whose takers sets no folders',
        patch: {
            'core/plugin/lines.ts': "export const lines = ['size=$(du -sk a)'];\n",
            'core/plugin/loose.ts':
                "import { lines } from './lines.ts';\n\nexport const loose = [...lines];\n",
            'core/plugin/taking.ts':
                "import { lines } from './lines.ts';\n\nconst ownPath = 'PATH=/usr/bin';\nexport const taking = [ownPath, ...lines];\n",
        },
        says: [bare('core/plugin/lines.ts', 1, 'du')],
    },
    {
        rule: 'W-06',
        breaks: 'a script beside a mention of the folders: in a comment, in an import, in another script',
        patch: {
            'core/plugin/told.ts':
                "// value: ownPath sets the folders of each script.\nexport const told = ['size=$(du -sk a)'];\n",
            'core/plugin/taken.ts':
                "import { ownPath } from './folders.ts';\n\nexport const taken = ['size=$(du -sk a)'];\n",
            'core/plugin/folders.ts': "export const ownPath = 'PATH=/usr/bin';\n",
            'core/plugin/twice.ts':
                "const ownPath = 'PATH=/usr/bin';\nexport const one = [ownPath, 'du -sk a'];\nexport const two = ['du -sk a'];\n",
        },
        says: [
            bare('core/plugin/taken.ts', 3, 'du'),
            bare('core/plugin/told.ts', 2, 'du'),
            bare('core/plugin/twice.ts', 3, 'du'),
        ],
    },
];

// value: what the rule of the system's programs leaves alone: a program by its path, a script that sets its folders
// first, the lines such a script takes from another file, a word that names no run, a failure that says which program it
// was, and the script of a plugin, which keeps the person's PATH.
export const programsKept: Readonly<Record<string, string>> = {
    [`${folder}/asks.ts`]: "export const asks = ['/usr/bin/curl', '-fsS'];\n",
    'core/plugin/ends.ts': "export const ends = '/usr/bin/killall \"$1\" || :';\n",
    'core/plugin/reads.ts':
        "const ownPath = 'PATH=/usr/bin';\nexport const reads = [ownPath, 'defaults read a b'].join('\\n');\n",
    'core/plugin/failed.ts': 'export const failed = (said: string) => `curl ${said}`;\n',
    'core/plugin/lines.ts': "export const lines = ['    size=$(du -sk a)'];\n",
    'core/plugin/taking.ts':
        "import { lines } from './lines.ts';\n\nconst ownPath = 'PATH=/usr/bin';\nexport const taking = [ownPath, ...lines];\n",
    'core/plugin/told.ts': "export const told = 'written by `defaults write`';\n",
    'store/plugins/dock/script.ts': "export const script = 'defaults read a b';\n",
};
