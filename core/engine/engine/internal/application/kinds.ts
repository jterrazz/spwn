import type { Extension } from '../../../../extension/extension.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';

// value: a kind of machine an extension runs on: This Mac, the Mac the engine runs on, or a guest of the fleet by the
// system it runs, macOS or Linux.
export type Kind = NonNullable<Extension['runsOn']>[number];

// value: the system a machine of the fleet runs, `linux` or `macos`, as the space that gives it reads it; a refusal,
// or any other word, says it could not be read.
export type Systems = (context: Context, machine: string) => Promise<string>;

// invariant: a guest's system is asked of the machines as the space gives them when it is asked, so the space is
// composed after the parts; a space that gives no system reads none.
export function systemsOf(fleet: () => { readonly system?: Systems }): Systems {
    return async (context, machine) =>
        await (fleet().system?.(context, machine) ?? Promise.resolve(''));
}

const guests: ReadonlyMap<string, Kind> = new Map([
    ['linux', 'linux-guest'],
    ['macos', 'macos-guest'],
]);

// invariant: This Mac is of its own kind and is never asked its system; a guest is of the kind its system says, and a
// guest whose system cannot be read is of either kind of guest, so the tree never fails, nor hides a guest's page, on
// what could not be read.
export async function kindsOf(
    context: Context,
    machine: string,
    systems: Systems,
): Promise<readonly Kind[]> {
    if (machine === thisMac) {
        return ['this-mac'];
    }
    const system = await systems(context, machine).catch(() => '');
    const kind = guests.get(system);
    return kind === undefined ? ['linux-guest', 'macos-guest'] : [kind];
}

// invariant: an extension applies to a machine when it names no kind it runs on, or names a kind the machine is of; a
// guest's system is read only when the kinds named tell one system from the other.
export async function appliesTo(
    context: Context,
    part: Extension,
    machine: string,
    systems: Systems,
): Promise<boolean> {
    const { runsOn } = part;
    if (runsOn === undefined) {
        return true;
    }
    if (machine !== thisMac && [...guests.values()].every((kind) => runsOn.includes(kind))) {
        return true;
    }
    const kinds = await kindsOf(context, machine, systems);
    return kinds.some((kind) => runsOn.includes(kind));
}
