import { renames as renamesFile, unkept } from '@spwn/core/engine/engine/contract/use';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit as exitOf } from '@spwn/core/kernel/failure/failure';
import { from } from '@spwn/core/kernel/failure/mode';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { closed } from '../../../application/gateway/engine.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import { gone, named } from '../../../infrastructure/outbound/terminal/session.ts';
import type { Sessions } from '../../../infrastructure/outbound/terminal/session.ts';
import { pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { Folder } from '../../../infrastructure/outbound/uses/uses.ts';
import { choosing } from '../__setup__/choosing.ts';
import { cleared, folder, opened, permissions, walked } from '../__setup__/files.ts';
import { echo, refusing } from '../__setup__/run.ts';

type Session = { readonly device: bigint; readonly id: number };

// value: two starts of one computer, as the system says each, and what the name of a terminal holds of the first.
const firstStart = '0f1e2d3c4b5a69788796a5b4c3d2e1f0';
const secondStart = 'f0e1d2c3b4a5968778695a4b3c2d1e0f';
const started = 'b0f1e2d3c4b5a6978';

// value: the sessions of a computer whose terminals the proof opens and closes: the one the command line runs in, none
// outside a terminal, and the ones still running.
function sessionsOf(
    here: Session | undefined,
    running: ReadonlySet<number>,
    booted = firstStart,
): Sessions {
    return {
        alive: async (id) => await Promise.resolve(running.has(id)),
        booted: async () => await Promise.resolve(booted),
        here: async () =>
            await Promise.resolve(here === undefined ? undefined : { ...here, booted }),
        numbers: async () => await Promise.resolve(here),
    };
}

function stateIn(home: string): string {
    return join(home, '.local', 'state', 'spwn-next');
}

// value: the folder of choices of a home, its state where the engine keeps it unless another is given, its files
// through the real door, and a terminal judged gone by the sessions handed, if any.
function folderOf(home: string, sessions?: Sessions, state = stateIn(home)): Folder {
    return new Folder({
        ...(sessions === undefined ? {} : { gone: gone(sessions) }),
        home,
        open: opened,
        state,
    });
}

// value: an engine that keeps what it is asked, then answers as the one it wraps.
function asking(engine: Engine, asked: string[][]): Engine {
    return {
        ask: async (context, words, each) => {
            asked.push([...words]);
            await engine.ask(context, words, each);
        },
    };
}

// value: what `use --json` answers for a terminal, as the oracle writes it.
function said(terminal: string, machine: string, before: string, since: string): string {
    return `{"data":{"terminal":"${terminal}","machine":"${machine}","before":"${before}","since":"${since}"},"citation":null,"machine":null}`;
}

// value: the code of the refusal an answer carries, or the answer itself when it is none.
function codeOf(out: string): string {
    const answered: unknown = JSON.parse(out);
    const error: unknown =
        typeof answered === 'object' && answered !== null
            ? Reflect.get(answered, 'error')
            : undefined;
    const code: unknown =
        typeof error === 'object' && error !== null ? Reflect.get(error, 'code') : undefined;
    return typeof code === 'string' ? code : out;
}

afterEach(cleared);

describe('choices', () => {
    // invariant: two terminals are two names, and each keeps its own machine; a subshell of the first, in its session
    // and on its terminal, is the first; a command that runs in no terminal has no `use`, runs on This Mac, says so
    // only when asked, and is refused a machine, never told to set a variable.
    test('testEachTerminalKeepsItsOwnMachineBySession', async () => {
        // Given - two terminals, each of its own session
        const home = folder();
        const first: Session = { device: 34_816n, id: 4101 };
        const second: Session = { device: 34_817n, id: 4202 };
        const running = new Set([first.id, second.id]);
        const choices = folderOf(home, sessionsOf(undefined, running));
        const typed = async (session: Session | undefined, ...args: readonly string[]) => {
            const asked: string[][] = [];
            const at = await named('', sessionsOf(session, running));
            const { errors, out, run } = await choosing(echo(asked), choices, at, pipe);
            const exit = await run.do(background(), args);
            return { asked: asked.flat().join(' '), exit, header: errors.said, out: out.said };
        };
        await typed(first, 'use', 'build');
        await typed(second, 'use', 'lab');

        // When - each terminal, a subshell of the first and no terminal type a command that acts on a machine
        const subshell = first;
        const ran = [];
        for (const session of [first, subshell, second, undefined]) {
            const { asked, exit, header } = await typed(session, 'plugins', 'list');
            ran.push([exit, asked, header]);
        }
        const bare = await typed(undefined, 'use', '--json');
        const refusedHere = await typed(undefined, 'use', 'build', '--json');

        // Then - each terminal runs on its own machine, no terminal on This Mac, and its machine is refused
        const forwarded = await typed(first, 'plugins', 'list', '--', '--help');
        expect(forwarded.asked).toBe('plugins list --on build -- --help');
        expect(ran).toStrictEqual([
            [0, 'plugins list --on build', 'on build (spwn-next use)\n'],
            [0, 'plugins list --on build', 'on build (spwn-next use)\n'],
            [0, 'plugins list --on lab', 'on lab (spwn-next use)\n'],
            [0, 'plugins list', ''],
        ]);
        expect(bare.out).toBe(`${said('', 'This Mac', '', '')}\n`);
        expect([
            refusedHere.out.includes('"code":"engine.no-terminal"'),
            refusedHere.out.includes('"repair":"give the command its machine with --on <machine>"'),
            refusedHere.out.includes('SPWN_CLI_TERMINAL'),
        ]).toStrictEqual([true, true, false]);
        const kept = readdirSync(join(stateIn(home), 'use'));
        expect(kept.toSorted()).toStrictEqual([
            `${started}-s4101-t34816`,
            `${started}-s4202-t34817`,
        ]);
    });

    // invariant: the next `use` takes away the choice of every terminal whose session is gone, and keeps the others:
    // the terminal that chooses, one still open, and one named by the configuration, which nothing says is gone.
    test('testTheNextUseTakesAwayTheTerminalsThatAreGone', async () => {
        // Given - three terminals of their own sessions, and one named by the configuration, each with a choice
        const home = folder();
        const first: Session = { device: 34_816n, id: 4101 };
        const second: Session = { device: 34_817n, id: 4202 };
        const third: Session = { device: 34_818n, id: 4303 };
        const running = new Set([first.id, second.id, third.id]);
        const choices = folderOf(home, sessionsOf(undefined, running));
        const used: number[] = [];
        const use = async (given: string, session: Session | undefined, machine: string) => {
            const at = await named(given, sessionsOf(session, running));
            const { run } = await choosing(refusing(closed), choices, at, pipe);
            used.push(await run.do(background(), ['use', machine]));
        };
        await use('', first, 'build');
        await use('', second, 'lab');
        await use('', third, 'dev');
        await use('work', undefined, 'lab');

        // When - two sessions end, and the first terminal chooses again
        running.delete(second.id);
        running.delete(third.id);
        await use('', first, 'dev');

        // Then - the choices of the ended sessions are gone, the others kept
        const kept = readdirSync(join(stateIn(home), 'use'));
        expect(used).toStrictEqual([0, 0, 0, 0, 0]);
        expect(kept.toSorted()).toStrictEqual([`${started}-s4101-t34816`, 'work']);
    });

    // invariant: a computer started again gives the same numbers to new terminals: none of them is the terminal that had
    // them before, so it runs on This Mac, and the next `use` takes the old choices away, those kept before a name held
    // its start among them.
    test('a choice ends with the start of the computer it was made in', async () => {
        // Given - a terminal that chose a machine, a choice kept with no start, and one the configuration named
        const home = folder();
        const session: Session = { device: 34_816n, id: 4101 };
        const running = new Set([session.id]);
        const typed = async (booted: string, given: string, ...args: readonly string[]) => {
            const sessions = sessionsOf(session, running, booted);
            const asked: string[][] = [];
            const at = await named(given, sessions);
            const { run } = await choosing(echo(asked), folderOf(home, sessions), at, pipe);
            await run.do(background(), args);
            return asked.flat().join(' ');
        };
        await typed(firstStart, '', 'use', 'build');
        await typed(firstStart, 'work', 'use', 'build');
        const uses = join(stateIn(home), 'use');
        writeFileSync(join(uses, 's4101-t34816'), '{"machine":"build"}\n', { mode: 0o600 });

        // When - the computer starts again, and a terminal of the same numbers acts, then chooses
        const before = await typed(firstStart, '', 'plugins', 'list');
        const after = await typed(secondStart, '', 'plugins', 'list');
        await typed(secondStart, '', 'use', 'lab');

        // Then - it acted on This Mac, and only its own choice and the configuration's are left
        expect([before, after]).toStrictEqual(['plugins list --on build', 'plugins list']);
        expect(readdirSync(uses).toSorted()).toStrictEqual([
            'bf0e1d2c3b4a59687-s4101-t34816',
            'work',
        ]);
    });

    // invariant: a terminal whose choice the engine could not rewrite at a rename finds the rename kept beside it, says
    // that it used the old name, now named the new, and runs its command on the new one; its choice is rewritten, so
    // the next command says only the header. A choice of another machine, or one the file keeps no rename for, is
    // followed as it is.
    test('testATerminalFollowsAMachineRenamedWhileItsChoiceWasHeld', async () => {
        // Given - `t1` uses `build` and `t2` uses `lab`, and the engine kept the rename of `build` to `forge`
        const home = folder();
        const choices = folderOf(home);
        for (const [at, machine] of [
            ['t1', 'build'],
            ['t2', 'lab'],
        ] as const) {
            const { run } = await choosing(echo([]), choices, at, pipe);
            await run.do(background(), ['use', machine]);
        }
        writeFileSync(join(stateIn(home), 'use', renamesFile), '{"build":"forge"}\n', {
            mode: 0o600,
        });

        // When - each terminal types a command that acts on a machine
        const ran = [];
        for (const at of ['t1', 't1', 't2']) {
            const asked: string[][] = [];
            const { errors, run } = await choosing(echo(asked), choices, at, pipe);
            const exit = await run.do(background(), ['plugins', 'list']);
            ran.push([exit, asked.flat().join(' '), errors.said]);
        }

        // Then - `t1` says the rename once and runs on `forge`, `t2` runs on `lab`
        expect(ran).toStrictEqual([
            [
                0,
                'plugins list --on forge',
                'this terminal used build, now named forge\non forge (spwn-next use)\n',
            ],
            [0, 'plugins list --on forge', 'on forge (spwn-next use)\n'],
            [0, 'plugins list --on lab', 'on lab (spwn-next use)\n'],
        ]);
    });

    // invariant: `use` is answered by the command line, with Spwn closed as open. Bare, it
    // says This Mac in a terminal that chose none; it keeps the machine named for this terminal alone, `-` goes back to
    // the one before and forth again, This Mac is no machine, and `-` in a terminal that used no other is refused.
    test('testUseKeepsTheMachineOfThisTerminalWithSpwnClosed', async () => {
        // Given - a home whose terminals chose nothing, and Spwn closed
        const home = folder();
        const choices = folderOf(home);
        const asked: string[][] = [];
        const since = '2026-11-30T14:02:00Z';

        // When - two terminals, none, and a name that climbs out of the folder use it in turn
        const ran = [];
        for (const [at, ...args] of [
            ['t1', 'use'],
            ['t1', 'use', '-'],
            ['t1', 'use', 'build'],
            ['t2', 'use'],
            ['t1', 'use'],
            ['t1', 'use', '-'],
            ['t1', 'use', '-'],
            ['t1', 'use', 'This Mac'],
            ['', 'use'],
            ['', 'use', 'build'],
            ['../t1', 'use', 'build'],
        ] as const) {
            const { out, run } = await choosing(asking(refusing(closed), asked), choices, at, pipe);
            const exit = await run.do(background(), [...args, '--json']);
            ran.push([exit, codeOf(out.said.trim())]);
        }

        // Then - each says its choice, the refusals by their code, and the engine was asked only for its machines
        expect(ran).toStrictEqual([
            [0, said('t1', 'This Mac', '', '')],
            [2, 'engine.none-before'],
            [0, said('t1', 'build', 'This Mac', since)],
            [0, said('t2', 'This Mac', '', '')],
            [0, said('t1', 'build', 'This Mac', since)],
            [0, said('t1', 'This Mac', 'build', since)],
            [0, said('t1', 'build', 'This Mac', since)],
            [0, said('t1', 'This Mac', 'build', since)],
            [0, said('', 'This Mac', '', '')],
            [2, 'engine.no-terminal'],
            [2, 'engine.no-terminal'],
        ]);
        expect(new Set(asked.map((words) => words.join(' ')))).toStrictEqual(
            new Set(['machines list']),
        );
        const state = stateIn(home);
        expect([
            permissions(join(state, 'use', 't1')),
            permissions(state),
            permissions(join(state, 'use')),
        ]).toStrictEqual([0o600, 0o700, 0o700]);
        expect(walked(home)).toStrictEqual([
            '.',
            '.local',
            '.local/state',
            '.local/state/spwn-next',
            '.local/state/spwn-next/use',
            '.local/state/spwn-next/use/t1',
        ]);
    });

    // invariant: the folder of choices refuses on its own a terminal named outside the names the command line keeps,
    // read or written: a name that climbs, an empty one, one too long, is unkept and reaches no file.
    test('the folder of choices refuses a terminal whose name the command line keeps none of', async () => {
        // Given - a home whose terminals chose nothing, and names no terminal is kept under
        const home = folder();
        const choices = folderOf(home);
        const refused: string[] = [];

        // When - each is read and written
        for (const name of ['../t1', '', 'a'.repeat(65), 'a/b', '..']) {
            for (const asked of [
                async () => await choices.read(background(), name),
                async () => {
                    await choices.write(background(), name, { machine: 'build' });
                },
            ]) {
                refused.push(
                    await asked().then(
                        () => 'kept',
                        (error: unknown) => from(error).mode.code,
                    ),
                );
            }
        }

        // Then - each is unkept, and nothing was made in the home
        expect(refused).toStrictEqual(Array.from({ length: 10 }, () => unkept.code));
        expect(walked(home)).toStrictEqual(['.']);
    });

    // invariant: a choice that has nowhere to be kept, a folder of state outside the home, refuses `use` and the
    // commands it would redirect, never running them on This Mac.
    test('testAChoiceWithNowhereToBeKeptIsRefused', async () => {
        // Given - a folder of state outside the home
        const choices = folderOf(folder(), undefined, folder());
        const asked: string[][] = [];

        // When - `use` and a command it would redirect are typed
        const ran = [];
        for (const args of [
            ['use', 'build'],
            ['plugins', 'list'],
        ]) {
            const { out, run } = await choosing(echo(asked), choices, 't1', pipe);
            const exit = await run.do(background(), [...args, '--json']);
            ran.push([exit, codeOf(out.said.trim())]);
        }

        // Then - both are refused as unkept, and nothing was asked of the engine
        const refusedExit = exitOf(unkept.type);
        expect(ran).toStrictEqual([
            [refusedExit, unkept.code],
            [refusedExit, unkept.code],
        ]);
        expect(asked).toStrictEqual([]);
    });
});
