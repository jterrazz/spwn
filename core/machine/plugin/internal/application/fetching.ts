import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { scriptTooLarge, stepFailed } from '../../contract/modes.ts';
import { mostBody } from '../domain/steps.ts';
import { bodyOf } from './source.ts';

const encoder = new TextEncoder();

// invariant: a script's body is fetched once per act, as the user, into the engine, which hashes those bytes and hands
// the very same bytes to the step that runs them: nothing between the hash and the run is read again, from the address
// or from a file. No file is written, since a machine's run takes words and no input; so a body past the most a
// machine takes in one word refuses the plan here, before anything of it runs. curl reads the address as it is
// written, never as a pattern of several (`--globoff`).
export async function fetched(
    context: Context,
    machine: Machine,
    plugin: string,
    address: string,
): Promise<readonly [body: string, digest: string]> {
    let got: Awaited<ReturnType<Machine['run']>>;
    try {
        got = await machine.run(
            context,
            'curl',
            '-fsSL',
            '--globoff',
            '--proto',
            '=https',
            address,
        );
    } catch (error) {
        throw stepFailed.because(`${plugin}: curl ${address}`, error);
    }
    if (got.exit !== 0) {
        throw stepFailed.of(`${plugin}: curl ${address} (exit ${String(got.exit)})`);
    }
    const size = encoder.encode(got.output).length;
    if (size > mostBody) {
        throw scriptTooLarge.of(
            `${plugin}: ${address} serves ${String(size)} bytes, past the ${String(mostBody)} (128 KiB) a machine takes in one word`,
        );
    }
    return [got.output, bodyOf(got.output)];
}
