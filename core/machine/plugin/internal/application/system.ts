import type { Machine, Ran } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { noSystem } from '../../contract/modes.ts';
import type { System } from '../domain/method.ts';

// value: how long a machine is given to answer one probe of its system, in milliseconds: a guest whose agent cannot
// answer, a Mac at its login window with nobody's session open, has its probe stopped then and killed, never waited on.
export const probing = 10_000;

// value: the system of the Debian family every Linux guest Spwn makes runs, whose way is apt.
const linux: System = { families: ['debian', 'linux'], os: 'linux', ways: ['apt'] };

// invariant: a probe runs within its time, in a context that ends with the caller's or once that time is spent, which
// stops the command it runs and kills what it started; a probe that outlasts its time refuses `plugins.no-system`, and
// any other refusal of the run is said as it was.
async function probed(
    context: Context,
    machine: Machine,
    command: readonly string[],
    within: number,
): Promise<Ran> {
    const asking: Context = {
        signal: AbortSignal.any([context.signal, AbortSignal.timeout(within)]),
        values: context.values,
    };
    try {
        return await machine.run(asking, ...command);
    } catch (error) {
        if (asking.signal.aborted && !context.signal.aborted) {
            throw noSystem.because(machine.name(), error);
        }
        throw error;
    }
}

// invariant: a machine's system is the one its facts name: what it said when the engine last read it, else the system
// its record holds. Only a machine whose facts name none is asked its kernel, within its time: Darwin is a Mac, Linux a
// Linux, and a kernel it does not say, whatever the reason, refuses `plugins.no-system`, never read as Linux. A probe is
// given `probing` unless a proof hands a shorter time.
export async function osOf(
    context: Context,
    machine: Machine,
    within = probing,
): Promise<System['os']> {
    const named = machine.facts().system;
    if (named === 'linux' || named === 'macos') {
        return named;
    }
    const ran = await probed(context, machine, ['uname', '-s'], within);
    const kernel = ran.exit === 0 ? ran.output.trim() : '';
    if (kernel === 'Darwin') {
        return 'macos';
    }
    if (kernel === 'Linux') {
        return 'linux';
    }
    throw noSystem.of(machine.name());
}

// invariant: a Mac's ways are Homebrew's two, casks and formulae, when brew answers, and none when it answers it has
// none; a brew that does not answer in its time refuses `plugins.no-system`, never read as a Mac with no Homebrew.
export async function systemOf(
    context: Context,
    machine: Machine,
    within = probing,
): Promise<System> {
    if ((await osOf(context, machine, within)) === 'linux') {
        return linux;
    }
    let ways: readonly string[] = [];
    try {
        const listed = await probed(context, machine, ['brew', 'list', '--cask'], within);
        ways = listed.exit === 0 ? ['cask', 'formula'] : [];
    } catch (error) {
        if (held(error)?.mode.code === noSystem.code) {
            throw error;
        }
    }
    return { families: [], os: 'macos', ways };
}
