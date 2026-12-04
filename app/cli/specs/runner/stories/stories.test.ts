import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';

// value: the one runner every story of the command line binds to, and the home it hands each run.
const runner = 'cli.specification.ts';
const runnerHome = "HOME: '$WORKDIR/.home'";

const stories = fileURLToPath(new URL('../../stories', import.meta.url));
const extensions = fileURLToPath(new URL('../../../../../extensions', import.meta.url));

const escapes = "which wins over the runner's, so its runs escape the home the runner hands";
const builds =
    'runs a process in every worker, where two story files build the program at once; the global setup builds it once a run';

// value: a folder of stories, each file by its path from the folder, with what it holds when the rule reads it: the
// runner and the documents, `undefined` for any other file.
type Stories = ReadonlyMap<string, string | undefined>;

function read(folder: string): Stories {
    const files = new Map<string, string | undefined>();
    const walk = (relative: string): void => {
        for (const entry of readdirSync(join(folder, relative), { withFileTypes: true })) {
            const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
            if (entry.isDirectory()) {
                if (entry.name !== '__fixtures__') {
                    walk(path);
                }
            } else {
                const held = path === runner || path.endsWith('.spec.yaml');
                files.set(path, held ? readFileSync(join(folder, path), 'utf8') : undefined);
            }
        }
    };
    walk('');
    return files;
}

// invariant: a folder of stories, the face's or an extension's, holds documents that name no `env` and no `serve` of
// their own, and no code but the one runner.
function strays(folder: Stories): readonly string[] {
    return [...folder.keys()].toSorted().flatMap((path) => {
        if (path === runner) {
            return [];
        }
        if (path.endsWith('.spec.yaml')) {
            const lines = (folder.get(path) ?? '').split('\n');
            return ['env', 'serve']
                .filter((key) => lines.some((line) => line.startsWith(`${key}:`)))
                .map((key) => `${path}: names \`${key}\`, ${escapes}`);
        }
        if (['.ts', '.mts', '.js', '.mjs'].some((suffix) => path.endsWith(suffix))) {
            return [
                `${path}: is code beside the runner, and could run the program with no home of its own`,
            ];
        }
        return [];
    });
}

// invariant: a story of the command line is run through the one runner, so each run gets the home it hands: no
// document names an `env` or a `serve` of its own, which would win over the runner's, and no file of the stories but the
// runner is code that could run the program. The runner itself runs no process: it is loaded by every worker, and the
// program is built once a run by the global setup the project declares.
function bypassing(folder: Stories): readonly string[] {
    const raw = folder.get(runner) ?? '';
    return [
        ...(raw.includes(runnerHome) ? [] : [`${runner}: hands no run ${runnerHome}`]),
        ...(raw.includes('node:child_process') ? [`${runner}: ${builds}`] : []),
        ...strays(folder),
    ];
}

function sound(): Map<string, string | undefined> {
    return new Map([
        [runner, `defaults: {\n    ${runnerHome},\n}\n`],
        [
            'machinefile/a.spec.yaml',
            'description: a\nruns:\n    - command: machines list\n      exit: 0\n',
        ],
    ]);
}

// value: the name of the old program, written in pieces as the rule I-34 writes it, which no segment of a ground's path
// may be (plan amendment 121 (d)).
const oldProgram = ['sta', 'tion'].join('');

function grounds(folder: string): readonly string[] {
    return readdirSync(folder, { recursive: true, withFileTypes: true })
        .map((entry) => join(entry.parentPath, entry.name).slice(folder.length + 1))
        .filter((path) => path.split('/').includes('__fixtures__'));
}

// invariant: no ground lays the old program, at any place and under any folder of it (DECISIONS "no backward
// compatibility before a real V1").
function laysTheOldProgram(paths: readonly string[]): readonly string[] {
    return paths.filter((path) =>
        path.split('/').some((segment) => segment.toLowerCase() === oldProgram),
    );
}

describe('stories', () => {
    test('no ground of a story lays the old program', () => {
        // Given - every file of every ground of the stories, the face's and each extension's
        const laid = [
            ...grounds(stories),
            ...readdirSync(extensions)
                .map((name) => join(extensions, name, 'specs', 'stories'))
                .filter((folder) => existsSync(folder))
                .flatMap((folder) => grounds(folder).map((path) => `${folder}/${path}`)),
        ];

        // Then - none stands where the old program does, and the rule bites on one that would
        expect(laid.length).toBeGreaterThan(0);
        expect(laysTheOldProgram(laid)).toStrictEqual([]);
        const bitten = [
            `quit/__fixtures__/a/home/.local/bin/${oldProgram}`,
            `quit/__fixtures__/a/home/.config/${oldProgram}/settings.yaml`,
            `quit/__fixtures__/a/bin/${oldProgram.toUpperCase()}`,
        ];
        expect(
            laysTheOldProgram([
                ...bitten,
                `quit/__fixtures__/a/home/.local/bin/${oldProgram}s`,
                'quit/__fixtures__/a/home/.local/bin/spwn-next',
            ]),
        ).toStrictEqual(bitten);
    });

    test('testEveryStoryRunsThroughTheOneRunner: the stories of the face and of every extension', () => {
        // Given - the stories of the command line, and those of each extension that has some
        const folders = readdirSync(extensions)
            .map((name) => join(extensions, name, 'specs', 'stories'))
            .filter((folder) => existsSync(folder));

        // Then - each one runs through the one runner
        expect(folders.length).toBeGreaterThan(0);
        expect(bypassing(read(stories))).toStrictEqual([]);
        expect(
            folders.flatMap((folder) => strays(read(folder)).map((one) => `${folder}/${one}`)),
        ).toStrictEqual([]);
    });

    test.each([
        {
            bends: (_: Map<string, string | undefined>): void => {},
            does: 'the stories as they are',
            want: [],
        },
        {
            bends: (tree: Map<string, string | undefined>): void => {
                tree.set(
                    'machinefile/a.spec.yaml',
                    'description: a\nenv:\n    - HOME=/home/ada\nruns:\n    - command: machines list\n      exit: 0\n',
                );
            },
            does: 'a document with a home of its own',
            want: [`machinefile/a.spec.yaml: names \`env\`, ${escapes}`],
        },
        {
            bends: (tree: Map<string, string | undefined>): void => {
                tree.set(
                    'machinefile/a.spec.yaml',
                    'description: a\nserve: [mcp]\nruns:\n    - command: machines list\n      exit: 0\n',
                );
            },
            does: 'a document that serves',
            want: [`machinefile/a.spec.yaml: names \`serve\`, ${escapes}`],
        },
        {
            bends: (tree: Map<string, string | undefined>): void => {
                tree.set('machinefile/bypass.spec.ts', undefined);
            },
            does: 'code beside the runner',
            want: [
                'machinefile/bypass.spec.ts: is code beside the runner, and could run the program with no home of its own',
            ],
        },
        {
            bends: (tree: Map<string, string | undefined>): void => {
                tree.set(runner, 'defaults: {}\n');
            },
            does: 'a runner with no home',
            want: [`${runner}: hands no run ${runnerHome}`],
        },
        {
            bends: (tree: Map<string, string | undefined>): void => {
                tree.set(
                    runner,
                    `import { execFileSync } from 'node:child_process';\nexecFileSync('go', ['build']);\ndefaults: {\n    ${runnerHome},\n}\n`,
                );
            },
            does: 'a runner that builds the program',
            want: [`${runner}: ${builds}`],
        },
    ])('testEveryStoryRunsThroughTheOneRunner: $does', ({ bends, want }) => {
        // Given - the sound stories, bent as the case says
        const tree = sound();
        bends(tree);

        // Then - the rule says exactly what the case wants
        expect(bypassing(tree)).toStrictEqual(want);
    });
});
