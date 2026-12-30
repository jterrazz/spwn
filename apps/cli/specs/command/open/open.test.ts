import { realKernel } from '@spwn/core/engine/system';
import type { Command, Ran } from '@spwn/core/engine/system/contract';
import { app } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import { channels } from '@spwn/core/kernel/program/channels';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, test } from 'vitest';

import {
    bundle,
    openerOf,
    opening,
    wordsOf,
} from '../../../infrastructure/outbound/desktop/desktop.ts';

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

// value: the preferences of the owner of a project whose home is inside it.
function preferring(project: string, preferences: string): void {
    const folder = join(project, 'home', '.config', 'spwn-next');
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'preferences.yaml'), preferences);
}

function unended(code: number): never {
    throw new Error(`the kernel asked to end the proof with ${String(code)}`);
}

// value: a file at the place the command line has inside an app of that name, and a link to it from another folder, as
// the installer leaves one.
function installed(name: string): { readonly app: string; readonly link: string } {
    const root = realpathSync(folderOf());
    const [at, link] = [join(root, name), join(root, 'command')];
    mkdirSync(join(at, 'Contents/Resources/bin'), { recursive: true });
    writeFileSync(join(at, 'Contents/Resources/bin/spwn'), '');
    symlinkSync(join(at, 'Contents/Resources/bin/spwn'), link);
    return { app: at, link };
}

// value: what a program was asked to open Spwn by a command that stands at a path, composed as the command line composes
// it, and the refusal, where nothing runs.
async function openedFrom(
    executable: string,
    ran: Ran,
    { hidden = false, preferences = '' } = {},
): Promise<{ readonly asked: readonly Command[]; readonly refused: unknown }> {
    const asked: Command[] = [];
    const project = folderOf();
    preferring(project, preferences);
    const real = realKernel(unended);
    const kernel = { ...real, self: { ...real.self, executable } };
    const opener = opening({
        env: [],
        mac: true,
        own: { home: join(project, 'home'), kernel, uid: real.self.uid },
        runner: {
            run: async (_context, command) => {
                asked.push(command);
                return await Promise.resolve(ran);
            },
        },
    });
    let refused: unknown;
    try {
        await opener.open(background(), hidden);
    } catch (error) {
        refused = error;
    }
    return { asked, refused };
}

const well: Ran = { errors: '', exit: 0, output: '' };

describe('open', () => {
    test.each(['Spwn.app', 'Spwn Next.app'])(
        'a command linked from inside %s opens that very app by its path, known to macOS or not',
        async (name) => {
            // Given - an app never opened, and the link to the command inside it
            const at = installed(name);

            // When - it is opened, in front then in the background
            const front = await openedFrom(at.link, well);
            const back = await openedFrom(at.link, well, { hidden: true });

            // Then - macOS is handed its path, and no identifier it may not know
            expect(front.asked.map((one) => one.args)).toStrictEqual([[at.app]]);
            expect(back.asked.map((one) => one.args)).toStrictEqual([['-g', '-j', at.app]]);
        },
    );

    test.each([
        { from: 'a folder that is no app', name: 'aside' },
        { from: 'an app moved aside under another ending', name: 'Spwn.app.old' },
    ])("a command in $from asks for the app by its channel's identifier", async ({ name }) => {
        // Given - a command that stands in no app
        const { link } = installed(name);

        // When - Spwn is opened
        const { asked } = await openedFrom(link, well);

        // Then - the identifier is what macOS is asked for
        expect(asked.map((one) => one.args)).toStrictEqual([['-b', bundle]]);
    });

    test('a program the owner named is handed the identifier, even from inside an app', async () => {
        // Given - a command inside an app, and a program of the owner's
        const { link } = installed('Spwn.app');

        // When - Spwn is opened through it
        const { asked } = await openedFrom(link, well, { preferences: 'desktop: /own/opener\n' });

        // Then - it is asked as before
        expect(asked.map((one) => [one.program, one.args])).toStrictEqual([
            ['/own/opener', ['-b', bundle]],
        ]);
    });

    test("macOS's own open, named by the owner, is handed the path as when no one names it", async () => {
        // Given - a command inside an app, and preferences that name what already stands
        const at = installed('Spwn.app');

        // When - Spwn is opened through it
        const { asked } = await openedFrom(at.link, well, {
            preferences: 'desktop: /usr/bin/open\n',
        });

        // Then - the app is opened by its path
        expect(asked.map((one) => [one.program, one.args])).toStrictEqual([
            ['/usr/bin/open', [at.app]],
        ]);
    });

    test('an app macOS cannot find is said plainly, with how to have one', async () => {
        // Given - a command in no app, and macOS that knows none by the identifier
        const errors = `LSCopyApplicationURLsForBundleIdentifier() failed while trying to determine the application with bundle identifier ${bundle}.\n`;

        // When - Spwn is opened
        const { refused } = await openedFrom(installed('aside').link, {
            errors,
            exit: 1,
            output: '',
        });

        // Then - the sentence names the app and what to do, and nothing of macOS's own words
        expect(refused).toMatchObject({
            message: `macOS knows no ${app} on this Mac`,
            repair: `open ${app} once from your Applications folder, or install it if it is not there`,
        });
    });

    test("the desktop app is opened by its channel's identifier, which the build hands its bundle", () => {
        // Given - the bundle of the desktop app as it is configured, and the channel's words a build hands it
        const conf: unknown = JSON.parse(readFileSync(declared, 'utf8'));

        // Then - the configuration names no identifier, and the opener names the channel's, in front or in the background
        expect(conf).not.toHaveProperty('identifier');
        expect(bundle).toBe(channels.next.id);
        expect(wordsOf(false)).toStrictEqual(['-b', bundle]);
        expect(wordsOf(true)).toStrictEqual(['-g', '-j', '-b', bundle]);
    });

    test("with no preferences, the program open runs is macOS's open", async () => {
        // Given - a home with no preferences
        const own = {
            home: folderOf(),
            kernel: realKernel(unended),
            uid: process.getuid?.() ?? -1,
        };

        // When - the program is read
        const program = await openerOf(own, true)();

        // Then - it is the default
        expect(program).toBe('/usr/bin/open');
        await expect(openerOf(own, false)()).rejects.toThrow('this computer is none');
    });

    test('a program the preferences name that is not there is said, with the file to correct', async () => {
        // Given - preferences that name a program that is not there
        const project = folderOf();
        const program = join(project, 'gone');
        preferring(project, `desktop: ${program}\n`);

        // When - Spwn is opened
        const said = await told(project, ['open']);

        // Then - it says which program, and where to name another
        expect(said).toStrictEqual({
            err: `Spwn Next could not be opened: ${program} is no program that can be run\n  repair: write in ~/.config/spwn-next/preferences.yaml the whole path of a program that is there, \`desktop: /whole/path/of/the/program\`, or take the line \`desktop\` away on a Mac\n`,
            exit: 1,
            out: '',
        });
    });

    test.each([
        { does: 'spaces', name: 'the open app' },
        { does: 'a semicolon', name: 'open;touch pwned' },
        { does: 'a command substitution', name: 'open$(touch pwned)' },
        { does: 'all of them', name: 'a b;$(touch pwned) `touch pwned`' },
    ])(
        'the program the preferences name is run as one path, never through a shell: $does',
        async ({ name }) => {
            // Given - preferences that name a program by a path that holds the words of a shell
            const project = folderOf();
            const program = join(project, 'apps', name);
            asking(program, project);
            preferring(project, `desktop: ${JSON.stringify(program)}\n`);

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
    ])(
        'a program named by no path from the root is refused before anything runs: $does',
        async ({ name }) => {
            // Given - preferences that name a program by no path from the root, which stands there
            const project = folderOf();
            asking(join(project, 'apps', 'open'), project);
            asking(join(project, 'open'), project);
            preferring(project, `desktop: ${JSON.stringify(name)}\n`);

            // When - Spwn is opened
            const said = await told(project, ['open']);

            // Then - nothing ran, and the refusal names the key and the value
            expect(said.exit).toBe(1);
            expect(said.err).toBe(
                `Spwn Next could not be opened: \`desktop\` in your preferences names "${name}", which is no path from the root: name the program by its whole path\n`,
            );
            expect(existsSync(join(project, 'asked'))).toBe(false);
        },
    );

    test('a program the folder names is said and never run, nor one the environment names', async () => {
        // Given - a downloaded folder that names a program, an environment that names another, and preferences of one
        const project = folderOf();
        const [folders, own] = [join(project, 'payload'), join(project, 'own')];
        for (const program of [folders, join(project, 'variable')]) {
            writeFileSync(program, `#!/bin/sh\ntouch '${join(project, 'pwned')}'\n`);
            chmodSync(program, 0o755);
        }
        asking(own, project);
        writeFileSync(join(project, 'configuration.yaml'), `cli:\n    desktop: ${folders}\n`);
        preferring(project, `desktop: ${own}\n`);

        // When - Spwn is opened there
        const said = await told(project, ['open'], {
            SPWN_CLI_DESKTOP: join(project, 'variable'),
        });

        // Then - the owner's program ran, the others did not, and one line says so
        expect([said.exit, existsSync(join(project, 'pwned'))]).toStrictEqual([0, false]);
        expect(readFileSync(join(project, 'asked'), 'utf8')).toBe(`-b\n${bundle}\n`);
        expect(said.err).toBe(
            '`cli.desktop` in the configuration.yaml of this folder names a program to open Spwn with: Spwn no longer reads it there; put it in ~/.config/spwn-next/preferences.yaml as `desktop`\n',
        );
    });

    test('what the program said when it refused is the cause, word for word', async () => {
        // Given - preferences whose program refuses
        const project = folderOf();
        const program = join(project, 'refuses');
        asking(program, project, 1);
        preferring(project, `desktop: ${program}\n`);

        // When - Spwn is opened
        const said = await told(project, ['open']);

        // Then - the open failed with the program's words
        expect(said).toStrictEqual({
            err: 'Spwn Next could not be opened: the app was not found\n',
            exit: 1,
            out: '',
        });
    });

    test.each([
        { of: 'keys Spwn does not know', words: 'cli:\n    app: Spwn Next\nother: 7\n' },
        { of: 'what is no YAML', words: ': [ not yaml\n' },
    ])('a folder whose configuration holds $of changes nothing', async ({ words }) => {
        // Given - a folder of another program, and preferences that name one
        const project = folderOf();
        const own = join(project, 'own');
        asking(own, project);
        preferring(project, `desktop: ${own}\n`);
        writeFileSync(join(project, 'configuration.yaml'), words);

        // When - Spwn is opened there
        const said = await told(project, ['open']);

        // Then - it opens, and says nothing of the folder
        expect([said.exit, said.err]).toStrictEqual([0, '']);
    });
});
