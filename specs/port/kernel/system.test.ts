import { createSystem } from '@spwn/core/engine/system';

import { integration } from '../kernel.specification.ts';
import { caseRoot, processOf } from './__setup__/emulated.ts';

// invariant: the system the engine runs on, composed over an emulated kernel, opens as a local system and loads no
// door: the addon is loaded by `process.dlopen` in the real kernel's door alone, so a run that never calls it never
// reached that file (the graph holds the other half, `specs/architecture/rules/repository.test.ts`).
describe('system', () => {
    test.each(['linux', 'darwin'] as const)(
        '%s: createSystem over the emulated kernel opens a local system, and no door is loaded',
        async (system) => {
            // Given - a machine of the system holding a home, its state folder not made yet, and every addon loaded counted
            const result = await integration.call(async (machines) => {
                const machine = machines[system];
                const home = `${caseRoot(system)}-home`;
                machine.lay(home, {}, { gid: 20, uid: 501, umask: 0o022 });
                const loaded: string[] = [];
                const native = process.dlopen.bind(process);
                process.dlopen = (_module, path) => {
                    loaded.push(path);
                };

                // When - the system is opened over the machine's process
                try {
                    const opened = await createSystem(processOf(machine)).opened(
                        `${home}/.local/state/spwn-next`,
                        home,
                    );
                    return ['local' in opened ? opened.local.uid : opened, loaded];
                } finally {
                    process.dlopen = native;
                }
            });

            // Then - it is a local system, as the machine's user, and no addon was loaded
            expect(result.value).toStrictEqual([501, []]);
        },
    );
});
