import type { Machine as Handle, Ran } from '../../../../extension/machine.ts';
import { withCancel } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { noSystem, silent, stepFailed } from '../../contract/modes.ts';
import type { System } from '../domain/method.ts';

// value: how long a machine is given to answer one probe of its system, in milliseconds: a guest whose agent cannot
// answer, a Mac at its login window with nobody's session open, has its probe stopped then and killed, never waited on.
export const probing = 10_000;

// value: the kernel's wait, which times a probe and ends at once when the signal it is handed is aborted; with none
// handed, a probe is given all the time its caller's context gives.
export type Waiting = ((ms: number, cancelled?: AbortSignal) => Promise<void>) | undefined;

// value: the system of the Debian family every Linux guest Spwn makes runs, whose way is apt.
const linux: System = { families: ['debian', 'linux'], os: 'linux', ways: ['apt'] };

// value: what the system of a machine is read through: its name, its facts and its commands.
type Machine = Pick<Handle, 'facts' | 'name' | 'run'>;

// invariant: a probe runs within its time, in a context that ends with the caller's or once the kernel's wait of that
// time ends, which stops the command it runs and kills what it started; a probe that outlasts its time refuses
// `plugins.silent`, the guest answering no command, never `plugins.no-system`; any other refusal of the run is said as
// it was, and the wait ends with the probe.
async function probed(
    context: Context,
    machine: Machine,
    command: readonly string[],
    wait: Waiting,
): Promise<Ran> {
    const [asking, stop] = withCancel(context);
    let spent = false;
    const timing = (async (): Promise<void> => {
        try {
            await wait?.(probing, asking.signal);
        } catch {
            return;
        }
        if (wait !== undefined && !asking.signal.aborted) {
            spent = true;
            stop();
        }
    })();
    try {
        return await machine.run(asking, ...command);
    } catch (error) {
        if (spent) {
            throw silent.because(
                `${machine.name()}: the guest answers no command (no session open?)`,
                error,
            );
        }
        throw error;
    } finally {
        stop();
        await timing;
    }
}

// invariant: a machine's system is the one its facts name: what it said when the engine last read it, else the system
// its record holds. Only a machine whose facts name none is asked its kernel, within its time: Darwin is a Mac, Linux a
// Linux; a kernel it does not answer in its time refuses `plugins.silent`, and any other it does not say refuses
// `plugins.no-system`, never read as Linux.
export async function osOf(
    context: Context,
    machine: Machine,
    wait: Waiting,
): Promise<System['os']> {
    const named = machine.facts().system;
    if (named === 'linux' || named === 'macos') {
        return named;
    }
    const ran = await probed(context, machine, ['uname', '-s'], wait);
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
// none; a brew that does not answer in its time refuses `plugins.silent`, and one that cannot run is said as its run
// was refused, never read as a Mac with no Homebrew.
export async function systemOf(context: Context, machine: Machine, wait: Waiting): Promise<System> {
    if ((await osOf(context, machine, wait)) === 'linux') {
        return linux;
    }
    const listed = await probed(context, machine, ['brew', 'list', '--cask'], wait);
    if (listed.exit === 127) {
        const lookup = await probed(
            context,
            machine,
            ['/bin/sh', '-c', 'command -v "$1"', 'sh', 'brew'],
            wait,
        );
        if (lookup.exit === 1) {
            return { families: [], os: 'macos', ways: [] };
        }
    }
    if (listed.exit !== 0) {
        throw stepFailed.of('cannot read package inventory with brew');
    }
    return { families: [], os: 'macos', ways: ['brew', 'cask'] };
}
