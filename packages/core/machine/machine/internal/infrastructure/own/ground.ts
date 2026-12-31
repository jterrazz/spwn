import type { Runner } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { memoryOf, powerOf } from '../../domain/upheld.ts';
import type { Ground } from '../../domain/upheld.ts';

// invariant: what this Mac says of its power and its memory is read, and nothing is changed; a program that fails or
// cannot run is a fact not read.
async function said(
    programs: Runner,
    context: Context,
    [program, ...args]: readonly [string, ...string[]],
): Promise<string> {
    try {
        const ran = await programs.run(context, { args, program });
        return ran.exit === 0 ? ran.output : '';
    } catch {
        return '';
    }
}

// value: the memory this Mac has, in megabytes, none when it is not read.
export function memoryOn(programs: Runner): (context: Context) => Promise<number | undefined> {
    return async (context) =>
        memoryOf(await said(programs, context, ['/usr/sbin/sysctl', '-n', 'hw.memsize']));
}

export function groundOf(programs: Runner): (context: Context) => Promise<Ground> {
    const memory = memoryOn(programs);
    return async (context) => ({
        memory: await memory(context),
        power: powerOf(await said(programs, context, ['/usr/bin/pmset', '-g', 'batt'])),
    });
}
