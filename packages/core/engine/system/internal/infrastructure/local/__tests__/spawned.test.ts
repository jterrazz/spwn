import { mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { constants as system } from 'node:os';
import { join } from 'node:path';

import { realKernel } from '../kernel.ts';
import { kernelDoor } from './__setup__/door.ts';
import { ending } from './__setup__/ending.ts';
import { onGuest, settled } from './__setup__/guest.ts';
import { temporaryFolder } from './__setup__/temporary.ts';

const states: string[] = [];

// value: a program's input opened twice, to read and to write: by its path on a Mac, as `tart` opens a console, and by
// its descriptor elsewhere, where that path would open the file anew.
const twice = process.platform === 'darwin' ? 'exec 4</dev/fd/0 5<>/dev/fd/0' : 'exec 4<&0 5>&0';

async function drained(next: () => Promise<Uint8Array | undefined>): Promise<string> {
    const chunks: Uint8Array[] = [];
    for (let chunk = await next(); chunk !== undefined; chunk = await next()) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}

afterAll(() => {
    for (const state of states) {
        rmSync(state, { force: true, recursive: true });
    }
});

onGuest('spawned', () => {
    afterEach(settled);

    test('every verb added for the system brick answers a promise run at once, and the process stays where it was while they interleave', async () => {
        // Given - the door loaded by the kernel, a folder held with a file in it, and the folder and mask of the process
        const kernel = realKernel(ending);
        const { door, state } = await kernelDoor(kernel, temporaryFolder);
        states.push(state);
        const path = join(state, 'held');
        mkdirSync(path, { mode: 0o700 });
        writeFileSync(join(path, 'file'), 'file');
        const held = await kernel.boot.openFolder(path);
        const fd = 'value' in held ? held.value : -1;
        const file = await door.openat(
            fd,
            'file',
            door.constants.O_RDWR + door.constants.O_NOFOLLOW,
            0,
        );
        const opened = 'value' in file ? file.value : -1;
        process.chdir(state);
        const came = process.cwd();
        const mask = process.umask(0o022);
        process.umask(mask);

        // When - every verb is called at once, a program started in the held folder among them
        const told = [
            kernel.boot.fsync(fd),
            kernel.boot.fchmod(opened, 0o600),
            kernel.boot.read(opened, 2),
            kernel.boot.stat(join(path, 'file')),
            kernel.boot.realpath(join(path, 'file')),
            kernel.boot.openFile(join(path, 'file')),
            kernel.isatty(opened),
            door.getpwuid(),
            kernel.kill(process.pid, 0),
            door.dup(opened),
            door.getpgid(0),
            door.linkat(fd, 'file', 'again'),
            door.symlinkat(fd, 'link', 'file'),
            kernel.spawn({
                args: ['-P'],
                environment: {},
                folder: path,
                program: '/bin/pwd',
                session: true,
                streams: 'piped',
            }),
        ];
        const during = [process.cwd(), process.umask(mask)];

        // Then - each is a promise answering a value, and neither the folder nor the mask moved at any time
        expect(told.every((each) => each instanceof Promise)).toBe(true);
        const answers = await Promise.all(told);
        expect(answers.filter((each) => 'errno' in each)).toStrictEqual([]);
        expect([...during, process.cwd(), process.umask(mask)]).toStrictEqual([
            came,
            mask,
            came,
            mask,
        ]);
        expect(readdirSync(path).toSorted()).toStrictEqual(['again', 'file', 'link']);
        await kernel.boot.close(opened);
        await kernel.boot.close(fd);
    });

    test('the account is the one the system lists for this user, whatever HOME, USER and LOGNAME say', () => {
        // Given - the account a shell with no environment lists, and a program started with HOME, USER, LOGNAME lying
        const listed = Bun.spawnSync(
            ['/bin/sh', '-c', 'name=$(/usr/bin/id -un); eval "echo $name ~$name"'],
            { env: {} },
        );
        const [name, home] = listed.stdout.toString().trim().split(' ');
        const asked = Bun.spawnSync(
            [process.execPath, join(import.meta.dir, '__fixtures__', 'account.ts')],
            { env: { HOME: '/nowhere', LOGNAME: 'evil', USER: 'evil' } },
        );

        // Then - it answers the system's name and home, and never what the environment says
        expect([asked.exitCode, asked.stdout.toString()]).toStrictEqual([
            0,
            JSON.stringify({ value: { home, name } }),
        ]);
    });

    test('the program is the one running', () => {
        // Given - the real kernel
        const kernel = realKernel(ending);

        // Then - the program it runs from is this process's own
        expect(kernel.self.executable).toBe(process.execPath);
    });

    test('a program is handed no variable of this process, only the environment it is given', async () => {
        // Given - a program that prints its environment, handed one variable, while this process has a PATH
        const kernel = realKernel(ending);
        const started = await kernel.spawn({
            args: [],
            environment: { A: '1' },
            program: '/usr/bin/env',
            session: false,
            streams: 'piped',
        });
        const child = 'value' in started ? started.value : undefined;
        await child?.end();
        const printed = child === undefined ? '' : await drained(child.output);

        // Then - it holds the one variable, and nothing of this process's own
        expect([printed, await child?.exited]).toStrictEqual(['A=1\n', { code: 0 }]);
    });

    test('a program handed a file to write on is never given back what it wrote there, and the file keeps it', async () => {
        // Given - an empty file, and a program that opens its input twice, writes on one and reads the other
        const kernel = realKernel(ending);
        const state = temporaryFolder('onto');
        states.push(state);
        const console = join(state, 'console');
        writeFileSync(console, '', { mode: 0o600 });
        const started = await kernel.spawn({
            args: ['-c', `${twice}; echo login: >&5; read back <&4; echo "back=$back"`],
            environment: {},
            onto: console,
            program: '/bin/sh',
            session: true,
            streams: 'piped',
        });
        const child = 'value' in started ? started.value : undefined;
        const printed = child === undefined ? '' : await drained(child.output);

        // Then - it read nothing back, and the file holds its words
        expect([printed, await child?.exited, readFileSync(console, 'utf8')]).toStrictEqual([
            'back=\n',
            { code: 0 },
            'login:\n',
        ]);
    });

    test('a file to write on that is a link or is not there starts nothing', async () => {
        // Given - a link to a file, and a name with nothing at it
        const kernel = realKernel(ending);
        const state = temporaryFolder('onto');
        states.push(state);
        writeFileSync(join(state, 'file'), 'kept', { mode: 0o600 });
        symlinkSync(join(state, 'file'), join(state, 'link'));

        // When - a program that would write is started on each
        const told = await Promise.all(
            ['link', 'absent'].map(
                async (name) =>
                    await kernel.spawn({
                        args: ['-c', 'echo written >&0'],
                        environment: {},
                        onto: join(state, name),
                        program: '/bin/sh',
                        session: true,
                        streams: 'piped',
                    }),
            ),
        );

        // Then - each is refused by the system, and the file the link leads to is as it was
        expect([told, readFileSync(join(state, 'file'), 'utf8')]).toStrictEqual([
            [{ errno: system.errno.ELOOP }, { errno: system.errno.ENOENT }],
            'kept',
        ]);
    });

    test('an environment with an empty name or a name holding "=" is refused, and nothing is started', async () => {
        // Given - two environments the system could not hand as they are written
        const kernel = realKernel(ending);
        const told = await Promise.all(
            [{ '': 'x' }, { 'A=B': 'x' }].map(
                async (environment) =>
                    await kernel.spawn({
                        args: ['-c', 'exit 0'],
                        environment,
                        program: '/bin/sh',
                        session: false,
                        streams: 'piped',
                    }),
            ),
        );

        // Then - each is refused as an argument the system refuses
        expect(told).toStrictEqual([
            { errno: system.errno.EINVAL },
            { errno: system.errno.EINVAL },
        ]);
    });

    test('a signal is sent to one process or one group, named by a whole number, never to every one', async () => {
        // Given - this group, every process, the first one signalled, a fraction, no number, and a number as text
        const kernel = realKernel(ending);
        const text: unknown = await Reflect.apply(kernel.kill, undefined, [String(process.pid), 0]);
        const told = await Promise.all([
            kernel.kill(0, 0),
            kernel.kill(-1, 0),
            kernel.kill(1, 'SIGTERM'),
            kernel.kill(2.5, 0),
            kernel.kill(Number.NaN, 0),
        ]);

        // Then - each is refused before the system is asked
        expect([...told, text]).toStrictEqual(
            Array.from({ length: 6 }, () => ({ errno: system.errno.EINVAL })),
        );
    });

    test('the first process of the system is asked whether it is there, and the system answers', async () => {
        // Given - the first process asked with no signal, as a session's liveness asks it
        const kernel = realKernel(ending);
        const told = await kernel.kill(1, 0);

        // Then - the system answers it, never the kernel's refusal of an argument
        expect(told).not.toStrictEqual({ errno: system.errno.EINVAL });
    });

    test('a program at the terminal of this process shares its streams, and its exit is the answer', async () => {
        // Given - a program started on this process's own streams, outside a session of its own
        const kernel = realKernel(ending);
        const started = await kernel.spawn({
            args: ['-c', 'exit 4'],
            environment: {},
            program: '/bin/sh',
            session: false,
            streams: 'attended',
        });
        const child = 'value' in started ? started.value : undefined;
        const exit = await child?.exited;
        const output = await child?.output();

        // Then - it exits with 4, and has no stream of its own to read
        expect([exit, output, child === undefined]).toStrictEqual([{ code: 4 }, undefined, false]);
    });
});
