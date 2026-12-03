import type { Choice } from '@spwn/core/engine/engine/contract/use';
import { background } from '@spwn/core/kernel/confirmation/context';
import { describe, expect, test } from 'vitest';

import { Run } from '../../../application/command/run.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import type { Uses } from '../../../application/gateway/uses.ts';
import { Header } from '../../../infrastructure/outbound/terminal/header.ts';
import { person, pipe } from '../../../infrastructure/outbound/terminal/terminal.ts';
import type { Reader } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, echo, sayings } from '../__setup__/run.ts';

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
    const said = await sayings();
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

describe('use', () => {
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
