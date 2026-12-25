import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { shownAddress } from '../../../../kernel/secret/address.ts';
import { scriptTooLarge, stepFailed } from '../../contract/modes.ts';
import { addressed, unheard, within } from '../domain/bounded.ts';
import type { Body } from '../domain/handed.ts';
import { way } from '../domain/method.ts';
import type { Method } from '../domain/method.ts';
import { curl } from '../domain/pathed.ts';
import { mostBody } from '../domain/steps.ts';

const encoder = new TextEncoder();

// value: the exit of curl for an answer past its size limit.
const tooLarge = 63;

// value: the one byte no word of a command holds: a script with it would reach the shell cut there, so it never runs.
const uncarried = 0;

// value: a script is fetched while a plan waits for it: one minute, and the most a step hands a machine on its input.
const bound = { bytes: mostBody, seconds: 60 };

// invariant: a script's body is fetched once per act, as the user, into the engine, which hands the very same bytes to
// the step that runs them: nothing between the fetch and the run is read again, from the address or from a file. No
// file is written: the body goes in on its step's input, and one past the most a step hands a machine refuses the plan
// here, before anything of it runs. The bytes are never read as text: a script in another encoding runs as its maker
// serves it. curl reads the address as it is written, never as a pattern of several (`--globoff`), and over https
// alone, its redirects too.
export async function fetched(
    context: Context,
    machine: Machine,
    plugin: string,
    address: string,
): Promise<Uint8Array> {
    const said = shownAddress(address);
    let got: Awaited<ReturnType<Machine['run']>>;
    try {
        got = await machine.runGiven(
            context,
            addressed(address),
            curl,
            '-fsSL',
            '--globoff',
            '--proto',
            '=https',
            '--proto-redir',
            '=https',
            ...within(bound),
            '-K',
            '-',
        );
    } catch (error) {
        throw stepFailed.because(`${plugin}: curl ${said}`, error);
    }
    if (got.exit !== 0) {
        const why = unheard(address, got.exit, bound) ?? `curl ${said} (exit ${String(got.exit)})`;
        throw (got.exit === tooLarge ? scriptTooLarge : stepFailed).of(`${plugin}: ${why}`);
    }
    const body = got.bytes ?? encoder.encode(got.output);
    const size = body.length;
    if (size > mostBody) {
        throw scriptTooLarge.of(
            `${plugin}: ${said} serves ${String(size)} bytes, past the ${String(mostBody)} (128 KiB) a machine takes in one word`,
        );
    }
    if (body.includes(uncarried)) {
        throw stepFailed.of(
            `${plugin}: ${said} serves a script that holds a NUL byte, which no command can carry, so nothing of it ran`,
        );
    }
    return body;
}

// value: the body of the script a method runs, fetched from its address; none for one written in its plugin, for any
// other method, and for a plan that fetches nothing.
export async function bodyOf(
    context: Context,
    machine: Machine,
    { method, name }: { readonly method: Method; readonly name: string },
    fetches: boolean,
): Promise<Body> {
    const { script } = method;
    if (!fetches || way(method) !== 'script' || (script?.run ?? '') !== '') {
        return '';
    }
    return await fetched(context, machine, name, script?.url ?? '');
}
