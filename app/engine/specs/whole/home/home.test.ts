import {
    chmodSync,
    existsSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { apart, homeless, ownHomes, shortRoot } from '../__setup__/apart.ts';
import { alive, homed, inTree, soon, started, unmade } from '../__setup__/homes.ts';

const whole = fileURLToPath(new URL('../', import.meta.url));
const strays: string[] = [];

afterAll(async () => {
    await unmade();
    for (const folder of strays) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: the functions of the homes that may start a process: `spawned` a run that keeps going, `toldBy` a run that
// ends, `inTree` a tool of the build from the root of the tree.
const starters = new Set(['spawned', 'toldBy', 'inTree']);

// value: the functions of the homes that run the program, the engine's entry or the command line's, each through a
// starter and its guard.
const runners = new Set(['refusedIn', 'opened', 'told', 'following']);

// value: the file that holds the starters and the runners.
const homes = '__setup__/homes.ts';

// value: what starts a process, read on a line whose strings are blanked but for the name of a module it imports:
// Bun's starters and its shell, Bun taken whole, its own module, and the module of child processes.
const spawning =
    /\bB[u]n\.(?:spawn|spawnSync)\b|\bB[u]n\.\$|\bB[u]n\b(?!\.\w)|['"`](?:node:)?(?:child[_]process|bu[n])['"`]/u;
const entries = /\b(?:en[t]ry|c[l]i)\b/u;
const declaring = /^const (?:en[t]ry|c[l]i) = /u;
const declared = /^(?:export )?(?:async )?function (?<name>\w+)/u;
const quoted = /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/gu;

// value: code that a string goes on as the name of a module it imports, on its line or the line before.
const importing = /\b(?:from|import|require)\s*\(?\s*$/u;

// value: a line of code with the words of each string blanked, but for a string that names a module the code imports,
// which is code: `before` is the line of code above, blanked the same way.
function blanked(line: string, before: string): string {
    let code = '';
    let from = 0;
    for (const found of line.matchAll(quoted)) {
        code += line.slice(from, found.index);
        code += importing.test(`${before}\n${code}`) ? found[0] : "''";
        from = found.index + found[0].length;
    }
    return code + line.slice(from);
}

// value: the function a line declares, or goes on with indented or closing, or none at the top of the file.
function belonging(line: string, before: string): string {
    return declared.exec(line)?.groups?.name ?? (/^[^\s})]/u.test(line) ? '' : before);
}

// value: what one line of code does that only the homes may, in one sentence each.
function bypassed(file: string, code: string, within: string): readonly string[] {
    const found: string[] = [];
    if (spawning.test(code) && !(file === homes && starters.has(within))) {
        found.push(
            `${within === '' ? 'the file' : within} starts a process: only ${[...starters].join(', ')} do, so a run of the program goes through told and its home`,
        );
    }
    const allowed = file === homes && (runners.has(within) || declaring.test(code));
    if (entries.test(code) && !allowed) {
        found.push('the program is run outside told, so its run escapes the home it is handed');
    }
    return found;
}

// invariant: the program is run by `told`, `following`, `opened` and `refusedIn` alone, so no run of it escapes the
// home it is handed and the guard that holds it: no function of a file of the proofs but the starters of the homes
// starts a process, and the program's entries, by the names the homes declare them under, are named by the runners
// of the homes alone, where they are declared; a path of the program written anywhere else runs nothing but through
// a process, which only a starter starts. What a file does otherwise is said at its line; a comment, and the words of
// a string, say nothing, but the name of a module a line imports, even on the line after its `import(`, is read.
function bypasses(file: string, source: string): readonly string[] {
    let within = '';
    let before = '';
    return source.split('\n').flatMap((line, at) => {
        within = belonging(line, within);
        if (line.trimStart().startsWith('//')) {
            return [];
        }
        const code = blanked(line, before);
        before = code;
        return bypassed(file, code, within).map((said) => `${file}:${String(at + 1)}: ${said}`);
    });
}

// value: a folder of the short root that `homed` did not make, named with the prefix and open with the mode given.
function stray(prefix: string, mode: number): string {
    const made = mkdtempSync(join(shortRoot(), prefix));
    const folder = realpathSync(made);
    chmodSync(folder, mode);
    strays.push(folder);
    return folder;
}

// value: a folder of the system's temporary files, removed when the proof ends.
function aside(prefix: string): string {
    const folder = mkdtempSync(join(tmpdir(), prefix));
    strays.push(folder);
    return folder;
}

// value: a link to the folder given, in a folder of the system's temporary files.
function linkTo(folder: string): string {
    const at = join(aside('link-'), 'home');
    symlinkSync(folder, at);
    return at;
}

// value: every file of the proofs of the whole program, by its path from their folder.
function proofs(folder = whole): readonly string[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((one) => {
        const at = join(folder, one.name);
        if (one.isDirectory()) {
            return proofs(at);
        }
        return one.name.endsWith('.ts') ? [relative(whole, at)] : [];
    });
}

// value: whether the end of the proof, which kills every run still going, took less than five seconds.
async function endedInTime(): Promise<boolean> {
    const from = performance.now();
    await unmade();
    return performance.now() - from < 5000;
}

function real(home: string): string {
    return `the home of the run, ${home}, is the real home of whoever runs the proof`;
}

function unhomed(home: string): string {
    return `the home of the run, ${home}, is in no folder homed made in ${shortRoot()}`;
}

// value: every environment a run may be handed beside a home made for the proof and the real one, each with the
// sentence it is refused with, or nothing when it may go.
function environments(
    made: string,
    own: string,
): readonly (readonly [string, readonly string[] | undefined, string])[] {
    const linked = linkTo(own);
    const unhomedFolder = aside('made-');
    const shortFolders = [stray('x', 0o700), stray('w', 0o755), stray('w-long', 0o700)];
    return [
        [
            'the environment of the proof, inherited',
            undefined,
            'the run inherits the environment of the proof, and with it its home',
        ],
        [
            'the environment of the proof, written out',
            ['PATH=/usr/bin:/bin', `HOME=${own}`, `TMPDIR=${tmpdir()}`],
            real(own),
        ],
        ['the real home, named', ['PATH=/bin', `HOME=${own}`], real(own)],
        ['the real home, through a link', ['PATH=/bin', `HOME=${linked}`], real(linked)],
        ['no home', ['PATH=/bin'], 'the run names 0 homes, and a run names one, made for it'],
        [
            'two homes, the last of which a program reads',
            [`HOME=${made}`, `HOME=${own}`],
            'the run names 2 homes, and a run names one, made for it',
        ],
        ['a home outside the short root', ['HOME=/'], unhomed('/')],
        ['a folder the proof made, not homed', apart(unhomedFolder), unhomed(unhomedFolder)],
        [
            'a folder of the system outside the home',
            [...apart(made), `XDG_CONFIG_HOME=${own}/.config`],
            `the run keeps XDG_CONFIG_HOME at ${own}/.config, outside its home`,
        ],
        [
            'the agent of keys of the proof',
            [...apart(made), 'SSH_AUTH_SOCK=/tmp/agent.sock'],
            'the run carries SSH_AUTH_SOCK, which leads out of its home',
        ],
        ['the short root itself', ['PATH=/bin', 'HOME=/tmp'], unhomed('/tmp')],
        ...['named otherwise', 'open to others', 'named w and more than six'].map(
            (does, at) =>
                [
                    `a folder of the short root ${does}`,
                    apart(shortFolders[at] ?? ''),
                    unhomed(shortFolders[at] ?? ''),
                ] as const,
        ),
        ['the home a story is handed', apart(made, { PATH: '/usr/bin:/bin' }), ''],
        ['a home made in the short root', apart(homed()), ''],
        ['a folder inside a home made in the short root', apart(join(homed(), 'deeper')), ''],
    ];
}

describe('home', () => {
    test('testARunThatOutlivesItsProofIsKilled: a run that ignores SIGTERM is killed two seconds after its proof ends', async () => {
        // Given - a run that ignores SIGTERM and keeps going
        const home = homed();
        const run = started(home, [
            '/bin/sh',
            '-c',
            `trap '' TERM; : > "$HOME/started"; exec sleep 30`,
        ]);
        const starting = await soon(() => existsSync(join(home, 'started')));

        // When - the proof ends
        const inTime = await endedInTime();

        // Then - it started, and the end of the proof waited on it no more than five seconds, the run killed
        expect([starting, inTime, alive(run.pid), run.signalCode]).toStrictEqual([
            true,
            true,
            false,
            'SIGKILL',
        ]);
    }, 20_000);

    test('testARunNeverReachesTheRealHome: the guard refuses every environment that reaches the real home, and passes the one a story is handed', () => {
        // Given - a home made for the proof, the real ones, and every environment a run may be handed
        const made = homed();
        const [own = ''] = ownHomes();
        const cases = environments(made, own);

        // When - each is judged
        const judged = cases.map(([does, env]) => [does, homeless(env)]);

        // Then - only the homes made for the runs pass, and each other is refused in its own sentence
        expect(own).not.toBe('');
        expect(judged).toStrictEqual(cases.map(([does, , said]) => [does, said]));
    });

    test('testEveryRunOfTheProgramIsTold: no file of the proofs starts a process or names the program outside the runners of the homes', () => {
        // Given - every file of the proofs of the whole program, and journeys written as a proof would write them
        const files = proofs();
        const read = files.flatMap((file) =>
            bypasses(file, readFileSync(join(whole, file), 'utf8')),
        );
        const journeys: readonly (readonly [string, string, readonly string[]])[] = [
            [
                'a run through told',
                "import { told } from '../__setup__/homes.ts';\n\nfunction journey(): void {\n    told(home, ['status']);\n}\n",
                [],
            ],
            [
                'a process a proof starts itself',
                "function journey(): void {\n    Bun.spawnSync(['/tmp/spwn', 'machines', 'list']);\n}\n",
                [
                    'journey.ts:2: journey starts a process: only spawned, toldBy, inTree do, so a run of the program goes through told and its home',
                ],
            ],
            [
                'a run that keeps answering, through following',
                "function journey(): void {\n    following(home, ['logs', '--follow']);\n}\n",
                [],
            ],
            [
                'the command line handed to another helper',
                'function journey(): void {\n    inTree([process.execPath, cli, "machines", "list"]);\n}\n',
                [
                    'journey.ts:2: the program is run outside told, so its run escapes the home it is handed',
                ],
            ],
            [
                'a starter of the homes written in another file',
                "function spawned(): void {\n    Bun.spawn(['sh']);\n}\n",
                [
                    'journey.ts:2: spawned starts a process: only spawned, toldBy, inTree do, so a run of the program goes through told and its home',
                ],
            ],
            [
                'a process started through the module of child processes',
                "import { execFileSync } from 'node:child_process';\n\nexecFileSync('/bin/sh', ['-c', 'echo $HOME']);\n",
                [
                    'journey.ts:1: the file starts a process: only spawned, toldBy, inTree do, so a run of the program goes through told and its home',
                ],
            ],
            [
                'the module of child processes required',
                'const run = require("child_process");\n',
                [
                    'journey.ts:1: the file starts a process: only spawned, toldBy, inTree do, so a run of the program goes through told and its home',
                ],
            ],
            [
                'the module of child processes imported later, its name on a line of its own',
                "async function journey(): Promise<void> {\n    const { spawn } = await import(\n        `node:child_process`\n    );\n}\n",
                [
                    'journey.ts:3: journey starts a process: only spawned, toldBy, inTree do, so a run of the program goes through told and its home',
                ],
            ],
            [
                "Bun's shell",
                'function journey(): void {\n    void Bun.$`ls ~`;\n}\n',
                [
                    'journey.ts:2: journey starts a process: only spawned, toldBy, inTree do, so a run of the program goes through told and its home',
                ],
            ],
            [
                'Bun taken apart',
                'const { spawnSync } = Bun;\n',
                [
                    'journey.ts:1: the file starts a process: only spawned, toldBy, inTree do, so a run of the program goes through told and its home',
                ],
            ],
            [
                "Bun's own module",
                "import { spawn } from 'bun';\n",
                [
                    'journey.ts:1: the file starts a process: only spawned, toldBy, inTree do, so a run of the program goes through told and its home',
                ],
            ],
            [
                'a word of a string that only names the module',
                "const said = 'from child_process';\n",
                [],
            ],
        ];

        // When - each is read, and a tool of the build is handed an entry of the program by its path
        const said = journeys.map(([does, source]) => [does, bypasses('journey.ts', source)]);
        const aimed = '/nowhere/app/engine/engine.bin.ts';
        const handed = (): unknown => inTree(['bun', aimed], {});
        const ranBy = (): unknown => inTree(['bun', 'run', '--smol', 'nowhere/spwn.bin.ts'], {});
        const itself = (): unknown => inTree([aimed], {});

        // Then - the proofs bypass nothing, the homes are among them, each journey is said as written, and the tool
        // runs nothing
        expect(files).toContain(homes);
        expect(read).toStrictEqual([]);
        expect(said).toStrictEqual(journeys.map(([does, , want]) => [does, want]));
        expect(handed).toThrow(
            `bun ${aimed}: ${aimed} is an entry of the program, which told and the runners of the homes alone run`,
        );
        expect(ranBy).toThrow(
            'bun run --smol nowhere/spwn.bin.ts: nowhere/spwn.bin.ts is an entry of the program, which told and the runners of the homes alone run',
        );
        expect(itself).toThrow(
            `${aimed}: ${aimed} is an entry of the program, which told and the runners of the homes alone run`,
        );
    });
});
