import { guardAt } from '@spwn/test/guard';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
    chmodSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { GUARD } from '../../__setup__/built.js';
import { internalEngine, standIn } from '../../__setup__/stand-in.js';

const made: string[] = [];

function folder(name: string): string {
    const prefix = join(tmpdir(), `stand-in-${name}-`);
    const at = realpathSync(mkdtempSync(prefix));
    made.push(at);
    return at;
}

afterEach(() => {
    for (const at of made.splice(0)) {
        rmSync(at, { force: true, recursive: true });
    }
});

// value: the folders of the system's own programs: one on Linux, where `/bin` is `/usr/bin`, and two on a Mac.
const systemFolders = process.platform === 'linux' ? '/usr/bin' : '/usr/bin:/bin';

// value: a program written as the lines given, run through the stand-in and its guard: how it ended, what it printed,
// and each program refused, with the folder of the run written `$1`, which `$1` names in the lines too.
function ran(lines: string, reach = '') {
    const cwd = folder('cwd');
    symlinkSync('/usr/bin/id', join(cwd, 'linked'));
    writeFileSync(join(cwd, 'own-reach'), reach);
    const own = join(cwd, 'own');
    writeFileSync(own, '#!/bin/sh\necho the ground answers\n');
    chmodSync(own, 0o755);
    writeFileSync(join(cwd, 'led'), '#! /usr/bin/id -u\n', { mode: 0o755 });
    const program = join(folder('program'), 'spwn');
    writeFileSync(program, `#!/bin/sh\n${lines}\n`, { mode: 0o755 });
    const script = join(folder('script'), 'spwn-opened');
    const given = { engine: '/nonexistent', node: process.execPath, opening: internalEngine };
    writeFileSync(script, standIn({ ...given, guard: guardAt(GUARD), program }), { mode: 0o755 });
    const { status, stderr, stdout } = spawnSync('/bin/sh', [script, cwd], {
        cwd,
        encoding: 'utf8',
        env: { HOME: folder('home'), PATH: systemFolders },
    });
    const said = stderr.split('\n').map((line) => line.replace(/ asked by .*$/u, ''));
    return { said: said.map((line) => line.replace(cwd, '$1')), status, stdout };
}

// value: how a run ends that reached for the programs given: failed on Linux, whose kernel offers the guard, and as its
// own program ended on a Mac, whose kernel offers none.
function reached(stdout: string, ...programs: readonly string[]) {
    const refused = ['the story reached for a program of this computer:', ...programs, ''];
    return process.platform === 'linux'
        ? { said: refused, status: 125, stdout }
        : { said: [''], status: 0, stdout };
}

// value: whether a process still ran when it was asked to end.
function ended(pid: number): boolean {
    try {
        return process.kill(pid, 'SIGKILL');
    } catch {
        return false;
    }
}

const compiler = 'cc';

// value: how a program ended, under the guard that lets it start nothing, that starts `true` by the file it opened.
function startedByFile(): 'no guard' | null | number {
    const guard = guardAt(GUARD);
    if (guard === undefined) {
        return 'no guard';
    }
    const at = folder('alone');
    const source = [
        '#define _GNU_SOURCE',
        '#include <fcntl.h>',
        '#include <unistd.h>',
        'extern char **environ;',
        'int main(void) {',
        '    char *args[] = {"true", 0};',
        '    fexecve(open("/usr/bin/true", O_RDONLY), args, environ);',
        '    return 7;',
        '}',
        '',
    ].join('\n');
    writeFileSync(join(at, 'open.c'), source);
    spawnSync(compiler, [join(at, 'open.c'), '-o', join(at, 'open')], { stdio: 'inherit' });
    return spawnSync(guard, ['--alone', join(at, 'open')]).status;
}

// value: what a program says that asks for the networks of the computer, as it is or under the guard that hides them.
function networks(guard?: string): string {
    const asks =
        "try { require('os').networkInterfaces(); console.log('told') } catch { console.log('not told') }";
    const asked = [process.execPath, '-e', asks];
    const start = guard === undefined ? asked : [guard, '--unmoved', ...asked];
    return spawnSync('/usr/bin/env', start, { encoding: 'utf8' }).stdout;
}

const UNMOVED = resolve(import.meta.dirname, '../../../../../packages/test/run/unmoved.ts');

// value: how a program ends, and what it said, when the starter alone is asked to end once the program is up.
async function askedToEnd(): Promise<{ readonly code: null | number; readonly said: string }> {
    const program =
        "process.on('SIGTERM', () => { console.log('ended'); process.exit(4) }); console.log('up'); setInterval(() => {}, 1000)";
    const starter = spawn(process.execPath, [UNMOVED, process.execPath, '-e', program], {
        stdio: ['ignore', 'pipe', 'inherit'],
    });
    const said: string[] = [];
    starter.stdout.on('data', (part: Buffer) => {
        if (said.length === 0) {
            starter.kill('SIGTERM');
        }
        said.push(part.toString());
    });
    await once(starter, 'close');
    return { code: starter.exitCode, said: said.join('') };
}

describe('bounded', () => {
    test.each([
        ['by its path', '/usr/bin/id', '/usr/bin/id'],
        ['by its name, no fixture standing for it', 'id', '/usr/bin/id'],
        ['through a shell', "sh -c 'exec /usr/bin/id'", '/usr/bin/id'],
        ['from a child of a child', "sh -c 'sh -c id; true'", '/usr/bin/id'],
        ['through a link of the ground', '"$1/linked"', '$1/linked'],
        ['by the first line of a script of the ground', '"$1/led"', '/usr/bin/id'],
        ['once the program ended', "sh -c 'sleep 0.2; id' > /dev/null 2>&1 &", '/usr/bin/id'],
    ])('fails a story that reaches for a program of the computer %s', (_, line, asked) => {
        // Given - a program that asks it, hides the refusal and ends well
        const run = ran(`${line} > /dev/null 2>&1\necho all is well\nexit 0`);

        // Then - the story fails all the same, and says what was asked
        expect(run).toStrictEqual(reached('all is well\n', asked));
    });

    test('lets a story run its ground, the plain tools of a script, and a name that is not there', () => {
        // Given - a program that runs a file of its ground, `cat`, and a program no folder holds
        const run = ran('"$1/own" | cat\nno-such-program 2> /dev/null\nexit 3');

        // Then - the run ends as its program did
        expect(run).toStrictEqual({ said: [''], status: 3, stdout: 'the ground answers\n' });
    });

    test('leaves nothing running that could start a program later', () => {
        // Given - a program that ends well and leaves a child to sleep for a minute
        const pid = join(folder('pid'), 'pid');
        const run = ran(`sleep 60 > /dev/null 2>&1 &\necho $! > ${pid}\nexit 0`);

        // Then - the story passes, and the child is gone with it where a guard stands
        expect(run).toStrictEqual({ said: [''], status: 0, stdout: '' });
        const child = Number(readFileSync(pid, 'utf8'));
        expect(ended(child)).toBe(process.platform !== 'linux');
    });

    test('lets a program that may start nothing start none by its open file either', () => {
        // Given - a program that starts `true` by the file it opened, and answers 7 when it could not
        const status = startedByFile();

        // Then - the start is refused where a guard stands, and the program goes on
        expect(status).toBe(process.platform === 'linux' ? 7 : 'no guard');
    });

    test('tells a program nothing of the networks of the computer where it is asked to', () => {
        // Given - a program that asks for them, as it is and under the guard that hides them
        const guard = guardAt(GUARD);

        // Then - it is told as it is, and refused under the guard; it goes on in both
        expect(networks()).toBe('told\n');
        expect(networks(guard)).toBe(guard === undefined ? 'told\n' : 'not told\n');
    });

    test('asks the program to end when its starter is asked, and ends as it did', async () => {
        // Given - a program that says so and answers 4 when it is asked to end, its starter alone asked
        const run = await askedToEnd();

        // Then - the program was asked, and the starter waited for it
        expect(run).toStrictEqual({ code: 4, said: 'up\nended\n' });
    });

    test('lets a ground start the one program it names, and no other', () => {
        // Given - a ground that names `id`, whose program asks it, then one that asks `uname`
        const named = ran('id > /dev/null && echo asked', '/usr/bin/id\n');
        const other = ran('uname > /dev/null 2>&1; exit 0', '/usr/bin/id\n');

        // Then - the first ends well, the second fails on what it did not name
        expect(named).toStrictEqual({ said: [''], status: 0, stdout: 'asked\n' });
        expect(other).toStrictEqual(reached('', '/usr/bin/uname'));
    });
});
