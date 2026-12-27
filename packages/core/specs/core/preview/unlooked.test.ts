import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { covered, create, file, pressing, preview } from './__setup__/pressing.ts';

afterEach(settled);

const brings =
    "kind: plugin\nsummary: 'Its manager.'\napp:\n    install:\n        script:\n            - run: 'echo mise'\n              installed-if: { path: '~/.local/bin/mise' }\nmanager:\n    keys: [mise]\n";
const linked =
    "kind: plugin\nsummary: 'A tool of mise.'\nprovides: [linked]\nrequires: [manager]\napp:\n    install:\n        mise: linked\n";
const elsewhere = '\n%% not looked in .local/bin\n';

// value: a machine just made from a preview of a tool of mise, whose zsh says that of its path, held to that preview.
async function pressed(looks: string, edited = linked) {
    const { guest, on, shelf } = await pressing();
    shelf.plugin.set('manager', brings);
    shelf.plugin.set('linked', linked);
    lay(join(on.project, file), "image: '@studio/ubuntu-24.04'\nplugins: [linked]\n");
    guest.looks = looks;
    const { digest } = await preview(on);
    await create(on, digest);
    shelf.plugin.set('linked', edited);
    return await covered(on, digest);
}

// invariant: a preview is read with no account to ask, so what the terminal of the account does not find is said by the
// plan alone, and is no difference while the steps are the ones previewed.
describe('unlooked', () => {
    afterEach(released);

    test('a terminal that does not find the tool leaves the plan covered, and the plan says it', async () => {
        // Given - an account whose zsh does not look in ~/.local/bin

        // When - the plan of the machine is held to the preview it was made with
        const said = await pressed(elsewhere);

        // Then - it is covered, and says where the tool is
        expect(said).toMatchObject({ changes: [], covered: true });
        expect(said.plan.notices?.map((one) => one.says)).toStrictEqual([
            expect.stringContaining('Your terminal does not look in ~/.local/bin yet.'),
        ]);
    });

    test('with another plugin than the one previewed, it is one of the differences', async () => {
        // Given - a plugin that asks another tool once the machine is made

        // When - the plan is held to the preview
        const said = await pressed(elsewhere, linked.replace('mise: linked', 'mise: other'));

        // Then - the sentence is said among them
        expect(said.covered).toBe(false);
        expect(said.changes.map((one) => one.kind)).toContain('notice');
    });
});
