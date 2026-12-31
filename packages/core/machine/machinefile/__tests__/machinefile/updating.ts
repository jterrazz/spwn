import type { Machine } from '../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { moving } from '../../../../extension/filed.ts';
import { defineKey } from '../../../../extension/key.ts';
import type { Prepared } from '../../../../extension/key.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { writes } from '../../../../kernel/step/step.ts';
import { compose } from '../../composition.ts';
import { machineOf, projectOf, words } from './proofs.ts';
import { Held } from './root.adapter.ts';

// value: a key of the proof that carries out its own update, as the key `plugins` does: it moves a tool as the user and
// a package as root, through the root it is handed.
function updating(): ReturnType<typeof defineKey> {
    const key = defineKey({
        name: 'apps',
        wanted: wire.text(),
        items: (wanted: string) => [wanted],
        prepare: async () => await Promise.resolve({ removes: [], steps: [] }),
    });
    return moving(key, async (_context, machine): Promise<Prepared> => {
        const steps = [
            writes('move the tool', ['move', 'tool']),
            writes('move the package', ['move', 'package']).asRoot(),
        ];
        return await Promise.resolve({
            carry: async (carrying, root) => {
                const done = [];
                for (const step of steps) {
                    const ran = step.root()
                        ? await root(carrying, step)
                        : await machine.run(carrying, ...step.run());
                    done.push({ does: step.does(), output: ran.output });
                }
                return [done, undefined];
            },
            removes: [],
            steps,
        });
    });
}

// value: a machine that follows a file of the text given, and the root its steps are handed.
export async function following(text: string): Promise<{
    readonly dev: Machine;
    readonly held: Held;
}> {
    const project = await projectOf({ Machinefile: text });
    const held = new Held();
    const dev = machineOf('dev', compose(project.files, [words, updating()], held.port));
    await dev.command('machinefile', 'follow', '--on', 'dev', 'Machinefile');
    return { dev, held };
}
