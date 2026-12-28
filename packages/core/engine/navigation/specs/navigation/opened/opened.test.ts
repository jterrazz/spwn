import { asked, opening, these } from '../../../__tests__/navigation/given.ts';
import { compose } from '../../../composition.ts';

async function reads(
    handlers: Parameters<typeof asked>[0],
    names: readonly string[],
): Promise<readonly (readonly [string, unknown])[]> {
    const read = [];
    for (const name of names) {
        read.push(await asked(handlers, 'pages.read', `{"page":"${name}"}`));
    }
    return read;
}

function said(what: string): readonly [string, unknown] {
    return [
        `{"document":{"blocks":[],"says":"opened ${what}"},"kept":false,"state":"read"}`,
        undefined,
    ];
}

const absent: readonly [string, unknown] = ['{"state":"absent"}', undefined];

describe('opened', () => {
    test('a list that opens a thing is read with the rest of a name longer than a page of a machine, and listed once', async () => {
        // Given - a list that opens a thing under its name, beside a list that opens none, and a machine there
        const handlers = compose(opening(these('dev')));

        // When - the list, things under it, a thing under the other list and names it never opens are read
        const [listed] = await asked(handlers, 'pages.list', '');
        const read = await reads(handlers, [
            'machine/shelf',
            'machine/shelf/yours/plugin/tools',
            'machine/shelf/@studio/pack/web tools',
            'machine/images/yours/plugin/tools',
            'machine/shelf/yours',
            'machine/shelf/yours/../x',
            'machine/shelf/yours//x',
        ]);

        // Then - each name past the list's is handed to it; the rest are absent, and the list is listed once
        expect({ listed, read }).toStrictEqual({
            listed: '{"pages":[{"page":"machine/shelf","title":"Shelf"},{"page":"machine/images","title":"Images"}]}',
            read: [
                said('nothing'),
                said('yours/plugin/tools'),
                said('@studio/pack/web tools'),
                absent,
                absent,
                absent,
                absent,
            ],
        });
    });
});
