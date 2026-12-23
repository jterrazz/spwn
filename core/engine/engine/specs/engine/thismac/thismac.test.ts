import { thisMac } from '../../../../../extension/machine.ts';
import type { Block, Document } from '../../../../../extension/page.ts';
import type { Need } from '../../../../findings/contract/findings.ts';
import { placed } from '../../../internal/application/placed.ts';
import type { Turnable } from '../../../internal/application/placed.ts';

// value: This Mac's place as its space folds it: its tiles, the machines it runs as cards, then its facts.
const here: Document = {
    actions: [],
    blocks: [
        {
            kind: 'tiles',
            tiles: [
                { line: '', reads: { figure: 'Online', kind: 'said', words: '' }, title: 'State' },
                { line: '1 running', reads: null, title: 'Machines' },
                { line: 'installed', reads: null, title: 'Memory' },
            ],
        },
        {
            cards: [{ label: 'dev', line: 'on This Mac', mark: 'blue', nested: true }],
            kind: 'cards',
            title: 'Machines on This Mac',
        },
        { facts: [], kind: 'facts', title: 'Facts' },
    ],
    says: 'Apple silicon · the engine runs here',
};

// value: a machine's place: its state as its first tile, then its facts.
const dev: Document = {
    actions: [],
    blocks: [
        { kind: 'tiles', tiles: [{ line: '', reads: null, title: 'State' }] },
        { facts: [], kind: 'facts', title: 'Facts' },
    ],
    says: 'dev · running',
};

const switchable: readonly Turnable[] = [
    { icon: 'key', line: 'Sign a machine in.', name: 'accounts', on: true, title: 'Accounts' },
];

const held: Need = {
    check: 'awake',
    cleared: false,
    from: thisMac,
    id: 'awake.held',
    machine: thisMac,
    repair: 'run `spwn-next awake off`',
    says: 'This Mac is kept awake',
    tone: 'warn',
    unread: false,
};

// value: the kinds of the blocks of a document and their titles, in their order: the structure the demo draws.
function shape(document: Document): string[] {
    return document.blocks.map((block) =>
        'title' in block && typeof block.title === 'string' && block.title !== ''
            ? `${block.kind}:${block.title}`
            : block.kind,
    );
}

function healthOf(document: Document): Extract<Block, { readonly kind: 'table' }> | undefined {
    return document.blocks.find(
        (block): block is Extract<Block, { readonly kind: 'table' }> =>
            block.kind === 'table' && block.title === 'Health',
    );
}

describe('thismac', () => {
    test('the home of This Mac is drawn as the demo draws it: its tiles and Needs you, the machines it runs, Health, its switches, Facts (D3, amendment 158 X)', () => {
        // Given - This Mac's place, nothing needed, one extension a switch turns

        // When - the engine lays in what it alone knows
        const home = placed(thisMac, here, { extensions: switchable, needs: [] });

        // Then - its tiles end on Needs you, its machines stay under them, then Health, its Extensions and its facts
        expect(shape(home)).toStrictEqual([
            'tiles',
            'cards:Machines on This Mac',
            'table:Health',
            'cards:Extensions',
            'facts:Facts',
        ]);
        const [tiles] = home.blocks;
        expect(tiles?.kind === 'tiles' ? tiles.tiles.map((one) => one.title) : []).toStrictEqual([
            'State',
            'Machines',
            'Memory',
            'Needs you',
        ]);
    });

    test('the Health of This Mac opens on the engine that answers there, then what it needs', () => {
        // Given - This Mac's place, kept awake

        // When - the engine lays in what it alone knows
        const home = placed(thisMac, here, { extensions: [], needs: [held] });

        // Then - its need above all, and Health's rows: the engine running, then the need
        expect(shape(home)[0]).toBe('notice:This Mac is kept awake');
        expect(
            healthOf(home)?.rows.map((row) =>
                row.slice(0, 2).map((cell) => ('text' in cell ? cell.text : cell.kind)),
            ),
        ).toStrictEqual([
            ['Engine running', 'answers on this Mac'],
            ['This Mac is kept awake', 'run `spwn-next awake off`'],
        ]);
        const [engine] = healthOf(home)?.rows ?? [];
        expect(engine?.[0]).toStrictEqual({ kind: 'badge', text: 'Engine running', tone: 'ok' });
    });

    test("a machine's home keeps its switches and opens Health on its needs alone", () => {
        // Given - dev's place, nothing needed, one extension a switch turns

        // When - the engine lays in what it alone knows
        const home = placed('dev', dev, { extensions: switchable, needs: [] });

        // Then - tiles, Health with no row of the engine, Extensions, Facts
        expect(shape(home)).toStrictEqual([
            'tiles',
            'table:Health',
            'cards:Extensions',
            'facts:Facts',
        ]);
        expect([healthOf(home)?.rows, healthOf(home)?.none]).toStrictEqual([
            [],
            'Nothing needs you on dev.',
        ]);
    });
});
