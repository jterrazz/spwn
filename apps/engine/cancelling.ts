import { operationsCancelOf } from '@spwn/core/engine/engine/contract/operations';
import type { Operation, Target } from '@spwn/core/engine/engine/contract/operations';
import { underwayOf } from '@spwn/core/extension/display';
import { managerOutput, recordTarget } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Operations } from './registry.ts';

// value: what an operation is once it is named as a thing, for the line of the journal of its cancel.
export function nounOf(call: string, { kind, name }: Target): string {
    const named = name === '' ? undefined : name;
    const nouns: Readonly<Record<string, string>> = {
        'accounts.sign-in': `the sign-in${named === undefined ? '' : ` on ${named}`}`,
        'images.build': `the build of ${named ?? 'the system images'}`,
        'images.update': `the update of ${named ?? 'the system images'}`,
        'machines.create': `the creation of ${named ?? 'a machine'}`,
    };
    return nouns[call] ?? `the act ${underwayOf(call, kind === 'host' ? '' : name)}`;
}

// invariant: the line of a cancel says what it cancelled, and on which machine, whether it could be or not: the id of
// an operation says nothing once the registry let go of it.
export function cancelIn(registry: Operations) {
    return async (context: Context, { id }: { readonly id: string }): Promise<Operation> => {
        const { call, target } = registry.find(id);
        managerOutput(context, { output: `cancel of ${nounOf(call, target)}` });
        if (target.kind === 'machine' && target.name !== '') {
            recordTarget(context, operationsCancelOf.name, target.name);
        }
        return await Promise.resolve(registry.cancel(id));
    };
}
