import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { CreateInput, NameInput } from '../../contract/inputs.ts';
import type { Machines } from './machines.ts';
import { hosting } from './shown.ts';

export async function creation(
    machines: Machines,
    context: Context,
    input: CreateInput,
): Promise<Plan> {
    const order = await machines.order(context, input);
    const plan = machines.host.previewCreate
        ? await hosting(order.name, machines.host.previewCreate(context, order))
        : {
              id: order.id,
              steps: [`Clone ${order.image} as ${order.id}`],
              writes: [`machine.machines/${order.id}`],
          };
    if (input.from === '') {
        return { steps: plan.steps, writes: plan.writes };
    }
    const { id } = plan;
    return {
        steps: [...plan.steps, `Follow ${input.from} on ${id}`],
        writes: [...plan.writes, `machinefile.follows/${id}`],
    };
}

export async function starting(
    machines: Machines,
    context: Context,
    input: NameInput,
): Promise<Plan> {
    const { name, id } = await machines.starting(context, input);
    if (machines.host.previewStart) {
        return await hosting(name, machines.host.previewStart(context, id));
    }
    return { steps: [`Start ${name} (${id})`], writes: [`machine.machines/${id}`] };
}
