import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { fails, machineOf, projectOf, words } from '../../../__tests__/machinefile/proofs.ts';
import { compose, forFleet } from '../../../composition.ts';
import { ownersOf } from '../../../internal/application/planning.ts';

const context = background();

async function refusal(read: () => Promise<unknown>): Promise<string> {
    try {
        await read();
        return '';
    } catch (error) {
        return fails(error);
    }
}

// value: what a create `--from` a file is handed of the brick over a project of the proofs, its one key `words`, and
// the machine `dev` its follow opens.
async function instancesOf(files: Readonly<Record<string, string>>): Promise<{
    readonly dev: ReturnType<typeof machineOf>;
    readonly instances: ReturnType<typeof forFleet>['instances'];
}> {
    const project = await projectOf(files);
    const dev = machineOf('dev', compose(project.files, [words], undefined));
    const { instances } = forFleet({
        keys: [words],
        library: undefined,
        open: async () => await Promise.resolve(dev),
        project: project.files,
        root: undefined,
    });
    return { dev, instances };
}

describe('instancing', () => {
    afterEach(settled);

    // invariant: the read a create `--from` makes before anything is made refuses a file the machine could not follow:
    // a key nothing owns, or a document its owner does not read, so no machine is made from it.
    test('a file with a key nothing owns, or a document its owner refuses, is refused before a machine is made', async () => {
        // Given - a file with a key nothing owns, and one whose `words` is no list
        const { instances } = await instancesOf({
            'stray.yaml': 'words: [hi]\ntags: [dev]\n',
            'wrong.yaml': 'words: 3\n',
        });

        // When - each is read as a create `--from` reads it
        const stray = await refusal(async () => await instances.resolved(context, 'stray.yaml'));
        const wrong = await refusal(async () => await instances.resolved(context, 'wrong.yaml'));

        // Then - the stray key and the refused document are said, by their key
        expect([stray, wrong.split(': ').slice(0, 2).join(': ')]).toStrictEqual([
            'machinefile.unknown-key: tags',
            'machinefile.key-refused: words',
        ]);
    });

    // invariant: a good file is read with its keys, and the machine once made follows it through the brick's own
    // follow, with no hour of nightly update set.
    test('a good file is read, then followed by the machine made, with no nightly hour', async () => {
        // Given - a file the machine can follow
        const { dev, instances } = await instancesOf({ 'good.yaml': 'words: [hi]\n' });

        // When - it is read, then followed by dev
        const declared = await instances.resolved(context, 'good.yaml');
        await instances.follow(context, 'dev', 'good.yaml');
        const [exit, listed] = await dev.command('machinefile', 'list', '--on', 'dev');

        // Then - its key was read, and dev follows it with no nightly hour
        expect([[...declared.keys()], exit, listed.includes('"nightly"')]).toStrictEqual([
            ['words'],
            0,
            false,
        ]);
        expect(listed).toContain('"file":"good.yaml","source":"project"');
    });

    // invariant: a create reads every key a preview and a plan own, the brick's own among them; a key given to the
    // brick with no document here fails this walk.
    test('every key the brick owns is one a machine is made from', async () => {
        // Given - a file for each key the brick owns, holding a document that key reads
        const documents: Readonly<Record<string, string>> = {
            'update-at': "'03:00'",
            words: '[hi]',
        };
        const { owned } = ownersOf([words]);
        const { instances } = await instancesOf(
            Object.fromEntries(
                owned.map((key) => [`${key}.yaml`, `${key}: ${documents[key] ?? ''}\n`]),
            ),
        );

        // When - each is read as a create `--from` reads it
        const read: (readonly [string, readonly string[]])[] = [];
        for (const key of owned) {
            const declared = await instances.resolved(context, `${key}.yaml`);
            read.push([key, [...declared.keys()]]);
        }

        // Then - each gave its key, and every document was asked for
        expect(read).toStrictEqual(owned.map((key) => [key, [key]]));
        expect(owned.toSorted()).toStrictEqual(Object.keys(documents).toSorted());
    });

    // invariant: the hour a file says is the one the machine made from it is updated at.
    test('a file that says its hour is followed at that hour by the machine made', async () => {
        // Given - a file that is updated at 03:00
        const { dev, instances } = await instancesOf({
            'night.yaml': "words: [hi]\nupdate-at: '03:00'\n",
        });

        // When - it is read, then followed by dev
        const declared = await instances.resolved(context, 'night.yaml');
        await instances.follow(context, 'dev', 'night.yaml');
        const [exit, listed] = await dev.command('machinefile', 'list', '--on', 'dev');

        // Then - its hour was read, and dev is updated at it
        expect([declared.get('update-at'), exit]).toStrictEqual(['"03:00"', 0]);
        expect(listed).toContain('"nightly":"03:00"');
    });
});
