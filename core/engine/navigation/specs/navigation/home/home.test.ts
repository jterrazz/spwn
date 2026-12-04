import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { document } from '../../../../../kernel/page/page.ts';
import type { Document } from '../../../../../kernel/page/page.ts';
import { compose } from '../../../composition.ts';
import { asked, these } from '../__setup__/given.ts';

async function said(): Promise<Document> {
    return await Promise.resolve(document({ says: 'read' }));
}

async function across(): Promise<Document> {
    return await Promise.resolve(document({ says: 'every machine' }));
}

// value: what the engine hands the tree, given out of its order: the core's Overview read over every machine and on
// one, the core's Machinefile read on one, two extensions of the Machine space, one of which is off on `off`, and an
// extension of a space beta 1.0 does not draw.
function owned(): Parameters<typeof compose>[0] {
    return {
        machines: these('dev', 'off'),
        pages: [
            {
                icon: 'sun',
                id: 'rest',
                on: async (_context: Context, machine: string) =>
                    await Promise.resolve(machine !== 'off'),
                order: 2,
                read: said,
                space: 'machine',
                title: 'Rest',
            },
            { every: across, icon: 'grid', id: 'overview', order: 1, read: said, title: 'Overview' },
            { icon: 'checklist', id: 'machinefile', order: 2, read: said, title: 'Machinefile' },
            { icon: 'pulse', id: 'load', order: 1, read: said, space: 'machine', title: 'Load' },
            { icon: 'agent', id: 'crew', order: 1, read: said, space: 'agent', title: 'Crew' },
        ],
    };
}

type Placed = {
    readonly back: { readonly label: string; readonly page: string };
    readonly entry: { readonly page: string };
    readonly groups: readonly {
        readonly entries: readonly { readonly label: string; readonly mark: string; readonly page: string }[];
        readonly title?: string;
    }[];
};

async function places(): Promise<readonly Placed[]> {
    const [tree, error] = await asked(compose(owned()), 'navigation.read', '');
    expect(error).toBeUndefined();
    const read = JSON.parse(tree) as { readonly places: readonly Placed[] };
    return read.places;
}

describe('home', () => {
    test("a machine's tree is drawn as the demo draws it: Home and its own pages, then its extensions under their title", async () => {
        // Given - the tree of two machines, an extension off on the second
        const [dev, off] = await places();

        // Then - back to every machine; Home first, then the core's pages read on it, never the core's page of every
        // machine; then the Machine space's pages on there, by their order, under "Its extensions"
        expect(dev?.back).toStrictEqual({ label: 'All machines', page: 'machine/overview' });
        expect(
            dev?.groups.map((group) => [
                group.title,
                group.entries.map((entry) => [entry.label, entry.mark, entry.page]),
            ]),
        ).toStrictEqual([
            [
                undefined,
                [
                    ['Home', 'grid', 'machine/dev'],
                    ['Machinefile', 'checklist', 'machine/dev/machinefile'],
                ],
            ],
            [
                'Its extensions',
                [
                    ['Load', 'pulse', 'machine/dev/load'],
                    ['Rest', 'sun', 'machine/dev/rest'],
                ],
            ],
        ]);
        expect(off?.groups.at(-1)?.entries.map((entry) => entry.label)).toStrictEqual(['Load']);
    });

    test('a machine where no extension is on has no group of extensions, and its Home still opens its place', async () => {
        // Given - a machine with no page of the Machine space at all
        const [tree] = await asked(
            compose({ machines: these('bare'), pages: [] }),
            'navigation.read',
            '',
        );
        const read = JSON.parse(tree) as { readonly places: readonly Placed[] };

        // Then - one group, Home alone
        expect(read.places[0]?.groups).toStrictEqual([
            { entries: [{ label: 'Home', mark: 'grid', nested: false, page: 'machine/bare' }] },
        ]);
    });
});
