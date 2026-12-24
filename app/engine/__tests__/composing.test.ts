import { createSystem, realKernel } from '@spwn/core/engine/system';
import { background } from '@spwn/core/kernel/confirmation/context';
import { FailureError } from '@spwn/core/kernel/failure/failure';
import { guardAt } from '@spwn/test/guard';
import { heldFolder } from '@spwn/test/run';
import { chmodSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { settingsOf } from '../composing.ts';
import { anew, composing } from '../shipped.ts';
import { endedWithin, entry, startedIn, stateOf } from './__setup__/entry.ts';

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});

// value: the message of what the work threw, or `none` when it threw nothing.
function settledSync(work: () => unknown): string {
    try {
        work();
        return 'none';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// invariant: a home of the proof's own under the short folder of the run, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = heldFolder('c');
    homes.push(home);
    return home;
}

// value: what the entry said and how it ended, run from a folder of a home with stdin closed.
function ranFrom(
    home: string,
    args: readonly string[] = [],
    under: readonly string[] = [],
): { code: number; err: string; out: string } {
    const run = Bun.spawnSync([...under, process.execPath, entry, ...args], {
        cwd: home,
        env: { HOME: home },
        stdin: new Uint8Array(),
        timeout: 10_000,
    });
    return { code: run.exitCode, err: run.stderr.toString(), out: run.stdout.toString() };
}

// value: what a program is started under so it cannot start the sudo of the computer that runs the proof.
function withoutSudo(home: string): readonly string[] {
    const guard = guardAt(join(home, 'guard'));
    return guard === undefined
        ? [
              '/usr/bin/sandbox-exec',
              '-p',
              '(version 1)(allow default)(deny process-exec (literal "/usr/bin/sudo"))',
          ]
        : [guard, '--alone'];
}

// value: whether a socket at that path takes a connection within ten seconds, asked again every 50 milliseconds.
async function answering(path: string): Promise<boolean> {
    for (let tries = 0; tries < 200; tries += 1) {
        if (await taken(path)) {
            return true;
        }
        await Bun.sleep(50);
    }
    return false;
}

// value: the first bytes an ssh agent at that path answers to a request of its identities, none once it closed or
// five seconds passed.
async function identities(path: string): Promise<Uint8Array> {
    const reply = Promise.withResolvers<Uint8Array>();
    const asking = await Bun.connect({
        socket: {
            close: () => {
                reply.resolve(new Uint8Array());
            },
            data: (_socket, bytes) => {
                reply.resolve(new Uint8Array(bytes));
            },
        },
        unix: path,
    });
    asking.write(new Uint8Array([0, 0, 0, 1, 11]));
    const said = await Promise.race([reply.promise, late()]);
    asking.end();
    return said;
}

// value: no bytes, five seconds later.
async function late(): Promise<Uint8Array> {
    await Bun.sleep(5000);
    return new Uint8Array();
}

// value: whether a socket at that path takes a connection now, which is closed at once.
async function taken(path: string): Promise<boolean> {
    try {
        const connected = await Bun.connect({ socket: { data: () => undefined }, unix: path });
        connected.end();
        return true;
    } catch {
        return false;
    }
}

// invariant: the engine as engine.bin.ts composes it: the child of one plan when started as one, the configuration
// file of the folder it starts in read, and its link joined, so its ssh agent answers.
describe('composing', () => {
    // invariant: an engine with no project keeps the values of the settings in its data folder alone: a data folder its
    // door cannot open refuses the start, naming the folder, and never falls back to `/` (plan amendment 202).
    test('an engine with no project whose data folder its door cannot open refuses its start, naming the folder', async () => {
        // Given - a door that opens no folder, and an engine started in `/` and in a project
        const shut = {
            files: async (folder: string) =>
                await Promise.reject(new Error(`${folder}: permission denied`)),
        };

        // When - the folder of the values of the settings is asked of each
        const alone = await settingsOf(shut, {
            data: '/home/owner/.local/share/spwn-next',
            home: '/home/owner',
            project: '/',
        });
        const project = await settingsOf(shut, {
            data: '/home/owner/.local/share/spwn-next',
            home: '/home/owner',
            project: '/srv/work',
        });

        // Then - the engine with no project is refused, naming its data folder; the one in a project keeps the project's
        expect([
            alone instanceof FailureError ? alone.mode.code : 'opened',
            alone instanceof FailureError &&
                alone.message.includes('/home/owner/.local/share/spwn-next'),
            project,
        ]).toStrictEqual(['engine.foreign', true, undefined]);
    });

    // invariant: the data folder of a fresh home is not made before a value is kept in it: the engine starts all the
    // same, reads no value, and makes the folder, closed to others, when a value is first written (plan amendment 202).
    test('an engine with no project whose data folder is not made yet starts, and makes it closed to others when a value is first written', async () => {
        // Given - a fresh home, its door opened as the engine opens it, and no data folder in it
        const home = homed();
        const told = await createSystem(kernel).opened(join(home, 'state'), home);
        const data = join(home, '.local', 'share', 'spwn-next');
        const kept =
            'refused' in told
                ? told.refused
                : await settingsOf(told.local, { data, home, project: '/' });

        // When - the folder is read before any value, then made as a value is written
        const usable =
            typeof kept === 'object' && !(kept instanceof FailureError) ? kept : undefined;
        const before = await usable?.open(background());
        const unmade = existsSync(data);
        await usable?.made(background());

        // Then - nothing was read nor made before, and the folder stands after, closed to others
        expect([
            usable === undefined ? 'refused' : 'kept',
            before,
            unmade,
            existsSync(data) ? statSync(data).mode % 0o1000 : 0,
        ]).toStrictEqual(['kept', undefined, false, 0o700]);
    });

    test('internal root-plan is the child of one plan: it reads the engine on its input, ends with it, and opens no engine', () => {
        // Given - the entry run as `internal root-plan` in a home, its input ended at once
        const home = homed();
        const run = ranFrom(home, ['internal', 'root-plan'], withoutSudo(home));

        // Then - it read no request, asked sudo to forget its ticket and said it could not, and made no folder of an engine's state
        expect([
            run.code,
            run.out,
            run.err,
            existsSync(join(home, '.local', 'state')),
        ]).toStrictEqual([1, '', 'error: system.root-kept: /usr/bin/sudo: EOF\n', false]);
    });

    test('internal engine is the engine the app starts: it opens its folder of state, and ends with its input', () => {
        // Given - the entry run as `internal engine`, as the desktop's process starts it, its input ended at once
        const home = homed();
        const run = ranFrom(home, ['internal', 'engine']);

        // Then - an engine opened its folder of state, and ended well with its stream
        expect([run.code, run.err, existsSync(stateOf(home))]).toStrictEqual([0, '', true]);
    });

    test.each([
        [['internal', 'root-plan', 'more']],
        [['internal', 'engine', 'more']],
        [['serve']],
        [['internal']],
        [['internal', 'pipe']],
        [['internal', 'pipe', 'dev', 'more']],
        [['devices']],
        [['devices', 'key', 'more']],
        [['devices', 'list']],
    ])(
        'the entry run as %j is refused, said on its stream of errors, and opens no engine',
        (args) => {
            // Given - the entry run with words it does not name, in a home, its input ended at once
            const home = homed();
            const run = ranFrom(home, args);

            // Then - a usage refusal naming the words it runs by, nothing on its output, and no folder of state made
            expect([
                run.code,
                run.out,
                run.err,
                existsSync(join(home, '.local', 'state')),
            ]).toStrictEqual([
                2,
                '',
                `error: ${args.join(' ')} is no way this engine runs: it runs as internal engine, internal root-plan, internal pipe <machine>, or devices key\n`,
                false,
            ]);
        },
    );

    test("the engine's ssh agent answers when the folder it starts in cannot be read: its link is joined with no project", async () => {
        // Given - the engine started from a folder its user may enter but not list, so no configuration is read there
        const home = homed();
        const blind = join(home, 'blind');
        mkdirSync(blind, { mode: 0o300 });
        const opened = startedIn(home, blind);
        const agent = join(stateOf(home), 'agent.sock');
        const ready = await answering(agent);

        // When - the agent is asked its identities
        const said = await identities(agent);
        await opened.stdin.end();
        const ended = await endedWithin(opened);
        chmodSync(blind, 0o700);

        // Then - an answer of the ssh agent's own protocol, and an engine ended well
        expect([ready, said.length >= 5, ended]).toStrictEqual([true, true, 0]);
    }, 20_000);

    test('the engine composed for a home whose system refuses to open has its link joined all the same, and only once', async () => {
        // Given - a home whose folder of machines is open to others, so its system is refused as the composition opens it
        const home = homed();
        const machines = join(home, '.local', 'share', 'spwn-next', 'vms');
        mkdirSync(machines, { mode: 0o700, recursive: true });
        chmodSync(machines, 0o755);
        const shipping = { cwd: home, executable: entry, home, kernel, mac: false };
        const made = anew(shipping);

        // When - the shipped composition composes it, and its link is asked to join again
        const core = await composing(shipping, made, made.world, Promise.resolve([]));
        const again =
            core instanceof FailureError
                ? core.message
                : settledSync(() => core.link({ commit: '', version: '' }, [], core.calls));

        // Then - composed, and its link refuses a second join: the composition had joined it
        expect(again).toBe('the link of this Mac is joined once');
    });

    test('a configuration file of the folder the engine starts in that holds no sections refuses the start, and binds nothing', () => {
        // Given - a folder whose configuration.yaml is a list, the engine started from it
        const home = homed();
        writeFileSync(join(home, 'configuration.yaml'), '- one\n- two\n', { mode: 0o600 });
        const run = ranFrom(home);
        const [first] = run.err.split('\n');
        const socket = join(stateOf(home), 'engine.sock');

        // Then - it is refused as a configuration the engine cannot read, the file named, and no socket is left
        expect([run.code, first, existsSync(socket)]).toStrictEqual([
            2,
            'the configuration contains an unknown key or an invalid value: the file: configuration.yaml is not sections of keys: it is not a map of sections',
            false,
        ]);
    });

    test('the configuration file of the folder the engine starts in is read: a section no part declares refuses the start', () => {
        // Given - a folder whose configuration.yaml names a section of keys nothing declares
        const home = homed();
        writeFileSync(join(home, 'configuration.yaml'), 'nobody:\n  word: yes\n', { mode: 0o600 });
        const run = ranFrom(home);

        // Then - it is refused by the configuration, naming what it read
        expect([run.code, run.err.includes('nobody')]).toStrictEqual([2, true]);
    });

    test('a folder whose configuration still names the programs v0.1.0 read there starts the engine, and is told', async () => {
        // Given - a configuration.yaml that names an editor and a program to open Spwn with
        const home = homed();
        const programs = 'cli:\n  desktop: /bin/ls\n  editor: /bin/ls\n';
        writeFileSync(join(home, 'configuration.yaml'), programs, { mode: 0o600 });

        // When - the engine is started from it until it answers, then ended
        const opened = startedIn(home, home);
        const ready = await answering(join(stateOf(home), 'engine.sock'));
        await opened.stdin.end();
        const ended = await endedWithin(opened);
        const said = await new Response(opened.stderr).text();

        // Then - it started, and one line says of each that it is read there no more
        const place = '~/.config/spwn-next/preferences.yaml';
        expect([ready, ended]).toStrictEqual([true, 0]);
        expect(said).toBe(
            `\`cli.desktop\` in the configuration.yaml of this folder names a program to open Spwn with: Spwn no longer reads it there; put it in ${place} as \`desktop\`\n\`cli.editor\` in the configuration.yaml of this folder names an editor: Spwn no longer reads it there; put it in ${place} as \`editor\`\n`,
        );
    }, 20_000);

    test('a key v0.1.0 did not read under its programs refuses the start as before', () => {
        // Given - a configuration.yaml whose section of programs holds another key
        const home = homed();
        const programs = 'cli:\n  desktop: /bin/ls\n  shell: /bin/sh\n';
        writeFileSync(join(home, 'configuration.yaml'), programs, { mode: 0o600 });
        const run = ranFrom(home);

        // Then - it is refused, naming the section
        expect([run.code, run.err.includes('a section `cli`')]).toStrictEqual([2, true]);
    });

    test("the engine's ssh agent answers once its link is joined: a request of the identities is answered", async () => {
        // Given - the engine started in a home until its agent answers
        const home = homed();
        const opened = startedIn(home, home);
        const agent = join(stateOf(home), 'agent.sock');
        const ready = await answering(agent);

        // When - the agent is asked its identities, as ssh asks them
        const said = await identities(agent);
        await opened.stdin.end();
        const ended = await endedWithin(opened);

        // Then - an answer of the ssh agent's own protocol, a length then its kind, and an engine ended well
        expect([ready, said.length >= 5, ended]).toStrictEqual([true, true, 0]);
    }, 20_000);
});
