import type { Machine } from '../../../../extension/machine.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { notSet } from '../../contract/errors.ts';
import { decide } from '../domain/level.ts';
import type { Shared } from '../domain/level.ts';
import { inspect } from './inheritance.ts';
import type { Ports } from './inheritance.ts';
import { review } from './review.ts';
import { checkPublic, wanted } from './scope.ts';
import type { Fleet } from './steps.ts';

export async function release(
    ports: Pick<Fleet, 'wanted'> & Ports,
    context: Context,
    { machine, name }: { readonly machine: Machine; readonly name: string },
    upper: Shared,
) {
    await checkPublic(ports.settings, name);
    const target = machine.name();
    const state = await inspect(ports, context, { machine: target, name });
    const file = wanted(await ports.wanted(context, target), name);
    if (file !== undefined || state.local === undefined) {
        throw notSet.of(name);
    }
    const host = target === thisMac;
    const local = { host, device: state.local, machine: state.local };
    const decision = decide(local, upper, upper, { host, device: file, machine: file });
    const { resolved, changed } = decision;
    if (resolved === undefined) {
        throw notSet.of(name);
    }
    const shown = review(
        `Remove the local choice and inherit ${name} = ${JSON.stringify(resolved)} on ${target}.`,
        ['local', name, target, upper, state.identity, file, decision],
    );
    return {
        changed,
        question: shown.question,
        resolved,
        apply: async (seen: null | string) => {
            shown.check(seen);
            const effect = await state.write(resolved, true, async () => {
                if (!changed) {
                    return 'inherited';
                }
                const result = await ports.settings.set(
                    context,
                    machine,
                    { name, value: resolved },
                    { reviewed: state.reviewed },
                );
                return result.effect;
            });
            return { name, machine: target, effect };
        },
    };
}
