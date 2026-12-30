import { createHash } from 'node:crypto';
import {
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    readlinkSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { cleared, guest, installers, plugins, rootOf, scriptOf } from './__setup__/guest.ts';

// value: the part of a script that builds its tools, and the part that places them, the same in every script.
function partsOf(script: string): readonly [string, string] {
    const place = script.indexOf('\n# invariant: a folder is placed whole') + 1;
    return [script.slice(script.indexOf('names='), place), script.slice(place)];
}

// value: how a script opens the folders it looks for commands in, the system's before the home's.
const system = 'export PATH="/usr/local/bin:/usr/bin:/bin:$HOME/.local/bin"\n';

// value: where each command leads, relative to the folder of the home's tools.
function leads(at: ReturnType<typeof guest>, commands: readonly string[]): readonly string[] {
    return commands.map((name) => readlinkSync(join(at.bin, name)).replace(`${at.share}/`, ''));
}

function installed(root: string, commands: readonly string[]): readonly string[] {
    return commands.map((name) => `${root}/bin/${name}`);
}

// invariant: each series cuts before every fourth command in a fresh home. Together they cover every command,
// including the last one, while keeping the longest installers within the same time limit per test.
const starts = [1, 2, 3, 4];
const cuts = installers.flatMap(([name, commands]) =>
    starts.map((first) => [name, first, commands] as const),
);

afterEach(cleared);

describe('installers', () => {
    // invariant: the folder carries the versions and the first eight digits of the sum of what builds it, so an edited
    // recipe lands beside the last one and never leaves an old launcher in place.
    test.each(installers)('%s names its folder by what it builds', (name) => {
        // Given - the recipe of the script and the folder it names
        const script = scriptOf(name);
        const [recipe, placing] = partsOf(script);
        const sum = createHash('sha256').update(recipe).digest('hex').slice(0, 8);

        // Then - the folder ends by that sum, and every script places it the same way
        expect(rootOf(script)).toEndWith(`-${sum}`);
        expect(placing).toBe(partsOf(scriptOf('job-node'))[1]);
        expect(readFileSync(join(plugins, `${name}.yaml`), 'utf8')).toContain(
            `installed-if: { path: ~/.local/share/${rootOf(script)}/.whole }`,
        );
    });

    test.each(installers)('%s installs once and keeps what a person added', (name, commands) => {
        // Given - a first run, then a file a person adds to the folder
        const at = guest();
        const script = scriptOf(name);
        const root = rootOf(script);
        expect(at.run(script)).toBe(0);
        const asked = at.downloads();
        const extra = join(at.share, root, 'mine.txt');
        writeFileSync(extra, 'mine');

        // When - it runs again as it is, and once its commands are gone
        const again = at.run(script);
        for (const command of commands) {
            rmSync(join(at.bin, command));
        }
        const relinked = at.run(script);

        // Then - the complete tools were flushed once, the commands are back and the file stays
        expect([again, relinked, at.downloads()]).toStrictEqual([0, 0, asked]);
        expect(readFileSync(join(at.home, 'flushed'), 'utf8')).toBe('-f .\n');
        expect(leads(at, commands)).toStrictEqual(installed(root, commands));
        expect(readFileSync(extra, 'utf8')).toBe('mine');
    });

    test.each(cuts)(
        '%s recovers from a cut before every fourth command starting at %i',
        (name, first, commands) => {
            // Given - an interruption at each position in this series up to the end of the script
            const script = scriptOf(name);
            const root = rootOf(script);
            const wrong: string[] = [];
            const one = guest();
            let at = first;
            for (; at < 400; at += starts.length) {
                const cutAt = one.stopped(script, at) !== 0;
                const retried = one.run(script);
                const left = readdirSync(one.share).filter((entry) => entry !== root);
                if (
                    retried !== 0 ||
                    left.length > 0 ||
                    leads(one, commands).join(',') !== installed(root, commands).join(',')
                ) {
                    wrong.push(`${String(at)}: ${String(retried)} ${left.join(',')}`);
                }
                one.reset();
                if (!cutAt) {
                    break;
                }
            }

            // Then - one retry always finishes, and leaves nothing of the try that was cut
            expect(wrong).toStrictEqual([]);
            expect(at).toBeGreaterThan(20);
            expect(at).toBeLessThan(400);
        },
        120_000,
    );

    test.each(installers)('%s moves to a new pin beside the old folder', (name, commands) => {
        // Given - the version before, with a file a person added to it
        const at = guest();
        const script = scriptOf(name);
        const root = rootOf(script);
        const next = `${root.replace(/-[0-9a-f]{8}$/u, '')}-00000000`;
        const before = at.run(script);
        const extra = join(at.share, root, 'mine.txt');
        writeFileSync(extra, 'mine');

        // When - the next version is cut, then runs
        const newer = script.replace(root, next);
        const cutShort = at.stopped(newer, 30) !== 0;

        // Then - the commands lead to the new folder and the old one is as it was
        expect([before, cutShort, at.run(newer)]).toStrictEqual([0, true, 0]);
        expect(leads(at, commands)).toStrictEqual(installed(next, commands));
        expect(readFileSync(extra, 'utf8')).toBe('mine');
        expect(readdirSync(at.share).toSorted()).toStrictEqual([root, next].toSorted());
    });

    test.each(installers)(
        '%s mends a damaged folder and sets the old one aside',
        (name, commands) => {
            // Given - an install whose first command was deleted, with a file a person added
            const at = guest();
            const script = scriptOf(name);
            const root = rootOf(script);
            expect(at.run(script)).toBe(0);
            writeFileSync(join(at.share, root, 'mine.txt'), 'mine');
            rmSync(join(at.share, root, 'bin', commands[0]));

            // Then - the tools are back and the person's file is in the folder set aside
            expect(at.run(script)).toBe(0);
            expect(leads(at, commands)).toStrictEqual(installed(root, commands));
            expect(existsSync(join(at.bin, commands[0]))).toBe(true);
            expect(readFileSync(join(at.share, `${root}.aside-1`, 'mine.txt'), 'utf8')).toBe(
                'mine',
            );
        },
    );

    test.each(installers)('%s leaves what is not its own', (name, commands) => {
        // Given - a person's program, link and folder where the script would write
        const script = scriptOf(name);
        const root = rootOf(script);
        const [command] = commands;
        const program = guest();
        mkdirSync(program.bin, { recursive: true });
        writeFileSync(join(program.bin, command), 'owner');
        const link = guest();
        mkdirSync(link.bin, { recursive: true });
        symlinkSync('/other', join(link.bin, command));
        const folder = guest();
        mkdirSync(join(folder.share, root), { recursive: true });
        writeFileSync(join(folder.share, root, 'mine.txt'), 'mine');
        const elsewhere = guest();
        mkdirSync(elsewhere.share, { recursive: true });
        symlinkSync('/other', join(elsewhere.share, root));

        // Then - it refuses before any download and each is as it was
        const each = [program, link, folder, elsewhere];
        expect(each.map((one) => [one.run(script) !== 0, one.downloads()])).toStrictEqual(
            each.map(() => [true, 0]),
        );
        expect(each.map((one) => one.lastWord(script).replace(/^\S+ /u, ''))).toStrictEqual([
            'is not from this job. Move it, then apply the job again.',
            'leads somewhere else. Move it, then apply the job again.',
            'is not from this job. Move it, then apply the job again.',
            'is not from this job. Move it, then apply the job again.',
        ]);
        expect([
            readFileSync(join(program.bin, command), 'utf8'),
            readlinkSync(join(link.bin, command)),
            readdirSync(join(folder.share, root)).join(','),
            readlinkSync(join(elsewhere.share, root)),
        ]).toStrictEqual(['owner', '/other', 'mine.txt', '/other']);
    });

    test.each(installers)('%s fetches and builds away from the settings of the person', (name) => {
        // Given - a home whose settings and variables would reach the package managers
        const at = guest();
        expect(at.run(scriptOf(name))).toBe(0);
        const notes = readFileSync(join(at.home, 'doubles/notes'), 'utf8')
            .split('\n')
            .filter((line) => line !== '' && !line.startsWith('uname '));

        // Then - every program but the first question about the system was given the scratch folder as its home
        const family = rootOf(scriptOf(name)).replace(/-\d.*$/u, '');
        const scratch = join(at.share, `.${family}.part/home`);
        // value: the browser's script fetches nothing, and starts the browser alone.
        expect(notes.length).toBeGreaterThan(name === 'browser-shell' ? 0 : 1);
        // value: curl looks for its settings in the home of the account too, whatever home it is given.
        expect(scriptOf(name).match(/^ +curl (?!-q )/gmu)).toBeNull();
        expect(notes.filter((line) => !line.endsWith(` ${scratch} `))).toStrictEqual([]);
    });

    // value: the commands a script or a sample could take from the home of a person who has their own.
    const shadows = [
        'cat',
        'dirname',
        'env',
        'ln',
        'mkdir',
        'mktemp',
        'mv',
        'readlink',
        'rm',
        'sync',
        'tar',
    ];

    function shadowed(at: ReturnType<typeof guest>): string {
        const witness = join(at.home, 'witness');
        mkdirSync(at.bin, { recursive: true });
        for (const name of shadows) {
            writeFileSync(join(at.bin, name), `#!/bin/sh\necho ${name} >> ${witness}\nexit 1\n`, {
                mode: 0o755,
            });
        }
        return witness;
    }

    test.each(installers)('%s takes a command of the system before one of the person', (name) => {
        // Given - a person whose own commands come first on their PATH
        const at = guest();
        const witness = shadowed(at);

        // Then - the script installs and none of theirs ran
        expect(scriptOf(name)).toContain(system);
        expect(at.run(scriptOf(name))).toBe(0);
        expect(existsSync(witness)).toBe(false);
    });

    test.each(installers)('%s lays commands that start by none of the person', (name, commands) => {
        // Given - the commands installed, then a person whose own come first on their PATH, and a room as a check gives
        const at = guest();
        // value: the script whose launchers stop where they hand over to a program of this computer.
        const script = scriptOf(name).replaceAll(/^exec (?=\/usr\/bin\/(?:docker|gh) )/gmu, ': ');
        expect(at.run(script)).toBe(0);
        const witness = shadowed(at);
        const room = join(at.home, 'room');
        mkdirSync(room);

        // Then - each is started, and none of theirs ran
        for (const command of commands) {
            Bun.spawnSync([join(at.bin, command)], { env: { ...at.env, JOB_ROOM: room } });
        }
        expect(existsSync(witness)).toBe(false);
    });

    test('the sample starts with no command of the person', () => {
        // Given - the command the job installs, in front of a sample that says it ran
        const at = guest();
        expect(at.run(scriptOf('job-workspace'))).toBe(0);
        const witness = shadowed(at);
        mkdirSync(join(at.share, 'job-sample'));
        writeFileSync(join(at.share, 'job-sample/run.sh'), 'echo made\n');

        // Then - it runs, and none of theirs did
        const ran = Bun.spawnSync([join(at.bin, 'job-sample')], { env: at.env });
        expect(ran.stdout.toString()).toBe('made\n');
        expect(existsSync(witness)).toBe(false);
    });

    // value: the installers that fetch: the browser is laid by the administrator.
    const fetching = installers.filter(([name]) => scriptOf(name).includes('\nfetch() {'));

    test.each(fetching)('%s stops at a download that does not match its sum', (name) => {
        // Given - every sum refused
        const at = guest();
        for (const sum of ['sha256sum', 'sha512sum']) {
            writeFileSync(join(at.home, 'doubles', sum), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
        }

        // Then - nothing is installed and the last line says why
        expect(at.run(scriptOf(name))).not.toBe(0);
        expect(at.lastWord(scriptOf(name))).toEndWith(
            'Nothing was installed. Apply the job again later.',
        );
        expect(existsSync(at.share) ? readdirSync(at.share) : []).toStrictEqual([]);
    });
});
