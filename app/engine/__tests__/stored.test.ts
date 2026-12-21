import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { embedded } from '../stored.generated.ts';
import { answered, entry, stateOf } from './__setup__/entry.ts';
import { asked } from './__setup__/ground.ts';
import { emit, folder, walked } from './__setup__/stored.ts';

const tree = fileURLToPath(new URL('../../../', import.meta.url));
const sealed = (
    /^SEALED = (?<flags>.+)$/mu.exec(readFileSync(join(tree, 'Makefile'), 'utf8'))?.groups?.flags ??
    ''
)
    .split(' ')
    .filter((flag) => flag !== '');

// invariant: a folder of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
const above = realpathSync(mkdtempSync('/tmp/b'));
let program: string | undefined;

afterAll(() => {
    rmSync(above, { force: true, recursive: true });
});

// value: the engine built into its own program as it ships, by `bun build --compile` with the flags of the Makefile,
// once for the file.
function built(): string {
    if (program !== undefined) {
        return program;
    }
    const made = join(above, 'engine');
    const run = Bun.spawnSync(
        [process.execPath, 'build', '--compile', ...sealed, `--outfile=${made}`, entry],
        { cwd: tree },
    );
    expect(run.exitCode).toBe(0);
    program = made;
    return made;
}

// value: the built engine started in a home of its own from a project folder that holds no store, each line asked of
// it on its socket in turn, its answers, and the code it ended with once its stdin closed.
async function askedOfBuilt(
    name: string,
    lines: readonly string[],
    path?: string,
): Promise<{ readonly answers: readonly string[]; readonly ended: number }> {
    const home = join(above, `${name}-h`);
    const project = join(above, `${name}-p`);
    mkdirSync(home, { mode: 0o700 });
    mkdirSync(project, { mode: 0o700 });
    const engine = Bun.spawn([built()], {
        cwd: project,
        env: { HOME: home, ...(path === undefined ? {} : { PATH: path }) },
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'ignore',
    });
    await answered(home);
    const socket = join(stateOf(home), 'engine.sock');
    const answers: string[] = [];
    for (const line of lines) {
        answers.push(await asked(socket, line));
    }
    await engine.stdin.end();
    return { answers, ended: await engine.exited };
}

describe('stored', () => {
    // invariant: the shipped engine hands the program the store it carries, embedded when it was built, never a folder
    // of the environment (PLAN-TS amendment 103 (b)): started from a folder with no store, it lists the store's plugins.
    test('the built engine lists the plugins of the store it carries, started from a folder that holds none', async () => {
        // Given - the engine built into its own program, started in a home from a project with no store
        const lines = ['{"call":"library.list","input":{"kind":"plugin","source":"spwn"}}'];

        // When - the plugins of the store's source are listed
        const { answers, ended } = await askedOfBuilt('store', lines);

        // Then - the store's plugins are there, and the engine ended well
        expect([answers[0]?.includes('"name":"@spwn/git-identity"'), ended]).toStrictEqual([
            true,
            0,
        ]);
    }, 120_000);

    // invariant: the shipped engine hands the journal the keep of every act that ended (PLAN-TS T2-CORE row): an act
    // asked of the built engine, confirmed, is a line of the journal it then shows.
    test('the built engine keeps an act it ended in the journal it shows', async () => {
        // Given - the engine built into its own program, asked to remove a source, confirmed, then to show its journal
        const lines = [
            '{"call":"sources.remove","input":{"name":"acme"},"confirmed":true}',
            '{"call":"journal.show","input":{}}',
        ];

        // When - both are asked in turn
        const { answers, ended } = await askedOfBuilt('keep', lines);

        // Then - the journal holds the removal, and the engine ended well
        expect(answers[1]).toContain('"sentence":"this Mac follows no shared source of that name"');
        expect([answers[1]?.includes('sources.remove'), ended]).toStrictEqual([true, 0]);
    }, 120_000);

    // invariant: the git the engine runs is searched for in fixed folders of the system alone, never on the PATH it was
    // started with (the ruling on K-01): a git planted first on that PATH is never run, whatever the call that runs git.
    test('a git planted first on the PATH the built engine starts with is never run', async () => {
        // Given - a folder whose `git` leaves a mark when run, first on the engine's PATH, and a source to add
        const planted = join(above, 'planted');
        const mark = join(above, 'planted-ran');
        mkdirSync(planted, { mode: 0o700 });
        writeFileSync(join(planted, 'git'), `#!/bin/sh\necho ran > '${mark}'\nexit 1\n`, {
            mode: 0o700,
        });
        const lines = [
            '{"call":"sources.add","input":{"name":"acme","url":"https://127.0.0.1:9/acme.git"},"confirmed":true}',
        ];

        // When - the source is added, which runs git
        const { answers, ended } = await askedOfBuilt('planted', lines, `${planted}:/usr/bin:/bin`);

        // Then - the call reached git and failed there, the planted git left no mark, and the engine ended well
        expect([
            answers[0]?.includes('"code":"library.unreachable"'),
            existsSync(mark),
            ended,
        ]).toStrictEqual([true, false, 0]);
    }, 120_000);

    // invariant: the module the engine imports holds the store's folder byte for byte, as the oracle's `go:embed` does
    // (PLAN-TS amendment 103 (b) refined): a file of the store changed and not generated again is red here.
    test('testTheStoreTheProgramCarriesIsTheFolderByteForByte: the generated module holds every file the store carries, byte for byte as its folder', () => {
        // Given - the module's files, and the store's folder read as it is generated
        const read = walked(folder);

        // Then - the two are the same, path for path and byte for byte
        expect(embedded).toStrictEqual(read);
        expect(Object.keys(embedded)).toStrictEqual(Object.keys(read));
    });

    test('a growing group of plugins stays in order across bounded modules', () => {
        // Given - enough files under one initial to overflow a single module
        const root = join(above, 'growing');
        mkdirSync(join(root, 'plugins'), { recursive: true });
        for (let i = 0; i < 160; i++) {
            writeFileSync(join(root, 'plugins', `sample-${String(i)}.yaml`), 'x'.repeat(100));
        }

        // Then - every file appears once in traversal order within the module limit
        const modules = Object.values(emit(root));
        const lengths = modules.map((source) => source.trimEnd().split('\n').length);
        expect(Math.max(...lengths)).toBeLessThanOrEqual(300);
        const key = /'(?<path>plugins\/[^']+)':/gu;
        const paths = modules.flatMap((source) =>
            Array.from(source.matchAll(key), (match) => match.groups?.path),
        );
        expect(paths).toStrictEqual(Object.keys(walked(root)));
    });

    // invariant: the store is generated as `go:embed` embeds: a link below a folder of a kind refuses it, and a hidden
    // file or a folder of no kind is left out.
    test('a link in a folder of a kind refuses the store, and a hidden file or a folder of no kind is left out', () => {
        // Given - a store of one plugin, a hidden file, a folder of no kind, then a link beside the plugin
        const root = join(above, 'walked');
        mkdirSync(join(root, 'plugins/_inner'), { recursive: true });
        mkdirSync(join(root, 'specs'));
        writeFileSync(join(root, 'plugins/p.yaml'), new Uint8Array([107, 0, 255, 10]));
        writeFileSync(join(root, 'plugins/.hidden'), 'hidden\n');
        writeFileSync(join(root, 'plugins/_inner/q.yaml'), 'inner\n');
        writeFileSync(join(root, 'specs/s.ts'), 'spec\n');
        writeFileSync(join(root, 'README.md'), 'readme\n');
        const clean = walked(root);
        symlinkSync(join(root, 'README.md'), join(root, 'plugins/leak.yaml'));

        // When - the store is walked again
        const linked = (): unknown => walked(root);

        // Then - the plugin alone is carried, as its bytes, and the link refuses the walk
        expect(clean).toStrictEqual({ 'plugins/p.yaml': 'awD/Cg==' });
        expect(linked).toThrow(
            'stored: plugins/leak.yaml is a link or no file, so the engine does not carry it',
        );
    });
});
