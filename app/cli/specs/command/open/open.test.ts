import { realKernel } from '@spwn/core/engine/system';
import { channels } from '@spwn/core/kernel/configuration/channels';
import { background } from '@spwn/core/kernel/confirmation/context';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';

import { bundle, configuredIn, wordsOf } from '../../../infrastructure/outbound/desktop/desktop.ts';

// value: the shipped command line's entry, run by the Bun that runs the proof.
const entry = fileURLToPath(new URL('../../../spwn.bin.ts', import.meta.url));

// value: the configuration of the desktop app's bundle, which a build completes with its channel's names.
const declared = fileURLToPath(
    new URL('../../../../desktop/native/tauri.conf.json', import.meta.url),
);

// value: the folders the proofs made, under a short root.
const made: string[] = [];

function folderOf(): string {
    const folder = mkdtempSync(join(tmpdir(), 'spwn-open-'));
    made.push(folder);
    return folder;
}

afterEach(() => {
    for (const folder of made.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

// value: a program at a path, which writes the words it was handed, one a line, to the file `asked` of the project,
// then ends as it is told.
function asking(path: string, project: string, exit = 0): void {
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(
        path,
        `#!/bin/sh\nfor word in "$@"; do printf '%s\\n' "$word"; done > '${join(project, 'asked')}'\necho 'the app was not found' >&2\nexit ${String(exit)}\n`,
    );
    chmodSync(path, 0o755);
}

// value: what the command line said and how it ended, asked in a project with no terminal, its home inside it.
async function told(
    project: string,
    args: readonly string[],
    env: Readonly<Record<string, string>> = {},
): Promise<{ readonly err: string; readonly exit: number; readonly out: string }> {
    const done = Bun.spawn([process.execPath, entry, ...args], {
        cwd: project,
        env: { HOME: join(project, 'home'), ...env },
        stderr: 'pipe',
        stdin: 'ignore',
        stdout: 'pipe',
    });
    const [exit, out, err] = await Promise.all([
        done.exited,
        new Response(done.stdout).text(),
        new Response(done.stderr).text(),
    ]);
    return { err, exit, out };
}

function unended(code: number): never {
    throw new Error(`the kernel asked to end the proof with ${String(code)}`);
}

describe('open', () => {
    test("the desktop app is opened by its channel's identifier, which the build hands its bundle", () => {
        // Given - the bundle of the desktop app as it is configured, and the channel's words a build hands it
        const conf: unknown = JSON.parse(readFileSync(declared, 'utf8'));

        // Then - the configuration names no identifier, and the opener names the channel's, in front or in the background
        expect(conf).not.toHaveProperty('identifier');
        expect(bundle).toBe(channels.next.id);
        expect(wordsOf(false)).toStrictEqual(['-b', bundle]);
        expect(wordsOf(true)).toStrictEqual(['-g', '-j', '-b', bundle]);
    });

    test("with no file of the configuration, the program open runs is macOS's open", async () => {
        // Given - a project with no configuration.yaml
        const project = folderOf();

        // When - the program is read
        const program = await configuredIn(
            realKernel(unended),
            project,
            process.getuid?.() ?? -1,
        )(background());

        // Then - it is the default
        expect(program).toBe('/usr/bin/open');
    });

    test.each([
        { does: 'spaces', name: 'the open app' },
        { does: 'a semicolon', name: 'open;touch pwned' },
        { does: 'a command substitution', name: 'open$(touch pwned)' },
        { does: 'all of them', name: 'a b;$(touch pwned) `touch pwned`' },
    ])(
        'the program the configuration names is run as one path, never through a shell: $does',
        async ({ name }) => {
            // Given - a project whose configuration names a program by a path that holds the words of a shell
            const project = folderOf();
            const program = join(project, 'apps', name);
            asking(program, project);
            writeFileSync(
                join(project, 'configuration.yaml'),
                `cli:\n    desktop: ${JSON.stringify(program)}\n`,
            );

            // When - Spwn is opened, then opened in the background
            const front = await told(project, ['open']);
            const frontAsked = readFileSync(join(project, 'asked'), 'utf8');
            const back = await told(project, ['open', '--background']);
            const backAsked = readFileSync(join(project, 'asked'), 'utf8');

            // Then - that very file ran, handed the identifier of the app as its words, and no shell ran a word of it
            expect(front).toStrictEqual({
                err: '',
                exit: 0,
                out: 'Spwn Next is opening. spwn-next status says when it is open.\n',
            });
            expect(frontAsked).toBe(`-b\n${bundle}\n`);
            expect(back.exit).toBe(0);
            expect(backAsked).toBe(`-g\n-j\n-b\n${bundle}\n`);
            expect(
                [join(project, 'pwned'), join(project, 'apps', 'pwned')].filter((path) =>
                    existsSync(path),
                ),
            ).toStrictEqual([]);
        },
    );

    test.each([
        { does: 'a path from the project', name: 'apps/open' },
        { does: 'a path from the folder above', name: '../open' },
        { does: 'a bare name', name: 'open' },
        { does: 'nothing', name: '' },
    ])(
        'a program named by no path from the root is refused before anything runs: $does',
        async ({ name }) => {
            // Given - a project whose configuration names a program by no path from the root, which stands there
            const project = folderOf();
            asking(join(project, 'apps', 'open'), project);
            asking(join(project, 'open'), project);
            writeFileSync(
                join(project, 'configuration.yaml'),
                `cli:\n    desktop: ${JSON.stringify(name)}\n`,
            );

            // When - Spwn is opened
            const said = await told(project, ['open']);

            // Then - nothing ran, and the refusal names the key and the value
            expect(said.exit).toBe(1);
            expect(said.err).toBe(
                `Spwn Next could not be opened: cli.desktop names "${name}", which is no path from the root: name the program by its whole path\n`,
            );
            expect(existsSync(join(project, 'asked'))).toBe(false);
        },
    );

    test('the program is read from the file alone, never from the environment', async () => {
        // Given - a project whose configuration names one program, and an environment that names another
        const project = folderOf();
        const configured = join(project, 'configured');
        const variable = join(project, 'variable');
        asking(configured, project);
        writeFileSync(join(variable), '#!/bin/sh\ntouch pwned\n');
        chmodSync(variable, 0o755);
        writeFileSync(join(project, 'configuration.yaml'), `cli:\n    desktop: ${configured}\n`);

        // When - Spwn is opened with the variable set
        const said = await told(project, ['open'], { SPWN_CLI_DESKTOP: variable });

        // Then - the configured program ran, and the variable's did not
        expect(said.exit).toBe(0);
        expect(readFileSync(join(project, 'asked'), 'utf8')).toBe(`-b\n${bundle}\n`);
        expect(existsSync(join(project, 'pwned'))).toBe(false);
    });

    test('what the program said when it refused is the cause, word for word', async () => {
        // Given - a project whose configured program refuses
        const project = folderOf();
        const program = join(project, 'refuses');
        asking(program, project, 1);
        writeFileSync(join(project, 'configuration.yaml'), `cli:\n    desktop: ${program}\n`);

        // When - Spwn is opened
        const said = await told(project, ['open']);

        // Then - the open failed with the program's words
        expect(said).toStrictEqual({
            err: 'Spwn Next could not be opened: the app was not found\n',
            exit: 1,
            out: '',
        });
    });

    test('a key the section of the command line does not declare refuses the open', async () => {
        // Given - a project whose configuration sets a key the command line's section does not declare
        const project = folderOf();
        writeFileSync(join(project, 'configuration.yaml'), 'cli:\n    app: Spwn Next\n');

        // When - Spwn is opened
        const said = await told(project, ['open']);

        // Then - nothing ran, and the refusal says the key
        expect(said.exit).toBe(1);
        expect(said.err).toContain('`cli.app`, a key its section does not declare');
    });
});
