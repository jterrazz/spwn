import type { Command } from '../../../../../engine/system/contract/local.ts';
import type { RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Machine as Handle } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';

function words(command: Command): string {
    return [command.program, ...(command.args ?? [])].join(' ');
}

// value: root in a guest of the world, as `sudo -n` over the machine's own run gives it: each admin step of the plan
// authorized runs on the machine, and a command that is none of them, word for word, is refused.
export async function rootOf(_context: Context, machine: Handle): Promise<RootPort> {
    return await Promise.resolve({
        authorize: async (_asked, admin) =>
            await Promise.resolve({
                end: async () => {
                    await Promise.resolve();
                },
                run: async (context, command) => {
                    const line = words(command);
                    if (!admin.some((step) => words(step.command) === line)) {
                        throw new Error(`no step of the plan runs ${line} as root`);
                    }
                    const asked = [command.program, ...(command.args ?? [])];
                    const { input } = command;
                    const ran = await (input === undefined
                        ? machine.run(context, ...asked)
                        : machine.runGiven(context, input, ...asked));
                    return { errors: ran.errors ?? '', exit: ran.exit, output: ran.output };
                },
            }),
    });
}
