import type { Choice } from '@spwn/core/engine/engine/contract/use';
import { background } from '@spwn/core/kernel/confirmation/context';

import { Run } from '../../application/command/run.ts';
import type { Engine } from '../../application/gateway/engine.ts';
import type { Uses } from '../../application/gateway/uses.ts';
import { Header } from '../../infrastructure/outbound/terminal/header.ts';
import { person, pipe } from '../../infrastructure/outbound/terminal/terminal.ts';
import type { Reader } from '../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, echo, sayings } from '../__setup__/run.ts';

// value: the choices of terminals, kept in memory: `t1` uses `build`, `t3` came back to This Mac from `build`.
function kept(): Uses {
    const chosen = new Map<string, Choice>([
        ['t1', { machine: 'build', since: '2026-11-30T14:02:00Z' }],
        ['t3', { before: 'build', since: '2026-11-30T14:03:00Z' }],
    ]);
    return {
        read: async (_context, terminal) => {
            const choice = chosen.get(terminal);
            return await Promise.resolve(choice === undefined ? undefined : choice);
        },
        renamed: async () => await Promise.resolve(undefined),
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
): Promise<{ readonly errors: { readonly said: string }; readonly out: { readonly said: string }; readonly run: Run }> {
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
        const header = 'on build (spwn-next use)\n';
        for (const [terminal, args, sent, said] of [
            ['t1', ['plugins', 'list'], 'plugins list --on build', header],
            ['t1', ['plugins', 'list', '--on', 'dev'], 'plugins list --on dev', ''],
            ['t1', ['plugins', 'list', '--all-machines'], 'plugins list --all-machines', ''],
            ['t1', ['status'], 'status', ''],
            ['t2', ['plugins', 'list'], 'plugins list', ''],
            ['t3', ['plugins', 'list'], 'plugins list', ''],
            ['', ['plugins', 'list'], 'plugins list', ''],
            ['t1', ['plugins', 'run', '--', 'jq', '--on', 'x', '--json'], 'plugins run --on build -- jq --on x --json', header],
            ['t1', ['plugins', 'run', '--on', 'dev', '--', 'ls'], 'plugins run --on dev -- ls', ''],
        ] as const) {
            const asked: string[][] = [];
            const { errors, out, run } = await choosing(echo(asked), kept(), terminal, pipe);
            expect([terminal, args, await run.do(background(), args), out.said, errors.said]).toEqual([
                terminal,
                args,
                0,
                `${sent}\n`,
                said,
            ]);
        }
    });

    // invariant: under `--json`, what `use` redirects prints on standard output byte for byte what `--on` prints, and
    // the document names the machine it answered for; one that runs on This Mac names none.
    test('testTheDataOfARedirectedCommandIsTheDataOfOn', async () => {
        async function answer(at: string, ...args: readonly string[]): Promise<readonly [string, string]> {
            const { errors, out, run } = await choosing(echo([], 'plugins.list'), kept(), at, pipe);
            expect(await run.do(background(), args)).toBe(0);
            return [out.said, errors.said];
        }
        const [used, header] = await answer('t1', 'plugins', 'list', '--json');
        const [given] = await answer('t2', 'plugins', 'list', '--on', 'build', '--json');
        expect([used, header]).toEqual([given, 'on build (spwn-next use)\n']);
        expect(used).toBe('{"data":"plugins list --on build","citation":null,"machine":"build"}\n');
        const [here] = await answer('t2', 'plugins', 'list', '--json');
        expect(here).toBe('{"data":"plugins list","citation":null,"machine":null}\n');
    });

    // invariant: a person reads the header in the accent, the hour on this Mac's clock, then one empty line, on the
    // stream of refusals; the answer is what it is without it.
    test('testAPersonReadsTheHeaderWithItsHour', async () => {
        const { errors, out, run } = await choosing(echo([]), kept(), 't1', person);
        await run.do(background(), ['plugins', 'list']);
        const at = hour(new Date(Date.UTC(2026, 10, 30, 14, 2, 0)));
        expect(errors.said).toBe(
            `\u001B[34m▸ on build · chosen by spwn-next use at ${at} · spwn-next use - comes back\u001B[0m\n\n`,
        );
        expect(out.said).toBe('plugins list --on build\n');
    });
});
