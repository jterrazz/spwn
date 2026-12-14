import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { retiredKey } from '../../contract/modes.ts';
import { packed, packsKey, pluginsKey, recordedPlugins } from './packs.ts';
import { accountsKey, managersKey, policiesFrom, retiredPolicy, retiredRefusal } from './pins.ts';
import type { Handed } from './reading.ts';
import type { Policies } from './resolving.ts';

// value: what the file a machine follows declares under one key, as the engine reads it: the file's name, the
// document under the key, empty when it says none, and whether the machine follows a file at all; a key read by its
// leaves (`leaves`) is resolved leaf by leaf over the chain.
export type Declared = (
    context: Context,
    machine: string,
    key: string,
    leaves?: boolean,
) => Promise<readonly [file: string, wanted: string, follows: boolean]>;

// invariant: a command typed by hand, `plugins install`, `plan`, `move` or `update`, on a machine that follows a
// Machinefile reads that file's policy over managers, its `managers:` and the pins of `plugins:`, as an apply
// of the file would, and the plugins the file names under either key bring their managers to it; a machine that
// follows no file, or a brick handed no reader of what a file declares, is unruled. A followed file that still writes
// `prefer` or `deny`, whatever under them, is refused by the words of `managers`, as a plan of the file is.
export async function followedPolicies(
    context: Context,
    handed: Handed,
    machine: Machine,
): Promise<Policies | undefined> {
    const { declared } = handed;
    if (declared === undefined) {
        return undefined;
    }
    const follows = await declared(context, machine.name(), pluginsKey);
    if (!follows[2]) {
        return undefined;
    }
    for (const key of retiredPolicy) {
        const [, wanted] = await declared(context, machine.name(), key);
        if (wanted !== '') {
            throw retiredKey.because(key, retiredRefusal(key));
        }
    }
    const read = new Map<string, string>();
    for (const key of [managersKey, pluginsKey, packsKey, accountsKey]) {
        const [, wanted] = await declared(context, machine.name(), key, key === managersKey);
        read.set(key, wanted);
    }
    return {
        ...policiesFrom((key) => read.get(key)),
        files: async () => [
            ...recordedPlugins(read.get(pluginsKey)),
            ...(await packed(context, handed, recordedPlugins(read.get(packsKey)))),
        ],
    };
}
