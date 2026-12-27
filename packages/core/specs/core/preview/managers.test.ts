import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { file, pressing, preview } from './__setup__/pressing.ts';

afterEach(settled);

const brings = (manager: string): string =>
    `kind: plugin\nsummary: 'Its manager.'\napp:\n    install:\n        script:\n            - run: 'echo ${manager}'\n              installed-if: { path: '~/.local/bin/${manager}' }\nmanager:\n    keys: [${manager}]\n`;

const tooled = (manager: string, requires = 'requires: [manager]\n'): string =>
    `kind: plugin\nsummary: 'A tool of a manager.'\n${requires}app:\n    install:\n        ${manager}: tooled\n`;

const none = 'it is not on the machine, and no plugin of the Library brings it';

const named = (manager: string): string =>
    `it is not on the machine: add \`manager\` to \`plugins:\`, or name ${manager} under \`managers.prefer\``;

// value: what the refusal of a preview says of the manager.
async function refusal(on: Awaited<ReturnType<typeof pressing>>['on']): Promise<string> {
    const said = await preview(on)
        .then(() => '')
        .catch(String);
    return said.split('plugins.no-manager: ').at(-1) ?? '';
}

describe('managers', () => {
    afterEach(released);

    // invariant: a plan refused for want of a manager says what to add to the file, or that nothing can be: it never asks
    // a manager that will not be there for its list, and never blames that list.
    test.each(
        ['bun', 'mise', 'uv'].flatMap((manager) => [
            { brought: true, filed: '[tooled]', manager, says: named(manager), state: 'to add' },
            { brought: false, filed: '[tooled]', manager, says: none, state: 'nothing brings' },
            {
                brought: false,
                filed: `[tooled]\nmanagers: { prefer: [${manager}] }`,
                manager,
                says: none,
                state: 'preferred, which nothing brings',
            },
            {
                brought: false,
                filed: `[{ name: tooled, via: ${manager} }]`,
                manager,
                says: none,
                state: 'pinned, which nothing brings',
            },
        ]),
    )('a file that needs $manager, $state, is refused by it', async (given) => {
        // Given - a file that names a tool of that manager, and a Library with or without what brings it
        const { on, shelf } = await pressing();
        shelf.plugin.set('tooled', tooled(given.manager, ''));
        if (given.brought) {
            shelf.plugin.set('manager', brings(given.manager));
        }
        const body = `image: '@studio/ubuntu-24.04'\nplugins: ${given.filed}\n`;
        lay(join(on.project, file), body);

        // When - it is previewed
        const said = await refusal(on);

        // Then - the refusal says the one thing that settles it
        expect(said).toBe(`tooled on linux: ${given.manager}: ${given.says}`);
    });

    // invariant: a preview asks nothing of a manager that a blank guest has no answer for: one question outside its
    // table, and no plan could be covered, so no machine could be made in one press.
    test.each([
        {
            manager: 'bun',
            more: ['link bun in ~/.local/bin for manager, where a shell finds it'],
            said: 'Bun',
        },
        { manager: 'mise', more: [], said: 'mise' },
        { manager: 'uv', more: [], said: 'uv' },
    ])(
        'a file whose plugin installs by $manager is previewed whole, and its plan can be covered',
        async ({ manager, more, said: name }) => {
            // Given - a file that names a tool of that manager, and the plugin that brings the manager
            const { on, shelf } = await pressing();
            shelf.plugin.set('manager', brings(manager));
            shelf.plugin.set('tooled', tooled(manager));
            lay(join(on.project, file), "image: '@studio/ubuntu-24.04'\nplugins: [tooled]\n");

            // When - it is previewed
            const said = await preview(on);

            // Then - each step is shown in plain words, and only the version and what the image holds are left to the guest
            expect(said.coverable).toBe(true);
            expect(said.steps.map((one) => one.does.split('\n')[0])).toStrictEqual([
                'run the install script of manager:',
                `install tooled with ${manager} for tooled, checked once ${name} is installed`,
                ...more,
            ]);
            expect(said.unknown.map((one) => one.kind)).toStrictEqual(['chosen', 'held']);
        },
    );
});
