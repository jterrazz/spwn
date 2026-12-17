import type { Call } from '../../../../extension/command.ts';
import { decode } from '../../../../kernel/call/inputs.ts';
import { isGiven, needed } from '../../../../kernel/confirmation/confirmation.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Inheritance } from './levels.ts';

export function counted(bound: Call, inheritance: Inheritance): Call {
    return (machine) => {
        const call = bound(machine);
        return {
            meta: call.meta,
            invoke: async (context, raw, each) => {
                try {
                    return await call.invoke(context, raw, each);
                } catch (error) {
                    const failure = held(error);
                    if (failure?.mode !== needed || isGiven(context)) {
                        throw error;
                    }
                    const meta = call.meta();
                    const input = decode(meta.inputs, meta.declared, raw);
                    const all = input.all === 'true';
                    if (typeof input.name !== 'string') {
                        throw error;
                    }
                    const { name } = input;
                    const scope = all
                        ? 'all'
                        : input['with-machines'] === 'true'
                          ? 'with'
                          : undefined;
                    const summary = await inheritance.serial(
                        async () => await inheritance.question(context, machine, name, scope),
                    );
                    throw needed.of(summary ?? failure.subject);
                }
            },
        };
    };
}
