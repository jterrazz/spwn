import { realKernel } from '@spwn/core/engine/system';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    realpathSync,
    renameSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { createConnection } from 'node:net';
import { dirname, join } from 'node:path';

import { Life } from '../life.ts';
import { anew, composing, inside, installedAt } from '../shipped.ts';
import {
    endedWithin,
    startedIn,
    stateOf,
    answered as statusAnswered,
    told as toldIn,
} from './__setup__/entry.ts';
import { asked } from './__setup__/ground.ts';

const folders: string[] = [];

afterEach(() => {
    for (const folder of folders.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

const app = 'Spwn Next.app';

// value: how many names the preferences file of the drain's proof holds: enough that the answer naming each one passes
// what the system holds for a reader that does not read, on Linux and on macOS alike.
const names = 20_000;

// value: the pid and the moment of opening of the status the engine answered, in the data the command line prints
// under `--json`.
function opening(line: string): readonly unknown[] {
    const read: unknown = JSON.parse(line);
    const data: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'data') : undefined;
    return ['pid', 'since'].map((name): unknown =>
        typeof data === 'object' && data !== null ? Reflect.get(data, name) : undefined,
    );
}

// value: a Mac of the proof's own under `/tmp` resolved: a folder of the apps holding the app with the program inside
// it, and a home where the installer linked the command to that program.
function installed(): { readonly apps: string; readonly home: string; readonly program: string } {
    const root = realpathSync(mkdtempSync('/tmp/u'));
    folders.push(root);
    const apps = join(root, 'Applications');
    const home = join(root, 'home');
    const program = join(apps, app, inside);
    mkdirSync(dirname(program), { mode: 0o700, recursive: true });
    writeFileSync(program, '#!/bin/sh\n', { mode: 0o755 });
    mkdirSync(join(home, '.local', 'bin'), { mode: 0o700, recursive: true });
    symlinkSync(program, join(home, '.local', 'bin', 'spwn-next'));
    return { apps, home, program };
}

// value: the command line of the engine as it ships, composed for a home with no engine open, the program run from
// the file `executable`: what it answers an uninstall confirmed.
async function uninstalled(
    home: string,
    executable: string,
): Promise<readonly [number, string, string]> {
    const shipping = { cwd: home, executable, home, kernel, mac: false };
    const made = anew(shipping);
    const life = new Life({
        foreign: async () => await Promise.resolve(''),
        senses: {
            dial: kernel.dial,
            executable,
            lstat: kernel.boot.lstat,
            stat: kernel.boot.stat,
        },
        state: join(home, '.local', 'state', 'spwn-next'),
    });
    const core = await composing(
        shipping,
        made,
        { ...made.world, process: life },
        Promise.resolve([]),
    );
    if (core instanceof FailureError) {
        throw core;
    }
    const told = new Program({ calls: core.calls, name: 'spwn' });
    const [exit, answered, refused] = await told.told(background(), [
        'engine',
        'uninstall',
        '--confirm',
        'uninstall',
    ]);
    return [exit, answered.trim(), refused.trim()];
}

// value: the command line of the engine as it ships, composed in the folder `cwd` for the home `home`, the program run
// from no app: what it answers the words handed.
async function answeredIn(
    cwd: string,
    home: string,
    words: readonly string[],
): Promise<readonly [number, string, string]> {
    const executable = join(home, 'spwn-next');
    const shipping = { cwd, executable, home, kernel, mac: false };
    const made = anew(shipping);
    const life = new Life({
        foreign: async () => await Promise.resolve(''),
        senses: { dial: kernel.dial, executable, lstat: kernel.boot.lstat, stat: kernel.boot.stat },
        state: join(home, '.local', 'state', 'spwn-next'),
    });
    const core = await composing(
        shipping,
        made,
        { ...made.world, process: life },
        Promise.resolve([]),
    );
    if (core instanceof FailureError) {
        throw core;
    }
    const [exit, answered, refused] = await new Program({ calls: core.calls, name: 'spwn' }).told(
        background(),
        words,
    );
    return [exit, answered.trim(), refused.trim()];
}

describe('shipped', () => {
    test('an engine started in the root of the computer keeps the owner\'s own Library in its data folder, made when a file of his is first made there', async () => {
        // Given - a fresh home, and the engine started in `/`, as the app starts it
        const home = realpathSync(mkdtempSync('/tmp/y'));
        folders.push(home);
        const library = join(home, '.local', 'share', 'spwn-next', 'library');

        // When - his Library is listed, then a plugin of his made, then listed again
        const [listed] = await answeredIn('/', home, ['library', 'list']);
        const before = existsSync(library);
        const [made, answered, refused] = await answeredIn('/', home, [
            'library',
            'new',
            'plugin',
            'tools',
        ]);
        const [again, after] = await answeredIn('/', home, ['library', 'list', '--json']);

        // Then - the list reads nothing and makes nothing; the plugin lands in the data folder's Library, never in `/`,
        // and the next list holds it
        expect([
            listed,
            before,
            made,
            refused,
            answered.includes(join(library, 'plugins', 'tools.yaml')),
            existsSync(join(library, 'plugins', 'tools.yaml')),
            existsSync('/plugins/tools.yaml'),
            again,
            after.includes('"tools"'),
        ]).toStrictEqual([0, false, 0, '', true, true, false, 0, true]);
    });

    test('an engine started inside a project keeps the owner\'s own Library in the project, as the oracle does', async () => {
        // Given - a fresh home and a project folder of his, the engine started in the project
        const home = realpathSync(mkdtempSync('/tmp/y'));
        folders.push(home);
        const project = join(home, 'project');
        mkdirSync(project, { mode: 0o700 });

        // When - a plugin of his is made
        const [made, answered] = await answeredIn(project, home, [
            'library',
            'new',
            'plugin',
            'tools',
        ]);

        // Then - it lands in the project, and the data folder holds no Library
        expect([
            made,
            answered.includes(join(project, 'plugins', 'tools.yaml')),
            existsSync(join(project, 'plugins', 'tools.yaml')),
            existsSync(join(home, '.local', 'share', 'spwn-next', 'library')),
        ]).toStrictEqual([0, true, true, false]);
    });

    test.each([
        [
            '/Applications/Spwn Next.app/Contents/Resources/bin/spwn-next',
            { app, at: '/Applications' },
        ],
        [
            '/Users/o/Apps/S.app/Contents/Resources/bin/spwn-next',
            { app: 'S.app', at: '/Users/o/Apps' },
        ],
        ['/Applications/Spwn Next/Contents/Resources/bin/spwn-next', undefined],
        ['/Applications/Spwn Next.app/Contents/MacOS/spwn-next', undefined],
        ['/usr/local/bin/spwn-next', undefined],
        ['.app/Contents/Resources/bin/spwn-next', undefined],
    ] as const)('the program run from %s is installed at %o', (resolved, at) => {
        // Given - the path of the program this process runs, every link followed
        const found = installedAt(resolved);

        // Then - an app is found only when the program is the one inside an app
        expect(found).toStrictEqual(at);
    });

    test('an uninstall of the engine as it ships takes away the app the program runs from, and the link of its command', async () => {
        // Given - Spwn installed in a folder of the apps of the proof, run from the program inside its app
        const mac = installed();

        // When - it is uninstalled with no engine open
        const [exit, answered] = await uninstalled(mac.home, mac.program);

        // Then - the app and the link are gone, both said removed
        expect([
            exit,
            answered.includes(`"${mac.apps}/${app}"`),
            existsSync(join(mac.apps, app)),
            existsSync(join(mac.home, '.local', 'bin', 'spwn-next')),
        ]).toStrictEqual([0, true, false, false]);
    });

    test('an uninstall of the engine as it ships reached through a link to its program takes the app the link leads to', async () => {
        // Given - Spwn installed, run through a link to its program elsewhere
        const mac = installed();
        const link = join(dirname(mac.apps), 'run');
        symlinkSync(mac.program, link);

        // When - it is uninstalled
        const [exit] = await uninstalled(mac.home, link);

        // Then - the app the link leads to is gone
        expect([exit, existsSync(join(mac.apps, app))]).toStrictEqual([0, false]);
    });

    test('a folder of the apps swapped for a link once the engine is composed refuses the uninstall by its path, and nothing is taken', async () => {
        // Given - Spwn installed and its engine composed, then its folder of the apps moved and a link left at its name
        const mac = installed();
        const shipping = {
            cwd: mac.home,
            executable: mac.program,
            home: mac.home,
            kernel,
            mac: false,
        };
        const fresh = anew(shipping);
        const life = new Life({
            foreign: async () => await Promise.resolve(''),
            senses: {
                dial: kernel.dial,
                executable: mac.program,
                lstat: kernel.boot.lstat,
                stat: kernel.boot.stat,
            },
            state: join(mac.home, '.local', 'state', 'spwn-next'),
        });
        const core = await composing(
            shipping,
            fresh,
            { ...fresh.world, process: life },
            Promise.resolve([]),
        );
        if (core instanceof FailureError) {
            throw core;
        }
        const moved = `${mac.apps}.moved`;
        renameSync(mac.apps, moved);
        symlinkSync(moved, mac.apps);

        // When - it is uninstalled
        const [exit, , refused] = await new Program({ calls: core.calls, name: 'spwn' }).told(
            background(),
            ['engine', 'uninstall', '--confirm', 'uninstall'],
        );

        // Then - refused by the folder's path, and the app and the link of the command stay
        expect([
            exit,
            refused.includes(mac.apps),
            existsSync(join(moved, app)),
            existsSync(join(mac.home, '.local', 'bin', 'spwn-next')),
        ]).toStrictEqual([1, true, true, true]);
    });

    test('a home that is itself a link refuses the uninstall of the engine as it ships by its path, and nothing is taken', async () => {
        // Given - Spwn installed, and the home handed by a link to it
        const mac = installed();
        const linked = join(dirname(mac.home), 'linked');
        symlinkSync(mac.home, linked);

        // When - it is uninstalled in the home named by the link
        const [exit, , refused] = await uninstalled(linked, mac.program);

        // Then - refused by the home's path, and the app and the link of the command stay
        expect([
            exit,
            refused.includes(linked),
            existsSync(join(mac.apps, app)),
            existsSync(join(mac.home, '.local', 'bin', 'spwn-next')),
        ]).toStrictEqual([1, true, true, true]);
    });

    test('a restart composes the engine anew: the run after it opened at its own moment, in the same process', async () => {
        // Given - the engine's entry started in a home, its status read, then a second later a restart asked
        const home = realpathSync(mkdtempSync('/tmp/c'));
        folders.push(home);
        const opened = startedIn(home, home);
        const first = await statusAnswered(home);
        const before = opening(first.stdout);
        await Bun.sleep(1100);
        const restarted = await asked(
            join(stateOf(home), 'engine.sock'),
            JSON.stringify({ call: 'engine.restart', confirmed: false, input: {} }),
        );

        // When - the status is asked again until the run after the restart answers it
        let after = before;
        for (let tries = 0; tries < 100 && after[1] === before[1]; tries += 1) {
            await Bun.sleep(50);
            const said = toldIn(home, ['status', '--json']);
            after = said.exit === 0 ? opening(said.stdout) : before;
        }
        await opened.stdin.end();
        const ended = await endedWithin(opened);

        // Then - the same pid answered both, the second run at a moment of its own, and the engine ended well
        expect([
            restarted.includes(`"pid":${String(opened.pid)}`),
            before[0],
            after[0],
            after[1] !== before[1],
            ended,
        ]).toStrictEqual([true, opened.pid, opened.pid, true, 0]);
    }, 20_000);

    test('an answer still waiting for a reader that reads nothing as the engine ends is handed whole once it reads', async () => {
        // Given - a home whose preferences file names many keys Spwn does not read, and the engine's entry started in it
        const home = realpathSync(mkdtempSync('/tmp/c'));
        folders.push(home);
        const folder = join(home, '.config', 'spwn-next');
        mkdirSync(folder, { mode: 0o700, recursive: true });
        const lines = Array.from({ length: names }, (_one, at) => `k${String(at)}: 1\n`);
        writeFileSync(join(folder, 'preferences.yaml'), lines.join(''), { mode: 0o600 });
        const opened = startedIn(home, home);
        await statusAnswered(home);

        // When - a client that reads nothing asks the preferences, the engine's stream ends, then the client reads
        const client = createConnection({ path: join(stateOf(home), 'engine.sock') });
        client.pause();
        const chunks: Uint8Array[] = [];
        const closed = Promise.withResolvers<undefined>();
        client.on('data', (chunk: Uint8Array) => {
            chunks.push(chunk);
        });
        client.on('close', () => {
            closed.resolve(undefined);
        });
        client.write('{"call":"preferences.show","input":{}}\n');
        await Bun.sleep(2000);
        await opened.stdin.end();
        await Bun.sleep(500);
        client.resume();
        await closed.promise;
        const ended = await endedWithin(opened);
        const said = Buffer.concat(chunks).toString('utf8');
        const read: unknown = said.endsWith('}\n') ? JSON.parse(said) : undefined;
        const answer: unknown =
            typeof read === 'object' && read !== null ? Reflect.get(read, 'answer') : undefined;
        const unread: unknown =
            typeof answer === 'object' && answer !== null
                ? Reflect.get(answer, 'unread')
                : undefined;

        // Then - the whole answer, every name said, past what the system held, and an engine ended well
        expect([
            said.length > 1_000_000,
            Array.isArray(unread) ? unread.length : said.length,
            ended,
        ]).toStrictEqual([true, names, 0]);
    }, 30_000);

    test('a program run from no app hands the uninstall no app: the folder of the apps is never reached', async () => {
        // Given - Spwn installed, the engine run from a program outside any app
        const mac = installed();
        const loose = join(dirname(mac.apps), 'spwn-next');
        writeFileSync(loose, '#!/bin/sh\n', { mode: 0o755 });

        // When - it is uninstalled
        const [exit, answered] = await uninstalled(mac.home, loose);

        // Then - the app stays and is not named, and the link of the command stays as no app was handed
        expect([
            exit,
            answered.includes(app),
            existsSync(join(mac.apps, app)),
            existsSync(join(mac.home, '.local', 'bin', 'spwn-next')),
        ]).toStrictEqual([0, false, true, true]);
    });
});
