import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { document } from '../../../../../kernel/page/page.ts';
import type { Document } from '../../../../../kernel/page/page.ts';
import { asked, these } from '../../../__tests__/navigation/given.ts';
import { compose } from '../../../composition.ts';
import type { Given } from '../../../composition.ts';

async function said(): Promise<Document> {
    return await Promise.resolve(document({ says: 'read' }));
}

async function across(
    _context: Context,
    machines: readonly string[],
    scope: string,
): Promise<Document> {
    return await Promise.resolve(document({ says: `${scope} ${machines.join(',')}` }));
}

// value: what the engine of beta 1.0 hands the tree: the core's Overview read over every machine, the Library and the
// Journal listed under no title, an extension read over every machine, two read one machine at a time, one of which
// is off on a machine, and an extension of a machine that is no page of a machine at all.
function owned(): Given {
    return {
        machines: these('dev', 'off'),
        pages: [
            {
                every: across,
                icon: 'grid',
                id: 'overview',
                order: 1,
                read: said,
                title: 'Overview',
            },
            { group: '', icon: 'shapes', id: 'library', order: 2, title: 'Library', whole: said },
            {
                group: '',
                icon: 'checklist',
                id: 'journal',
                order: 3,
                title: 'Journal',
                whole: said,
            },
            {
                every: across,
                icon: 'pulse',
                id: 'activity',
                order: 1,
                read: said,
                space: 'machine',
                title: 'Activity',
            },
            {
                icon: 'database',
                id: 'storage',
                order: 2,
                read: said,
                space: 'machine',
                title: 'Storage',
            },
            {
                icon: 'server',
                id: 'servers',
                on: async (_context: Context, machine: string) =>
                    await Promise.resolve(machine !== 'off'),
                order: 7,
                read: said,
                space: 'machine',
                title: 'Servers',
            },
        ],
    };
}

function machineTree(answer: string): string {
    const read: unknown = JSON.parse(answer);
    return JSON.stringify(
        typeof read === 'object' && read !== null ? Reflect.get(read, 'machine') : undefined,
    );
}

const opening =
    '{"entries":[{"label":"Overview","mark":"grid","nested":false,"page":"machine/overview"},{"label":"Library","mark":"shapes","nested":false,"page":"machine/library"},{"label":"Journal","mark":"checklist","nested":false,"page":"machine/journal"}]}';
const extensions =
    '{"entries":[{"label":"Activity","mark":"pulse","nested":false,"page":"machine/activity"},{"label":"Storage","mark":"database","nested":false,"page":"machine/storage"},{"label":"Servers","mark":"server","nested":false,"page":"machine/servers"}],"title":"Extensions"}';

describe('extensions', () => {
    test('the Machine tree opens on the core pages and lists every living extension of the space, each once', async () => {
        // Given - the core's Overview, the Library and the Journal, and three extensions, two read one machine at a time
        const handlers = compose(owned());

        // When - the tree is read
        const [tree, error] = await asked(handlers, 'navigation.read', '');

        // Then - Overview, Library and Journal open it, untitled; Extensions lists the three, Servers included
        expect(error).toBeUndefined();
        expect(machineTree(tree)).toBe(
            `[${opening},{"entries":[{"label":"dev","mark":"blue","nested":true,"page":"machine/dev"},{"label":"off","mark":"purple","nested":true,"page":"machine/off"}],"title":"Machines"},${extensions}]`,
        );
    });

    test('an extension read one machine at a time is read over every machine as the machines where it is on', async () => {
        // Given - Servers, read one machine at a time and off on one machine
        const handlers = compose(owned());

        // When - its page of every machine is read
        const [read, error] = await asked(handlers, 'pages.read', '{"page":"machine/servers"}');

        // Then - one row per machine where it is on, each opening its own page there
        expect(error).toBeUndefined();
        expect(read).toBe(
            '{"document":{"blocks":[{"kind":"table","columns":["Machine"],"none":"No machine has Servers on.","rows":[[{"kind":"named","label":"dev","mark":"machine","nested":false,"opens":"machine/dev/servers"}]],"title":"Servers"}],"says":"Servers on every machine"},"kept":false,"state":"read"}',
        );
    });
});
