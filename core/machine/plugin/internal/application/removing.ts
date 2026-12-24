import type { Machine } from '../../../../extension/machine.ts';
import type { Sight } from '../../../../kernel/call/awaited.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import { pasted } from '../../../../kernel/step/pasted.ts';
import type { RemoveInput } from '../../contract/inputs.ts';
import { words } from './choosing.ts';
import { removals } from './planning.ts';
import { recordsOf } from './reading.ts';
import type { Handed } from './reading.ts';
import { saidStays } from './saying.ts';
import { digestOf, seenOf } from './seen.ts';
import { typedOf } from './typed.ts';
import { wholly } from './undoing.ts';

type At = { readonly handed: Handed; readonly machine: Machine };

// value: the removal of the plugins typed, held to the digest given, and what it says beside its steps.
export async function removing(context: Context, at: At, input: RemoveInput) {
    const { handed, machine } = at;
    const records = await recordsOf(context, handed, machine);
    const typed = { names: words(input.plugin), removes: true };
    const { named, seen, unread } = await typedOf(context, at, records, typed);
    const plan = await removals(context, handed, machine, { names: named, records });
    wholly(plan);
    seenOf(input.seen, machine, plan.acts);
    // value: what it says beside its steps, the tools it leaves read as they then stand.
    const told = async () => [
        ...plan.notices,
        ...(await saidStays(context, machine, seen, [])),
        ...unread.map((says) => ({ plugin: '', says })),
    ];
    return { plan, told };
}

// invariant: a removal asked with no name typed says at once the one command that carries it out: the digest of the plan
// it reads now and the names it asks. One that cannot be planned is asked for its name alone, and says why once named.
export async function commanded(context: Context, at: At, input: RemoveInput): Promise<Sight> {
    const { machine } = at;
    try {
        const { plan } = await removing(context, at, input);
        const names = words(input.plugin);
        const command = [
            `${program} plugins remove ${names.map(pasted).join(' ')}`,
            `--on ${pasted(machine.name())}`,
            `--seen ${digestOf(machine, plan.acts)}`,
            `--confirm ${pasted(names.join(' '))}`,
        ].join(' ');
        return { repair: kept(`read what it does, then run \`${command}\``), seen: '' };
    } catch {
        return '';
    }
}
