import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { moving } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import type { Prepared } from '../../../../../extension/key.ts';
import { isWithheld } from '../../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { compose } from '../../../composition.ts';
import { machineOf, projectOf, words } from './proofs.ts';
import { repository } from './repository.ts';
import { Held } from './root.adapter.ts';

// value: a key of the proof that carries out its own update, as the key `plugins` does: by day it moves a tool as the
// user and a package as root, through the root it is handed; at night, with the word withheld, the package is left and said, unless told to keep it
// (`stubborn`), which a key that breaks the night's rule would do.
export function updating(stubborn = false, moved?: () => void): ReturnType<typeof defineKey> {
    const key = defineKey({
        name: 'apps',
        wanted: wire.text(),
        items: (wanted: string) => [wanted],
        prepare: async () => await Promise.resolve({ removes: [], steps: [] }),
    });
    return moving(key, async (context: Context, machine): Promise<Prepared> => {
        const night = isWithheld(context) && !stubborn;
        const steps = [
            writes('move the tool', ['move', 'tool']),
            ...(night ? [] : [writes('move the package', ['move', 'package']).asRoot()]),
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
                moved?.();
                return [done, undefined];
            },
            removes: [],
            steps,
            ...(night ? { notices: ['the package is behind, and needs you by day'] } : {}),
        });
    });
}

// value: a machine that follows a file of the text given, at the hour given, none for no `--nightly`, and the brick.
export async function following(
    text: string,
    hour: string | undefined,
    stubborn = false,
    shared = false,
): Promise<{
    readonly part: Extension;
    readonly dev: Machine;
    readonly held: Held;
    readonly followed: string;
}> {
    const project = await projectOf({ Machinefile: text });
    const held = new Held();
    const part = compose(
        project.files,
        [words, updating(stubborn)],
        held.port,
        shared ? repository(text) : undefined,
    );
    const dev = machineOf('dev', part);
    const flags = hour === undefined ? [] : ['--nightly', hour];
    const [, followed] = await dev.command(
        'machinefile',
        'follow',
        '--on',
        'dev',
        shared ? '@studio/dev' : 'Machinefile',
        ...flags,
    );
    return { dev, followed, held, part };
}
