import type { Runner } from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { memoryOf, powerOf } from '../../domain/upheld.ts';
import type { Ground } from '../../domain/upheld.ts';

// invariant: what this Mac says of its power and its memory is read, and nothing is changed; a program that fails or
// cannot run is a fact not read.
export function groundOf(programs: Runner): (context: Context) => Promise<Ground> {
    const said = async (
        context: Context,
        program: string,
        ...args: readonly string[]
    ): Promise<string> => {
        try {
            const ran = await programs.run(context, { args, program });
            return ran.exit === 0 ? ran.output : '';
        } catch {
            return '';
        }
    };
    return async (context) => ({
        memory: memoryOf(await said(context, '/usr/sbin/sysctl', '-n', 'hw.memsize')),
        power: powerOf(await said(context, '/usr/bin/pmset', '-g', 'batt')),
    });
}
