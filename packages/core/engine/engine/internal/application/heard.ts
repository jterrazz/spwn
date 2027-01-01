import type { Call } from '../../../../extension/command.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import type { Machinery } from './machinery.ts';

// value: the first failure of the modes given along the causes of an error, or none.
function under(error: unknown, modes: readonly Mode[]): FailureError | undefined {
    for (let at = held(error); at !== undefined; at = held(at.unwrap())) {
        const { code } = at.mode;
        if (modes.some((mode) => mode.code === code)) {
            return at;
        }
    }
    return undefined;
}

// invariant: a call that reads what another brick keeps says a refusal of that read as that brick says it, with its
// repair, however many of its own bricks passed it on, and declares it as its own.
function hearing(handler: Handler, modes: readonly Mode[]): Handler {
    return {
        invoke: async (context, raw, each) => {
            try {
                return await handler.invoke(context, raw, each);
            } catch (error) {
                throw under(error, modes) ?? error;
            }
        },
        meta: () => {
            const own = handler.meta();
            const said = new Set(own.errors.map((mode) => mode.code));
            return {
                ...own,
                errors: [...own.errors, ...modes.filter((one) => !said.has(one.code))],
            };
        },
    };
}

// value: the machinery given, each of their calls that `reads` names hearing the modes given; the others as they are.
export function heard(machinery: Machinery, reads: RegExp, modes: readonly Mode[] = []): Machinery {
    const one = (handler: Handler): Handler =>
        reads.test(handler.meta().name) ? hearing(handler, modes) : handler;
    const each = (call: Call): Call =>
        Object.assign((machine: Machine) => one(call(machine)), {
            ...(call.command && { command: call.command }),
        });
    const { calls, fleet, parts } = machinery;
    return {
        ...machinery,
        ...(calls && { calls: (given) => calls(given).map((call) => one(call)) }),
        ...(fleet && {
            fleet: (reach) => {
                const given = fleet(reach);
                return { ...given, calls: (given.calls ?? []).map((call) => one(call)) };
            },
        }),
        ...(parts && {
            parts: (given) =>
                parts(given).map((part) => ({
                    ...part,
                    calls: (part.calls ?? []).map((call) => each(call)),
                })),
        }),
    };
}
