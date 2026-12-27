import { settled } from '@spwn/test/double';
import { join } from 'node:path';

import { lay } from '../__setup__/laid.ts';
import { released } from '../__setup__/machines.ts';
import { covered, create, file, pressing, preview, written } from './__setup__/pressing.ts';
import type { Covered, Pressing } from './__setup__/pressing.ts';

afterEach(settled);

const home = '/home/me/.cache/spwn-next/apt\n';
const alive = 'Hit:1 http://ports.ubuntu.com/ubuntu-ports noble InRelease\n';
const err = 'Err:2 http://ppa.example/ubuntu noble InRelease\n';

// value: what the refresh of a plan prints of a source it passed over, then of one it asked, which did not answer.
const passedOver = `${home}${alive}${err}  Could not connect to 127.0.0.1:1 (127.0.0.1).\nOver:720 http://ppa.example\n`;
const old = `${home}${alive}${err}  Could not connect to ppa.example:80 (192.0.2.1), connection timed out\nSeen:259260 http://ppa.example/ubuntu noble\n`;

const notAsked =
    'http://ppa.example was not asked for its package lists on dev: it did not answer 12 minutes ago. It is asked again in 48 minutes, or now by `spwn-next plugins update --on dev`';
const aged =
    'the package list of http://ppa.example/ubuntu noble on dev is 3 days old: it could not be refreshed';

// value: a file that installs `tool` with apt and nothing else.
const alone = "image: '@studio/ubuntu-24.04'\nplugins: [tool]\n";

// value: the plan of a machine just made from a preview, held to it, whose refresh prints that; `edits` comes between.
// The file is `text`, else the one of the bench, whose script no guest here can run to its end.
async function pressed(
    lists: string,
    edits: (world: Pressing) => void = () => undefined,
    text = written,
): Promise<Pressing & { said: Covered }> {
    const world = await pressing();
    lay(join(world.on.project, file), text);
    world.guest.lists = lists;
    const { digest } = await preview(world.on);
    await create(world.on, digest);
    edits(world);
    return { ...world, said: await covered(world.on, digest) };
}

// value: the plugin tool given a line that runs nothing.
function annotated({ shelf }: Pressing): void {
    shelf.plugin.set('tool', `${shelf.plugin.get('tool') ?? ''}# a note\n`);
}

// invariant: one press does not stop because a source of packages is slow: on a machine it made and nothing touched
// since, whose plan is the one previewed, a silent source is said and is no difference. Any other difference, or a
// machine of another press, and it is one.
describe('silent', () => {
    afterEach(released);

    test.each([
        ['was not asked', passedOver, notAsked],
        ['did not answer, its list old', old, aged],
    ])(
        'a source that %s leaves the plan covered, and the plan and the apply name it',
        async (_how, lists, says) => {
            // Given - a machine just made with a preview, one source of which is silent
            const { on, said } = await pressed(lists, undefined, alone);

            // When - the plan is applied by its own digest
            const [exit, out, told] = await on.run(
                'machinefile',
                'apply',
                '--on',
                'dev',
                '--seen',
                said.plan.digest,
                '--yes',
            );

            // Then - it was covered with no difference, and both answers name the source
            expect(said).toMatchObject({ changes: [], covered: true, differences: [] });
            expect(said.plan.notices).toStrictEqual([{ key: 'plugins', says }]);
            expect([exit, told, out.includes(says)]).toStrictEqual([0, '', true]);
        },
    );

    test('a plan with another step is not covered, and the silent source is one of its differences', async () => {
        // Given - a machine just made with a preview, whose plugin then runs another script

        // When - its plan is held to the preview, one source silent
        const { said } = await pressed(passedOver, ({ shelf }) => {
            const setup = shelf.plugin.get('setup') ?? '';
            shelf.plugin.set('setup', setup.replace('setup.tgz -o', 'other.tgz -o'));
        });

        // Then - the step and the source are both named
        expect(said.covered).toBe(false);
        expect(said.changes.map((one) => one.kind)).toStrictEqual(['source', 'command', 'notice']);
        expect(said.differences.at(-1)).toContain(notAsked);
    });

    // invariant: a person who has to read the plan again is shown all it holds that the preview did not.
    test('a plan not covered for its sources alone names the silent source among its differences', async () => {
        // Given - a machine just made with a preview, one source silent, whose plugin gains a line that runs nothing

        // When - its plan is held to the preview
        const { said } = await pressed(passedOver, annotated, alone);

        // Then - its steps are the previewed ones, and both reasons are named
        expect(said.covered).toBe(false);
        expect(said.changes.map((one) => one.kind)).toStrictEqual(['source', 'notice']);
        expect(said.differences.at(-1)).toContain(notAsked);
    });

    test('on a machine no preview made, the silent source is said and is a difference', async () => {
        // Given - a machine made with no preview, one source of which is silent
        const { guest, on } = await pressing();
        guest.lists = passedOver;
        const { digest } = await preview(on);
        await create(on, '');

        // When - its plan is held to the preview all the same
        const said = await covered(on, digest);

        // Then - the plan names it, and it is one of the differences
        expect(said.plan.notices).toStrictEqual([{ key: 'plugins', says: notAsked }]);
        expect(said.changes.map((one) => one.kind)).toStrictEqual(['press', 'notice']);
        expect(said.covered).toBe(false);
    });
});
