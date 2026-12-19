import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Ran } from '../../../contract/hypervisor.ts';
import { halted, missing } from '../../../contract/modes.ts';
import type { Check, Runs } from './run.ts';
import { quoted } from './said.ts';

// invariant: `tart exec` exits with the command's own status, so only `tart`'s own word that the guest is not there
// is a refusal; any other end is the command's answer.
export async function execIn(
    context: Context,
    runs: Runs,
    name: string,
    request: { command: readonly string[]; check: Check | undefined },
): Promise<Ran> {
    const ran = await runs.run(
        context,
        runs.command(['exec', name, ...request.command]),
        request.check,
    );
    if (ran.exit !== 0 && ran.errors.includes(`VM ${quoted(name)} does not exist`)) {
        throw missing.of(name);
    }
    if (ran.exit !== 0 && ran.errors.startsWith(`VM ${quoted(name)} is not running`)) {
        throw halted.of(name);
    }
    return { exit: ran.exit, output: ran.output, ...(ran.errors ? { errors: ran.errors } : {}) };
}
