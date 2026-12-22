import { Run } from '../../../application/command/run.ts';
import type { Engine } from '../../../application/gateway/engine.ts';
import type { Uses } from '../../../application/gateway/uses.ts';
import { Header, hour } from '../../../infrastructure/outbound/terminal/header.ts';
import type { Reader } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { drawn, sayings } from './run.ts';

// value: a command line over an engine and the choices of terminals, its streams read as the reader given, its clock
// stopped at 2026-11-30 14:02 UTC, and `plugins`, `ports` and `settings` the nouns whose calls act on a machine.
export async function choosing(
    engine: Engine,
    choices: Uses,
    at: (() => Promise<string>) | string,
    reader: Reader,
): Promise<{
    readonly errors: { readonly said: string };
    readonly out: { readonly said: string };
    readonly run: Run;
}> {
    const said = sayings();
    const { data, drawn: out, errors, out: written } = drawn(said, reader);
    return await Promise.resolve({
        errors,
        out: written,
        run: new Run({
            data,
            drawn: out,
            engine,
            header: new Header({ err: errors, hour, reader, said }),
            name: 'spwn-next',
            named: (words) => {
                const asked = words.filter((word) => !word.startsWith('--'));
                return [asked.slice(0, 2).join('.'), asked.length > 1];
            },
            notOpen: said['not-open'],
            now: () => new Date(Date.UTC(2026, 10, 30, 14, 2, 0)),
            on: (words) => {
                const end = words.indexOf('--');
                const flags = end === -1 ? words : words.slice(0, end);
                return [
                    ['plugins', 'ports', 'settings'].includes(flags[0] ?? ''),
                    flags.includes('--on'),
                ];
            },
            terminal: typeof at === 'string' ? async () => await Promise.resolve(at) : at,
            uses: choices,
        }),
    });
}
