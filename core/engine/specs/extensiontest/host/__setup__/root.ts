import type { Extension } from '../../../../../extension/extension.ts';
import type { Machine as Handle } from '../../../../../extension/machine.ts';
import { notGranted, plan, root as rooted } from '../../../../host/host.ts';
import { createRoot } from '../../../../system/composition.ts';
import type { Admin, RootPort } from '../../../../system/contract/root.ts';
import { kernel, shut } from './home.ts';

const hosts = createRoot(kernel);

function worded(command: Admin['command']): string {
    return [command.program, ...(command.args ?? [])].join(' ');
}

// value: the one port of root of a machine, which gives its rights, and writes on the machine's line each step it is
// asked (`asked: `), each command it runs as root (`root: `) and its end (`ended`); a command answers the exit it is
// told. As a host's port, it holds one plan at a time: a plan asked while another holds is refused, where a host's would
// wait for it forever.
export function admitting(line: string[], exit: number): RootPort {
    let holding = false;
    return {
        authorize: async (_context, steps) => {
            if (holding) {
                throw new Error(
                    "a plan asked while another holds root: a host's port waits for it to end",
                );
            }
            holding = true;
            for (const step of steps) {
                line.push(`asked: ${worded(step.command)}`);
            }
            return await Promise.resolve({
                end: async () => {
                    holding = false;
                    line.push('ended');
                    await Promise.resolve();
                },
                run: async (_run, command) => {
                    line.push(`root: ${worded(command)}`);
                    return await Promise.resolve({ errors: '', exit, output: '' });
                },
            });
        },
    };
}

// value: a handle that reaches root alone, through the port the machine was told, or the one a host has while no face
// draws its question, which refuses every plan; so the scope the core puts on it is the one that checks the plan.
export function reaching(base: Handle, of: Extension, port: RootPort | undefined): Handle {
    return {
        ...shut(base.name(), base),
        root: async (context, name) => {
            const declared = plan(of, name);
            if (declared === undefined) {
                throw notGranted.of(`${of.name}: the admin plan ${name}`);
            }
            return await rooted(context, port ?? hosts.host(''), declared);
        },
    };
}
