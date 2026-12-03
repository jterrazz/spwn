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

import { alive, apart, homed, homeless, ownHomes, soon, started, unmade } from '../__setup__/homes.ts';
import { bypasses, homes } from '../__setup__/told.ts';

const whole = fileURLToPath(new URL('../', import.meta.url));
const strays: string[] = [];

afterAll(async () => {
    await unmade();
    for (const stray of strays) {
        rmSync(stray, { force: true, recursive: true });
    }
});

// value: a folder of the short root that `homed` did not make, named with the prefix and open with the mode given.
function stray(prefix: string, mode: number): string {
    const folder = realpathSync(mkdtempSync(join(realpathSync('/tmp'), prefix)));
    chmodSync(folder, mode);
    strays.push(folder);
    return folder;
}

// value: a link to the folder given, in a folder of the system's temporary files.
function linkTo(folder: string): string {
    const at = mkdtempSync(join(tmpdir(), 'link-'));
    strays.push(at);
    symlinkSync(folder, join(at, 'home'));
    return join(at, 'home');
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
        const from = Date.now();
        await unmade();
        const took = Date.now() - from;

        // Then - it started, and the end of the proof waited on it no more than five seconds, the run gone
        expect([starting, took < 5000, alive(run.pid), run.signalCode]).toStrictEqual([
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
        const cases: readonly (readonly [string, readonly string[] | undefined, boolean])[] = [
            ['the environment of the proof, inherited', undefined, false],
            ['the environment of the proof, written out', [`PATH=/usr/bin:/bin`, `HOME=${own}`, `TMPDIR=${tmpdir()}`], false],
            ['the real home, named', ['PATH=/bin', `HOME=${own}`], false],
            ['the real home, through a link', ['PATH=/bin', `HOME=${linkTo(own)}`], false],
            ['no home', ['PATH=/bin'], false],
            ['two homes, the last of which a program reads', [`HOME=${made}`, `HOME=${own}`], false],
            ['a home outside the short root', ['HOME=/'], false],
            ['a folder the proof made, not homed', apart(mkdtempSync(join(tmpdir(), 'made-'))), false],
            ['a folder of the system outside the home', [...apart(made), `XDG_CONFIG_HOME=${own}/.config`], false],
            ['the agent of keys of the proof', [...apart(made), 'SSH_AUTH_SOCK=/tmp/agent.sock'], false],
            ['the short root itself', ['PATH=/bin', 'HOME=/tmp'], false],
            ['a folder of the short root named otherwise', apart(stray('x', 0o700)), false],
            ['a folder of the short root open to others', apart(stray('w', 0o755)), false],
            ['a folder of the short root named w and more than six', apart(stray('w-long', 0o700)), false],
            ['the home a story is handed', apart(made, { PATH: '/usr/bin:/bin' }), true],
            ['a home made in the short root', apart(homed()), true],
            ['a folder inside a home made in the short root', apart(join(homed(), 'deeper')), true],
        ];

        // When - each is judged
        const judged = cases.map(([does, env]) => [does, homeless(env) === '']);

        // Then - only the homes made for the runs pass
        expect(own).not.toBe('');
        expect(judged).toStrictEqual(cases.map(([does, , passes]) => [does, passes]));
    });

    test('testEveryRunOfTheProgramIsTold: no file of the proofs starts a process or names the program outside the runners of the homes', () => {
        // Given - every file of the proofs of the whole program, and journeys written as a proof would write them
        const read = proofs().flatMap((file) =>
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
        ];

        // When - each is read
        const said = journeys.map(([does, source]) => [does, bypasses('journey.ts', source)]);

        // Then - the proofs bypass nothing, the homes are among them, and each journey is said as written
        expect(proofs()).toContain(homes);
        expect(read).toStrictEqual([]);
        expect(said).toStrictEqual(journeys.map(([does, , want]) => [does, want]));
    });
});
