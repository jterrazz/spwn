import type { Call } from '../../../../extension/command.ts';
import { decode } from '../../../../kernel/call/inputs.ts';
import { needed } from '../../../../kernel/confirmation/confirmation.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { afterRemoval } from '../domain/level.ts';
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
                    if (failure?.mode !== needed) {
                        throw error;
                    }
                    const meta = call.meta();
                    const input = decode(meta.inputs, meta.declared, raw);
                    const all = input.all === 'true';
                    if (
                        (!all && input['with-machines'] !== 'true') ||
                        typeof input.name !== 'string'
                    ) {
                        throw error;
                    }
                    const { name } = input;
                    const result = await inheritance.serial(
                        async () => await inheritance.read(context, name),
                    );
                    const [setting] = result.settings;
                    const total =
                        setting?.machines.filter(
                            (row) => afterRemoval(row, all, setting.all) !== row.resolved,
                        ).length ?? 0;
                    throw needed.of(`${total.toString()} machines affected. ${failure.subject}`);
                }
            },
        };
    };
}
