import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { admittedFor } from '../../../device/contract/presented.ts';
import { forgetRoot as forgetRootOf } from '../../../system/composition.ts';
import { rootRefused } from '../../../system/contract/errors.ts';
import type { Kernel } from '../../../system/contract/kernel.ts';
import type { Root } from '../../../system/contract/root.ts';
import type { Port } from './handle.ts';
import type { Made } from './spaces.ts';

// value: whether a plan with an admin step can run on This Mac, so that a child of one may have been killed holding
// sudo's ticket: only where a face names the program that asks the owner. Where none does, the engine has no ticket to
// give back, and runs no `sudo` at its start.
export function rootOnThisMac(askpass: string): boolean {
    return askpass.length > 0;
}

// value: what the engine runs at its start to give back the rights of an administrator a killed child of a plan may
// have left: nothing where no face names the program that asks the owner, so no plan with an admin step runs.
export function forgetRoot(askpass: string): ((kernel: Kernel) => Promise<void>) | undefined {
    return rootOnThisMac(askpass) ? forgetRootOf : undefined;
}

// invariant: root is asked of a machine only by This Mac's own engine: a far call a paired device asked is refused,
// whatever asks root on its behalf, before anything is read or asked.
function refusedFar(context: Context, name: string): void {
    if (admittedFor(context) !== undefined) {
        throw rootRefused.of(
            `${name}: root is asked only on This Mac's own engine, never by a paired device`,
        );
    }
}

// value: an act that runs as root in the machine it names, by no port: refused to a paired device as the port refuses
// it, before it runs.
export function hereAlone<Rest extends readonly unknown[]>(
    act: (context: Context, name: string, ...rest: Rest) => Promise<void>,
): (context: Context, name: string, ...rest: Rest) => Promise<void> {
    return async (context, name, ...rest) => {
        refusedFar(context, name);
        await act(context, name, ...rest);
    };
}

// invariant: root is reached through the one port of the system, over the one root of the composition, made once by
// its root: This Mac is a host, whose question is drawn by the program a face names (`askpass`, ADR-011): the
// composition root hands it, no input of a call, no file and no variable chooses it, and with none named every plan
// with an admin step is refused there before any child of a plan starts. Every other machine is a guest; whether Spwn
// made it is read from the record the engine of this Mac wrote when it made it, never from the guest. Root is asked
// only by This Mac's own engine: a far call a paired device asked is refused here, whoever asks the port (a part's
// handle, the Machinefile's carry), before anything is read or asked.
export function rooted(root: Root, askpass: string): (made: Made) => Port {
    return (made) => async (context, machine) => {
        const name = machine.name();
        refusedFar(context, name);
        if (name === thisMac) {
            return root.host(askpass);
        }
        const spwns = await made(context, name);
        return root.guest(name, spwns, async (running, argv, input) => {
            const ran =
                input === undefined
                    ? await machine.run(running, ...argv)
                    : await machine.runGiven(running, input, ...argv);
            return { errors: ran.errors ?? '', exit: ran.exit, output: ran.output };
        });
    };
}
