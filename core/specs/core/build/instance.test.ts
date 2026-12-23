import { settled } from '@spwn/test/double';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { lay } from '../__setup__/laid.ts';
import { debian, shelving } from '../__setup__/library.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { choosing } from '../__setup__/uses.ts';

// value: the image of a registry the Library's image of the proofs starts from, held to its digest.
const base = `ghcr.io/cirruslabs/ubuntu@sha256:${'2'.repeat(64)}`;

// value: the Machinefile of the proofs, as the owner's tree writes one (K7): the image it is made from, by its
// Library name, and the size it starts with.
const sized = "image: '@studio/ubuntu-24.04'\nsize: { cpus: 4, memory: 8G, disk: 40G }\n";

// value: the composed core over a registry's image, its Library holding the image `@studio/ubuntu-24.04`, built
// here by `images update`, so a machine can be made from it; its guests take a resize.
async function imaged(world: Parameters<typeof fleet>[1] = {}): Promise<Fleet> {
    const on = await fleet([{ name: 'ubuntu', recorded: false, running: false, whole: true }], {
        besides: shelving(
            new Map([
                [
                    '@studio/ubuntu-24.04',
                    `kind: image\nsummary: 'Ubuntu 24.04.'\nfrom: ${base}\ncooked: []\n`,
                ],
            ]),
        ),
        guests: { ...debian([]), resizes: true },
        ...world,
    });
    await on.run('images', 'update', 'ubuntu-24.04');
    return on;
}

// value: the runs of the engine's `tart` that make the machine named or set its size, in order.
function tart(on: Fleet, machine: string): readonly string[] {
    return on.asked
        .map((run) => run.slice(run.findIndex((word) => word === 'clone' || word === 'set')))
        .filter((run) => (run[0] === 'clone' || run[0] === 'set') && run.includes(machine))
        .map((run) => run.join(' '));
}

afterEach(settled);

describe('instance', () => {
    afterEach(released);

    // invariant: `image:` and `size:` are keys the composed program owns (K7): a file that holds them is planned on the
    // machine made from it with no step and no key refused, and a key nothing owns still is refused.
    test('a Machinefile with image and size plans no step on its machine, and a key nothing owns is still refused', async () => {
        // Given - the composed core, a machine made from the file, and a file that holds `tags` beside them
        const on = await imaged();
        lay(join(on.project, 'machines/dev.yaml'), sized);
        lay(join(on.project, 'machines/stray.yaml'), `${sized}tags: [dev]\n`);
        const [made] = await on.run('machines', 'create', 'dev', '--from', 'machines/dev.yaml');

        // When - the file dev follows is planned, then the other
        const [exit, plan, told] = await on.run('machinefile', 'plan', '--on', 'dev');
        const stray = await on.run('machinefile', 'plan', '--on', 'dev', 'machines/stray.yaml');

        // Then - the file plans nothing and refuses no key, and the stray key is refused as unowned
        expect([made, exit, told, plan.includes('"steps":[]')]).toStrictEqual([0, 0, '', true]);
        expect(plan).toContain('"file":"machines/dev.yaml"');
        expect(stray).toStrictEqual([2, '', 'machinefile.unknown-key: tags']);
    });

    // invariant: a machine made `--from` a Machinefile through the composed program is an instance of it (I1): made
    // from the image the file names, at the file's size, a flag typed winning over its default alone, and following
    // the file once made, with no hour of nightly update and nothing applied.
    test('machines create --from makes the machine from the image and size of the file, a typed --memory wins, and the machine follows the file', async () => {
        // Given - the composed core, and a project file naming the image and a size
        const on = await imaged();
        lay(join(on.project, 'machines/dev.yaml'), sized);

        // When - dev is made from it, then web with a memory typed, and what dev follows is listed
        const dev = await on.run('machines', 'create', 'dev', '--from', 'machines/dev.yaml');
        const web = await on.run(
            'machines',
            'create',
            'web',
            '--from',
            'machines/dev.yaml',
            '--memory',
            '16G',
        );
        const [, followed] = await on.run('machinefile', 'list', '--on', 'dev');

        // Then - both are clones of the image at the size of the file, web's memory the typed one, and dev follows it
        expect([dev, web]).toStrictEqual([
            [0, '{"id":"dev","name":"dev","state":"stopped","system":"linux"}', ''],
            [0, '{"id":"web","name":"web","state":"stopped","system":"linux"}', ''],
        ]);
        expect(tart(on, 'dev')).toStrictEqual([
            'clone ubuntu-24.04 dev',
            'set dev --random-mac',
            'set dev --cpu 4 --memory 8192 --disk-size 40',
        ]);
        expect(tart(on, 'web').at(-1)).toBe('set web --cpu 4 --memory 16384 --disk-size 40');
        expect(followed).toBe(
            '{"machine":"dev","files":[{"file":"machines/dev.yaml","source":"project","matches":true,"rows":[],"verdict":{"differ":0,"says":"No observations","unread":0}}]}',
        );
    });

    // invariant: a file a machine could not be made from, or could not follow, makes nothing through the composed
    // program, each refused by a failure `machines create` declares: a memory that is no size, a size with a stray
    // key, a key nothing owns, a file the project does not hold.
    test.each([
        ['a memory that is no size', 'size: { memory: lots }\n', 'machine.bad-size: lots'],
        [
            'a size with a stray key',
            'size: { cpus: 4, ram: 8G }\n',
            'machine.bad-machinefile: machines/bad.yaml: machinefile.key-refused: size: machine.bad-size: size.ram',
        ],
        [
            'a key nothing owns',
            'tags: [dev]\n',
            'machine.bad-machinefile: machines/bad.yaml: machinefile.unknown-key: tags',
        ],
        [
            'no file at all',
            undefined,
            'machine.bad-machinefile: machines/bad.yaml: machinefile.no-file: machines/bad.yaml',
        ],
    ])('machines create --from a file with %s makes nothing', async (_with, rest, says) => {
        // Given - the composed core, and a project file naming the image, then that
        const on = await imaged();
        if (rest !== undefined) {
            lay(join(on.project, 'machines/bad.yaml'), `image: '@studio/ubuntu-24.04'\n${rest}`);
        }

        // When - a machine is made from it
        const [exit, said, told] = await on.run(
            'machines',
            'create',
            'bad',
            '--from',
            'machines/bad.yaml',
        );
        const [, listed] = await on.run('machines', 'list');

        // Then - refused by a declared failure, and no guest was cloned nor any machine listed
        expect([exit, said, told.startsWith(says)]).toStrictEqual([2, '', true]);
        expect([tart(on, 'bad'), listed]).toStrictEqual([[], '{"machines":[]}']);
    });

    test('a machine made under a name another had is no longer taken for the one renamed', async () => {
        // Given - a home that keeps a rename no choice could follow
        const { home, kept } = await choosing();
        const renamed = join(kept, '..', 'renamed.json');
        writeFileSync(renamed, '{"dev":"forge"}\n', { mode: 0o600 });
        const on = await imaged({ world: { home } });
        lay(join(on.project, 'machines/dev.yaml'), sized);

        // When - a machine is made under the old name
        const [made, , told] = await on.run(
            'machines',
            'create',
            'dev',
            '--from',
            'machines/dev.yaml',
        );

        // Then - the rename is kept no more, and the terminal that chose the old dev follows it
        expect([made, told, readFileSync(renamed, 'utf8')]).toStrictEqual([0, '', '{}\n']);
        expect(readFileSync(kept, 'utf8')).toContain('"machine":"forge"');
    });
});
