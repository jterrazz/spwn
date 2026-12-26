import { feedingOf } from '../../../../../engine/system/contract/feeding.ts';
import { untexted } from '../../../../../engine/system/contract/printed.ts';
import { hearerOf } from '../../../../../kernel/call/hearing.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type { Ran } from '../../../contract/hypervisor.ts';
import { halted, missing, noInput, silent } from '../../../contract/modes.ts';
import type { Runs } from './run.ts';
import { quoted } from './said.ts';

// value: how `tart` 2.42.0 says it reached the guest and not the agent that runs its commands.
const unheard = 'Failed to connect to the VM using its control socket';

// invariant: `tart exec` exits with the command's own status, so only `tart`'s own word that the guest is not there
// or that its agent did not take the command is a refusal; any other end is the command's answer. A command handed an
// input is run with `-i`, by which `tart` sends it what it reads itself, to its end (tart 2.42.0, `Exec.swift`): never
// as a word, which this Mac's list of processes and the log of the guest's agent both hold. One left behind by an engine that was killed never reaches a guest made anew
// under its name: `tart` finds the folder of the guest once, as it starts, enters it, and dials the socket of that
// folder alone (`Exec.swift`, `control.sock` relative to it), and a guest made anew stands in another folder.
export async function execIn(
    context: Context,
    runs: Runs,
    name: string,
    { command, input }: { readonly command: readonly string[]; readonly input?: undefined | Value },
): Promise<Ran> {
    const overheard = hearerOf(context);
    const feeding = feedingOf(overheard, input);
    const fed = Object.keys(feeding).length > 0;
    const ran = await runs.run(context, {
        ...runs.command(['exec', ...(fed ? ['-i'] : []), name, ...command]),
        bytes: true,
        ...(overheard === undefined ? {} : { overheard }),
        ...feeding,
    });
    if (fed && ran.errors.startsWith("Error: Unknown option '-i'")) {
        throw noInput.of(`${name}: this tart hands a command no input`);
    }
    if (ran.exit !== 0 && ran.errors.includes(`VM ${quoted(name)} does not exist`)) {
        throw missing.of(name);
    }
    if (ran.exit !== 0 && ran.errors.startsWith(`VM ${quoted(name)} is not running`)) {
        throw halted.of(name);
    }
    if (ran.exit !== 0 && ran.errors.startsWith(unheard)) {
        throw silent.of(name);
    }
    return {
        exit: ran.exit,
        output: ran.output,
        ...(ran.errors ? { errors: ran.errors } : {}),
        ...untexted(ran),
    };
}
