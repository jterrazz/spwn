import { fileURLToPath } from 'node:url';

import {
    declaredRules,
    judgedProgram,
    notAPlace,
    readsThough,
    unplanned,
} from '../__setup__/declared/catalogue.ts';
import { commandsIn, declaredIn, extensionsIn } from '../__setup__/declared/declared.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));

// value: the time every contract of the tree is loaded and judged, in milliseconds: about five hundred times its
// measure, 35 ms on domekitchen-linux at load 1 (2026-12-03), since the first import of a contract loads its zone.
const loadingTheContracts = 20_000;

// value: the commands whose call no `contract/` declares, each with whether it is far and how many inputs it takes:
// the specimen's one call, declared in its root file (`packages/extensions/machines/example/extension.ts`), local and taking nothing, so
// no rule of the declarations has anything to judge of it. Another one is a call the rules never read.
const declaredBeside = [['example.read', false, 0]];

describe('contracts', () => {
    test(
        'no rule of the declarations refuses the calls the contracts of the tree declare',
        async () => {
            // Given - every call the contracts declare, and the reasons the rules let stand
            const calls = await declaredIn(root);

            // Then - the contracts were read, and no rule says anything of them
            expect(
                calls.some((one) => one.name === 'machines.delete' && one.mark === 'plans'),
            ).toBe(true);
            expect(
                judgedProgram(declaredRules, { calls, notAPlace, readsThough, unplanned }),
            ).toStrictEqual({});
        },
        loadingTheContracts,
    );

    test(
        'the calls of every zone are read, and every command an extension carries is read with the call it commands',
        async () => {
            // Given - every call the contracts declare, and every command the extensions of the tree carry
            const calls = await declaredIn(root);
            const extensions = await extensionsIn(root);
            const commanded = extensions.flatMap((one) => commandsIn(one));
            const read = new Map(calls.map((one) => [one.name, one]));

            // Then - each zone gives its calls, the extensions' commands are found, and each is its call's
            const zones = new Set(calls.map((one) => one.at.split('/', 2).join('/')));
            expect([...zones].toSorted((one, other) => one.localeCompare(other))).toStrictEqual([
                'packages/core',
                'packages/extensions',
                'packages/primitives',
            ]);
            expect(
                ['machines.delete', 'storage.erase', 'library.edit'].filter(
                    (name) => !read.has(name),
                ),
            ).toStrictEqual([]);
            expect(commanded.map((one) => one.call)).toContain('storage.free');
            expect(
                commanded
                    .filter(
                        (one) => read.has(one.call) && one.far && read.get(one.call)?.far !== true,
                    )
                    .map((one) => one.call),
            ).toStrictEqual([]);
            expect(
                commanded
                    .filter((one) => !read.has(one.call))
                    .map((one) => [one.call, one.far, one.inputs.length]),
            ).toStrictEqual(declaredBeside);
        },
        loadingTheContracts,
    );
});
