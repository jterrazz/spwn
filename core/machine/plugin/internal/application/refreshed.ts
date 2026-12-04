import type { Authorized } from '../../../../engine/system/contract/root.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { rootKept, rootRefused, stepFailed } from '../../contract/modes.ts';
import type { Handed } from './reading.ts';

// value: what refreshes a manager's lists before it is asked for a version: the plugin that asks and its way.
export type Refresh = (
    context: Context,
    of: { readonly plugin: string; readonly way: string },
) => Promise<void>;

// value: the one admin step of a refresh, and the words a person approves for it.
export const refreshing = { args: ['update', '-qq'], program: 'apt-get' } as const;

async function refresh(
    context: Context,
    handed: Handed,
    machine: Machine,
    plugin: string,
): Promise<void> {
    const does = `${plugin}: refresh the lists of apt`;
    if (handed.root === undefined) {
        throw rootRefused.of(`${machine.name()}: ${does}`);
    }
    let rights: Authorized;
    try {
        const port = await handed.root(context, machine);
        rights = await port.authorize(context, [{ command: refreshing, does }]);
    } catch (error) {
        throw rootRefused.because(machine.name(), error);
    }
    let ran: Awaited<ReturnType<Authorized['run']>>;
    try {
        ran = await rights.run(context, refreshing);
    } catch (error) {
        await rights.end(context).catch(() => undefined);
        throw stepFailed.because(does, error);
    }
    try {
        await rights.end(context);
    } catch (error) {
        throw rootKept.because(machine.name(), error);
    }
    if (ran.exit !== 0) {
        throw stepFailed.of(`${does} (exit ${String(ran.exit)})`);
    }
}

// invariant: apt is asked for the version it holds a name at only once its lists were refreshed as root, once per call
// on a machine, so the version a plan shows and pins is the archive's current one, never one the machine's image
// listed that the archive dropped since (amendment 138 (Q2); a DIVERGENT row of specs/port/divergences.md: the oracle
// read the lists as the image left them). The re-ask before the carry reads after that refresh too. The refresh asks
// the port of root for its one step alone and gives the rights back however it ended: refused, or answered a status
// other than 0, it refuses the call before anything is planned. Every other way reads as it is.
export function refresher(handed: Handed, machine: Machine): Refresh {
    let done: Promise<void> | undefined;
    return async (context, of) => {
        if (of.way !== 'apt') {
            return;
        }
        done ??= refresh(context, handed, machine, of.plugin);
        await done;
    };
}
