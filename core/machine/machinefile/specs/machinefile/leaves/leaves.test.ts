import { settled } from '@spwn/test/double';

import { remember } from '../../../../../extension/bind.ts';
import { byLeaf } from '../../../../../extension/filed.ts';
import { defineKey } from '../../../../../extension/key.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { compose, declared } from '../../../composition.ts';
import { follows } from '../../../contract/documents.ts';
import { fails, machineOf, projectOf } from '../__setup__/proofs.ts';

async function refusal(read: () => Promise<unknown>): Promise<string> {
    try {
        await read();
        return '';
    } catch (error) {
        return fails(error);
    }
}

describe('leaves', () => {
    afterEach(settled);

    // invariant: a key read by its leaves that two files give, neither extending the other, is merged by its leaves, as
    // `managers` from a side and an image layer is; only a leaf they give differently refuses the chain.
    test('a key read by its leaves from two parents neither extends merges by its leaves, and a leaf given twice differently refuses', async () => {
        // Given - two layers, each writing a leaf of `policy`, one writing `order` differently, and the files over them
        const project = await projectOf({
            'side.yaml': 'policy: { order: [a, b] }\n',
            'image.yaml': 'policy: { denied: [c] }\n',
            'other.yaml': 'policy: { order: [z] }\n',
            'role.yaml': 'extends: [side.yaml, image.yaml]\n',
            'clash.yaml': 'extends: [side.yaml, other.yaml]\n',
        });
        const machine = machineOf('dev', compose(project.files, [], undefined));
        await remember(background(), machine, follows, { file: 'role.yaml' });
        const reading = declared(project.files, async () => await Promise.resolve(machine));

        // When - `policy` is read by its leaves on a machine following the role, and the clash is resolved
        const [, merged] = await reading(background(), 'dev', 'policy', true);
        const whole = await refusal(async () => await reading(background(), 'dev', 'policy'));
        const clashed = await refusal(async () => {
            await remember(background(), machine, follows, { file: 'clash.yaml' });
            await reading(background(), 'dev', 'policy', true);
        });

        // Then - the leaves are merged, a leaf given differently refuses by both files, and read whole it refuses
        expect(merged).toBe('{"denied":["c"],"order":["a","b"]}');
        expect(clashed).toBe(
            'machinefile.bad-extends: side.yaml and other.yaml give policy.order differently, and neither extends the other',
        );
        expect(whole).toBe(
            'machinefile.bad-extends: side.yaml and image.yaml give policy differently, and neither extends the other',
        );
    });

    // invariant: `explain` of a leaf of a key read by its leaves names the file that gave that leaf, a base included,
    // and not the nearest file that wrote another leaf.
    test('explain names the file that gave an inherited leaf of a key read by its leaves', async () => {
        // Given - a base writing two leaves of `policy`, an heir rewriting one, and the key read by its leaves
        const project = await projectOf({
            'base.yaml': 'policy: { order: [a, b], denied: [c] }\n',
            'heir.yaml': 'extends: base.yaml\npolicy: { order: [b] }\n',
        });
        const policy = byLeaf(
            defineKey({
                name: 'policy',
                plan: async () => await Promise.resolve([]),
                wanted: wire.any(),
            }),
        );
        const dev = machineOf('dev', compose(project.files, [policy], undefined));

        // When - each leaf is explained
        const told = [];
        for (const leaf of ['policy.order', 'policy.denied']) {
            const [exit, answered] = await dev.command(
                'machinefile',
                'explain',
                '--on',
                'dev',
                leaf,
                '--file',
                'heir.yaml',
            );
            told.push([exit, /"from":"(?<from>[^"]*)"/u.exec(answered)?.groups?.from]);
        }

        // Then - the rewritten leaf is the heir's, the inherited one the base's
        expect(told).toStrictEqual([
            [0, 'heir.yaml'],
            [0, 'base.yaml'],
        ]);
    });

    // invariant: of two parents over one base, a leaf one parent rewrites wins over the base's that the other parent
    // inherits, since a file that extends another gives a leaf over it; `explain` names the rewriting parent.
    test('a leaf one parent rewrites wins over the base leaf the other parent inherits, and explain names the rewriter', async () => {
        // Given - a base of two leaves of `policy`, a side layer rewriting one, an image layer rewriting the other
        const project = await projectOf({
            'base.yaml': 'policy: { order: [a], denied: [x] }\n',
            'side.yaml': 'extends: base.yaml\npolicy: { order: [b] }\n',
            'image.yaml': 'extends: base.yaml\npolicy: { denied: [y] }\n',
            'role.yaml': 'extends: [side.yaml, image.yaml]\n',
        });
        const policy = byLeaf(
            defineKey({
                name: 'policy',
                plan: async () => await Promise.resolve([]),
                wanted: wire.any(),
            }),
        );
        const machine = machineOf('dev', compose(project.files, [policy], undefined));
        await remember(background(), machine, follows, { file: 'role.yaml' });
        const reading = declared(project.files, async () => await Promise.resolve(machine));

        // When - `policy` is read by its leaves on the role, and each leaf is explained
        const [, merged] = await reading(background(), 'dev', 'policy', true);
        const told = [];
        for (const leaf of ['policy.order', 'policy.denied']) {
            const [exit, answered] = await machine.command(
                'machinefile',
                'explain',
                '--on',
                'dev',
                leaf,
                '--file',
                'role.yaml',
            );
            told.push([exit, /"from":"(?<from>[^"]*)"/u.exec(answered)?.groups?.from]);
        }

        // Then - each leaf is the rewriting parent's, and explain names it
        expect(merged).toBe('{"denied":["y"],"order":["b"]}');
        expect(told).toStrictEqual([
            [0, 'side.yaml'],
            [0, 'image.yaml'],
        ]);
    });
});
