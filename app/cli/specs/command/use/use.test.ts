import { renames, unkept } from '@spwn/core/engine/engine/contract/use';
import type { Choice } from '@spwn/core/engine/engine/contract/use';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit as exitOf } from '@spwn/core/kernel/failure/failure';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import { closed } from '../../../application/gateway/engine.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import type { Uses } from '../../../application/gateway/uses.ts';
import { Header } from '../../../infrastructure/outbound/terminal/header.ts';
import { gone, named } from '../../../infrastructure/outbound/terminal/session.ts';
import type { Sessions } from '../../../infrastructure/outbound/terminal/session.ts';
import { person, pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import type { Reader } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { Folder } from '../../../infrastructure/outbound/uses/uses.ts';
import { cleared, folder, opened, permissions, walked } from '../__setup__/files.ts';
import { drawn, echo, refusing, sayings } from '../__setup__/run.ts';

// value: the choices of terminals, kept in memory: `t1` uses `build`, `t3` came back to This Mac from `build`.
function kept(): Uses {
    const chosen = new Map<string, Choice>([
        ['t1', { machine: 'build', since: '2026-11-30T14:02:00Z' }],
        ['t3', { before: 'build', since: '2026-11-30T14:03:00Z' }],
    ]);
    const renames = new Map<string, string>();
    return {
        read: async (_context, terminal) => await Promise.resolve(chosen.get(terminal)),
        renamed: async (_context, machine) => await Promise.resolve(renames.get(machine)),
        write: async (_context, terminal, choice) => {
            chosen.set(terminal, choice);
            await Promise.resolve();
        },
    };
}

// value: the hour of a time on this Mac's clock, as the header of a person says it.
function hour(at: Date): string {
    return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

// value: a command line over an engine and the choices of terminals, its streams read as the reader given.
async function choosing(
    engine: Engine,
    choices: Uses,
    at: string,
    reader: Reader,
): Promise<{
    readonly errors: { readonly said: string };
    readonly out: { readonly said: string };
    readonly run: Run;
}> {
    const said = sayings();
    const { data, drawn: out, errors, out: written } = drawn(said, reader);
    return {
        errors,
        out: written,
        run: new Run({
            data,
            drawn: out,
            engine,
            header: new Header({ err: errors, hour, reader, said }),
            name: 'spwn-next',
            notOpen: said['not-open'],
            now: () => new Date(Date.UTC(2026, 10, 30, 14, 2, 0)),
            on: (words) => {
                const end = words.indexOf('--');
                const flags = end === -1 ? words : words.slice(0, end);
                return [flags[0] === 'plugins', flags.includes('--on')];
            },
            terminal: at,
            uses: choices,
        }),
    };
}

// value: the sessions of a computer whose terminals the proof opens and closes: the one the command line runs in, none
// outside a terminal, and the ones still running.
function sessionsOf(here: Session | undefined, running: Set<number>): Sessions {
    return {
        alive: async (id) => await Promise.resolve(running.has(id)),
        here: async () => await Promise.resolve(here),
    };
}

type Session = { readonly device: bigint; readonly id: number };

// value: the folder of choices of a home, its state where the engine keeps it, its files through the real door.
function folderOf(home: string, gone?: (terminal: string) => Promise<boolean>, state = stateIn(home)): Folder {
    return new Folder({ ...(gone === undefined ? {} : { gone }), home, open: opened, state });
}

function stateIn(home: string): string {
    return join(home, '.local', 'state', 'spwn-next');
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

afterEach(cleared);

describe('use', () => {
    // invariant: two terminals are two names, and each keeps its own machine; a subshell of the first, in its session
    // and on its terminal, is the first; a command that runs in no terminal has no `use`, runs on This Mac, says so
    // only when asked, and is refused a machine, never told to set a variable.
    test('testEachTerminalKeepsItsOwnMachineBySession', async () => {
        // Given - two terminals, each of its own session
        const home = folder();
        const first: Session = { device: 34_816n, id: 4101 };
        const second: Session = { device: 34_817n, id: 4202 };
        const running = new Set([first.id, second.id]);
        const choices = folderOf(home, gone(sessionsOf(undefined, running)));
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
        expect(ran).toStrictEqual([
            [0, 'plugins list --on build', 'on build (spwn-next use)\n'],
            [0, 'plugins list --on build', 'on build (spwn-next use)\n'],
            [0, 'plugins list --on lab', 'on lab (spwn-next use)\n'],
            [0, 'plugins list', ''],
        ]);
        expect(bare.out).toBe(
            '{"data":{"terminal":"","machine":"This Mac","before":"","since":""},"citation":null,"machine":null}\n',
        );
        expect([
            refusedHere.out.includes('"code":"engine.no-terminal"'),
            refusedHere.out.includes('"repair":"give the command its machine with --on <machine>"'),
            refusedHere.out.includes('SPWN_CLI_TERMINAL'),
        ]).toStrictEqual([true, true, false]);
        expect(readdirSync(join(stateIn(home), 'use')).toSorted()).toStrictEqual(['s4101-t34816', 's4202-t34817']);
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
        const choices = folderOf(home, gone(sessionsOf(undefined, running)));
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
        expect(used).toStrictEqual([0, 0, 0, 0, 0]);
        expect(readdirSync(join(stateIn(home), 'use')).toSorted()).toStrictEqual(['s4101-t34816', 'work']);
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
        writeFileSync(join(stateIn(home), 'use', renames), '{"build":"forge"}\n', { mode: 0o600 });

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
            [0, 'plugins list --on forge', 'this terminal used build, now named forge\non forge (spwn-next use)\n'],
            [0, 'plugins list --on forge', 'on forge (spwn-next use)\n'],
            [0, 'plugins list --on lab', 'on lab (spwn-next use)\n'],
        ]);
    });

    // invariant: `use` is answered by the command line alone, with Spwn closed as open: it asks no engine. Bare, it
    // says This Mac in a terminal that chose none; it keeps the machine named for this terminal alone, `-` goes back to
    // the one before and forth again, This Mac is no machine, and `-` in a terminal that used no other is refused.
    test('testUseKeepsTheMachineOfThisTerminalWithSpwnClosed', async () => {
        // Given - a home whose terminals chose nothing, and Spwn closed
        const home = folder();
        const choices = folderOf(home);
        const asked: string[][] = [];
        const ask = async (at: string, ...args: readonly string[]) => {
            const { out, run } = await choosing(asking(refusing(closed), asked), choices, at, pipe);
            const exit = await run.do(background(), [...args, '--json']);
            return [exit, out.said.trim()] as const;
        };
        const since = '"since":"2026-11-30T14:02:00Z"';
        const said = (terminal: string, machine: string, before: string, at: string): string =>
            `{"data":{"terminal":"${terminal}","machine":"${machine}","before":"${before}",${at}},"citation":null,"machine":null}`;

        // When - two terminals, none, and a name that climbs out of the folder use it in turn
        const ran = [];
        for (const [at, ...args] of [
            ['t1', 'use'],
            ['t1', 'use', '-'],
            ['t1', 'use', 'mini/build'],
            ['t2', 'use'],
            ['t1', 'use'],
            ['t1', 'use', '-'],
            ['t1', 'use', '-'],
            ['t1', 'use', 'This Mac'],
            ['', 'use'],
            ['', 'use', 'build'],
            ['../t1', 'use', 'build'],
        ] as const) {
            const [exit, out] = await ask(at, ...args);
            ran.push([
                exit,
                out.includes('"code":"')
                    ? (JSON.parse(out) as { readonly error: { readonly code: string } }).error.code
                    : out,
            ]);
        }

        // Then - each says its choice, the refusals by their code, and no engine was asked
        expect(ran).toStrictEqual([
            [0, said('t1', 'This Mac', '', '"since":""')],
            [2, 'engine.none-before'],
            [0, said('t1', 'mini/build', 'This Mac', since)],
            [0, said('t2', 'This Mac', '', '"since":""')],
            [0, said('t1', 'mini/build', 'This Mac', since)],
            [0, said('t1', 'This Mac', 'mini/build', since)],
            [0, said('t1', 'mini/build', 'This Mac', since)],
            [0, said('t1', 'This Mac', 'mini/build', since)],
            [0, said('', 'This Mac', '', '"since":""')],
            [2, 'engine.no-terminal'],
            [2, 'engine.no-terminal'],
        ]);
        expect(asked).toStrictEqual([]);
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
            ran.push([exit, out.said.includes(`"code":"${unkept.code}"`)]);
        }

        // Then - both are refused as unkept, and nothing was asked of the engine
        const refusedExit = exitOf(unkept.type);
        expect(ran).toStrictEqual([
            [refusedExit, true],
            [refusedExit, true],
        ]);
        expect(asked).toStrictEqual([]);
    });
    // invariant: a command that acts on a machine, typed with no `--on` in a terminal that used one, is asked with that
    // machine and says it on the stream of refusals first, in the plain line for a pipe; the answer stays as it is. A
    // command that acts on no machine, one that gives `--on` or `--all-machines`, a terminal that chose none, one that
    // came back to This Mac and one with no name say nothing and send none.
    test('testACommandRunsWhereUseChoseAndSaysIt', async () => {
        // Given - `t1` uses `build`, `t2` chose none, `t3` came back to This Mac, and a terminal with no name
        const said: (readonly [number, string, string])[] = [];
        for (const [terminal, args] of [
            ['t1', ['plugins', 'list']],
            ['t1', ['plugins', 'list', '--on', 'dev']],
            ['t1', ['plugins', 'list', '--all-machines']],
            ['t1', ['status']],
            ['t2', ['plugins', 'list']],
            ['t3', ['plugins', 'list']],
            ['', ['plugins', 'list']],
            ['t1', ['plugins', 'run', '--', 'jq', '--on', 'x', '--json']],
            ['t1', ['plugins', 'run', '--on', 'dev', '--', 'ls']],
        ] as const) {
            const { errors, out, run } = await choosing(echo([]), kept(), terminal, pipe);
            said.push([await run.do(background(), args), out.said, errors.said]);
        }

        // Then - only a command acting on a machine with no machine given is sent with `build`, and says it first
        const header = 'on build (spwn-next use)\n';
        expect(said).toStrictEqual([
            [0, 'plugins list --on build\n', header],
            [0, 'plugins list --on dev\n', ''],
            [0, 'plugins list --all-machines\n', ''],
            [0, 'status\n', ''],
            [0, 'plugins list\n', ''],
            [0, 'plugins list\n', ''],
            [0, 'plugins list\n', ''],
            [0, 'plugins run --on build -- jq --on x --json\n', header],
            [0, 'plugins run --on dev -- ls\n', ''],
        ]);
    });

    // invariant: under `--json`, what `use` redirects prints on standard output byte for byte what `--on` prints, and
    // the document names the machine it answered for; one that runs on This Mac names none.
    test('testTheDataOfARedirectedCommandIsTheDataOfOn', async () => {
        // Given - `t1` uses `build`, and `t2` chose none
        const said: (readonly [number, string, string])[] = [];
        for (const [at, args] of [
            ['t1', ['plugins', 'list', '--json']],
            ['t2', ['plugins', 'list', '--on', 'build', '--json']],
            ['t2', ['plugins', 'list', '--json']],
        ] as const) {
            const { errors, out, run } = await choosing(echo([], 'plugins.list'), kept(), at, pipe);
            said.push([await run.do(background(), args), out.said, errors.said]);
        }

        // Then - the redirected data is the data of `--on`, and This Mac names no machine
        const onBuild = '{"data":"plugins list --on build","citation":null,"machine":"build"}\n';
        expect(said).toStrictEqual([
            [0, onBuild, 'on build (spwn-next use)\n'],
            [0, onBuild, ''],
            [0, '{"data":"plugins list","citation":null,"machine":null}\n', ''],
        ]);
    });

    // invariant: a person reads the header in the accent, the hour on this Mac's clock, then one empty line, on the
    // stream of refusals; the answer is what it is without it.
    test('testAPersonReadsTheHeaderWithItsHour', async () => {
        // Given - a person at `t1`, which uses `build`
        const { errors, out, run } = await choosing(echo([]), kept(), 't1', person);

        // When - a command that acts on a machine is typed
        await run.do(background(), ['plugins', 'list']);

        // Then - the header names the machine and the hour, and the answer is the one of `--on`
        const at = hour(new Date(Date.UTC(2026, 10, 30, 14, 2, 0)));
        expect(errors.said).toBe(
            `\u001B[34m▸ on build · chosen by spwn-next use at ${at} · spwn-next use - comes back\u001B[0m\n\n`,
        );
        expect(out.said).toBe('plugins list --on build\n');
    });
});
