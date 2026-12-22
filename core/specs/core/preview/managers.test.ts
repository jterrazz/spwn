import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { file, pressing, preview } from './__setup__/pressing.ts';

afterEach(settled);

const brings = (manager: string): string =>
    `kind: plugin\nsummary: 'Its manager.'\napp:\n    install:\n        script:\n            - run: 'echo ${manager}'\n              installed-if: { path: '~/.local/bin/${manager}' }\nmanager:\n    keys: [${manager}]\n`;

const tooled = (manager: string): string =>
    `kind: plugin\nsummary: 'A tool of a manager.'\nrequires: [manager]\napp:\n    install:\n        ${manager}: tooled\n`;

describe('managers', () => {
    afterEach(released);

    // invariant: a preview asks nothing of a manager that a blank guest has no answer for: one question outside its
    // table, and no plan could be covered, so no machine could be made in one press.
    test.each(['bun', 'mise', 'uv'])(
        'a file whose plugin installs by %s is previewed whole, and its plan can be covered',
        async (manager) => {
            // Given - a file that names a tool of that manager, and the plugin that brings the manager
            const { on, shelf } = await pressing();
            shelf.plugin.set('manager', brings(manager));
            shelf.plugin.set('tooled', tooled(manager));
            lay(join(on.project, file), "image: '@studio/ubuntu-24.04'\nplugins: [tooled]\n");

            // When - it is previewed
            const said = await preview(on);

            // Then - both steps are shown, and only the version and what the image holds are left to the guest
            expect(said.coverable).toBe(true);
            expect(said.steps).toHaveLength(2);
            expect(said.unknown.map((one) => one.kind)).toStrictEqual(['chosen', 'held']);
        },
    );
});
