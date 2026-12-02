import type { Released } from '../../extension/machine.ts';
import { thisMac } from '../../extension/machine.ts';
import { badInput, isPlanning } from '../../kernel/call/call.ts';
import type { Handler, Meta } from '../../kernel/call/call.ts';
import { field, held as heldOf } from '../../kernel/call/meta.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { FailureError } from '../../kernel/failure/failure.ts';
import { released } from './modes.ts';

// value: whether the released Spwn still holds the machine a handle opens, as the engine hands what it holds there.
export function held(holds: Released): boolean {
    return holds.tailnet || holds.labels.length > 0;
}

// invariant: the one refusal of an act on a machine the released Spwn holds, for a call of a part and a call of a
// brick alike: made before the handler runs, and never to a plan, which changes nothing.
export function refused(context: Context, name: string, acts: boolean): FailureError | undefined {
    if (!acts || isPlanning(context)) {
        return undefined;
    }
    return released.of(name);
}

// value: the machine an input names under `machine`, This Mac when it names none, read as Go decodes the input into a
// document of one text field: the last key of that name in any case, a null leaving it as it was.
function machineOf(meta: Meta, raw: string): string {
    if (raw.trim() === '') {
        return thisMac;
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch (error) {
        throw badInput.because(meta.name, error);
    }
    if (parsed !== null && (typeof parsed !== 'object' || Array.isArray(parsed))) {
        throw badInput.because(meta.name, new TypeError('json: the input is no document'));
    }
    const given = heldOf(raw, 'machine');
    const last = given.findLast((one) => one !== 'null');
    if (last !== undefined && typeof JSON.parse(last) !== 'string') {
        throw badInput.because(meta.name, new TypeError('json: the machine is no text'));
    }
    const named = field(raw, 'machine');
    return named === '' ? thisMac : named;
}

// invariant: a call of a brick that says it acts (`acts`) is refused, as a call of a part is, on a machine the
// released Spwn holds: the one its input names under `machine`, and This Mac when it names none. Every other call
// passes as it is.
export function beside(
    holds: ((context: Context, machine: string) => Promise<boolean>) | undefined,
    ...handlers: readonly Handler[]
): readonly Handler[] {
    return handlers.map((handler) => {
        if (holds === undefined || !handler.meta().acts) {
            return handler;
        }
        const meta = (): Meta => {
            const own = handler.meta();
            return { ...own, errors: [...own.errors, released] };
        };
        return {
            invoke: async (context, raw, each) => {
                const name = meta().name;
                const machine = machineOf(meta(), raw);
                const acts = !isPlanning(context) && (await holds(context, machine));
                const refusal = refused(context, name, acts);
                if (refusal !== undefined) {
                    throw refusal;
                }
                return await handler.invoke(context, raw, each);
            },
            meta,
        };
    });
}
