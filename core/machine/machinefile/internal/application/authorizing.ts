import {
    tooLong,
    rootUnsupervised as unsupervisedBySystem,
} from '../../../../engine/system/contract/errors.ts';
import type { Admin, Authorized } from '../../../../engine/system/contract/root.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { rootRefused } from '../../contract/modes.ts';
import type { Root } from './gateway/root.ts';
import type { Planned } from './planning.ts';
import { command } from './rights.ts';

// invariant: a plan with no admin step asks nothing; one with some names each, in its order, with its exact command,
// to the port of the machine, which is asked once. A plan whose port is not handed, or refuses, runs no step.
export async function authorize(
    context: Context,
    machine: Machine,
    root: Root | undefined,
    planned: readonly Planned[],
): Promise<Authorized | undefined> {
    const admin: Admin[] = [];
    for (const p of planned.filter((one) => one.step.root())) {
        if (p.step.run().length === 0) {
            throw rootRefused.of(`${p.key}: ${p.step.does()}`);
        }
        admin.push({ command: command(p.step), does: `${p.key}: ${p.step.does()}` });
    }
    if (admin.length === 0) {
        return undefined;
    }
    if (root === undefined) {
        throw rootRefused.of(machine.name());
    }
    try {
        const port = await root(context, machine);
        return await port.authorize(context, admin);
    } catch (error) {
        throw rootRefused.because(machine.name(), error);
    }
}

// value: whether a failure says what an admin step started may still run as root: its guard was killed before it ended
// it, or the step ran past its bound in a guest (`system.too-long`).
export function unsupervised(error: unknown): boolean {
    for (let at: unknown = error; at !== undefined; at = held(at)?.unwrap()) {
        const code = held(at)?.mode.code;
        if (code === unsupervisedBySystem.code || code === tooLong.code) {
            return true;
        }
        if (held(at) === undefined) {
            return false;
        }
    }
    return false;
}
