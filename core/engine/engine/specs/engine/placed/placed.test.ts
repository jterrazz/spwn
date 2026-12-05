import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Document } from '../../../../../extension/page.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { refused } from '../../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../../kernel/failure/mode.ts';
import type { Need } from '../../../../findings/contract/findings.ts';
import { homeOf, placed } from '../../../internal/application/placed.ts';
import type { Homed } from '../../../internal/application/placed.ts';

// value: the place of `dev` as its space folds it: its state as the first tile, then its facts.
const place: Document = {
    actions: [],
    blocks: [
        {
            kind: 'tiles',
            tiles: [
                {
                    line: '',
                    reads: { figure: 'Running', kind: 'said', words: '' },
                    title: 'State',
                },
            ],
        },
        { facts: [], kind: 'facts', title: 'Facts' },
    ],
    says: 'dev · running',
};

const expired: Need = {
    check: 'expired',
    cleared: false,
    from: 'dev',
    id: 'accounts.expired.github',
    machine: 'dev',
    repair: 'sign in again so its pushes keep working',
    says: 'GitHub sign-in expired',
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

// value: what the table Health says when it has no row.
function why(document: Document | undefined): string {
    const block = document?.blocks.find((one) => one.kind === 'table' && one.title === 'Health');
    return block?.kind === 'table' ? block.none : '';
}

// value: the labels of the cards of the document, in their order, none when it has no cards.
function cardsOf(document?: Document): string[] {
    const block = document?.blocks.find((one) => one.kind === 'cards');
    return block?.kind === 'cards' ? block.cards.map((one) => one.label) : [];
}

function given(overrides: Partial<Homed> = {}): Homed {
    return {
        extensions: [
            {
                name: 'accounts',
                pages: [
                    {
                        answers: 'accounts.list',
                        icon: 'key',
                        id: 'accounts',
                        order: 4,
                        pattern: 'table',
                        title: 'Accounts',
                    },
                ],
                space: 'machine',
                summary: 'Sign a machine in to the services its tools need.',
            },
            {
                name: 'storage',
                pages: [
                    {
                        answers: 'storage.show',
                        icon: 'database',
                        id: 'storage',
                        order: 2,
                        pattern: 'dashboard',
                        title: 'Storage',
                    },
                ],
                space: 'machine',
                summary: 'What fills a machine.',
            },
            { name: 'quiet', space: 'machine', summary: 'An extension with no page.' },
            {
                name: 'core',
                pages: [
                    {
                        answers: 'core.show',
                        icon: 'grid',
                        id: 'core',
                        order: 1,
                        pattern: 'table',
                        title: 'Core',
                    },
                ],
                summary: 'A brick of the core with a page, of no space an owner turns.',
            },
        ],
        needs: async () => await Promise.resolve([expired]),
        place: async () => await Promise.resolve(place),
        stopped: async () => await Promise.resolve(false),
        systems: async (_context, machine) =>
            await Promise.resolve(machine === 'lab' ? 'macos' : 'linux'),
        turnedOn: async (_context, _machine, name) => await Promise.resolve(name !== 'storage'),
        ...overrides,
    };
}

describe('placed', () => {
    test('a machine home is drawn as the demo draws it: its need, its tiles, Health, Extensions, Facts', async () => {
        // Given - a machine that runs, needs one thing, and has two extensions of the Machine space, one turned off
        const home = homeOf(given());

        // When - its home is read
        const document = await home?.(background(), 'dev');

        // Then - the blocks come in the demo's order, the tiles end on what needs the owner
        expect(document === undefined ? [] : shape(document)).toStrictEqual([
            'notice:GitHub sign-in expired',
            'tiles',
            'table:Health',
            'cards:Extensions',
            'facts:Facts',
        ]);
        const tiles = document?.blocks[1];
        expect(tiles?.kind === 'tiles' ? tiles.tiles.map((one) => one.title) : []).toStrictEqual([
            'State',
            'Needs you',
        ]);
    });

    test('each extension of the Machine space is a card whose switch turns it the other way on this machine', async () => {
        // Given - accounts on and storage off on dev
        const home = homeOf(given());

        // When - its home is read
        const document = await home?.(background(), 'dev');

        // Then - one card each, by title, the switch pressing extensions.off or extensions.on for dev, asking nothing
        const block = document?.blocks.find((one) => one.kind === 'cards');
        expect(
            block?.kind === 'cards'
                ? [
                      block.aside?.kind === 'text' ? block.aside.text : '',
                      ...block.cards.map((one) => {
                          const press = one.switch?.press;
                          return press?.kind === 'call'
                              ? `${one.label}:${String(one.switch?.on)}:${press.call}:${press.target ?? ''}:${press.arguments?.machine ?? ''}:${press.asks.kind}`
                              : one.label;
                      }),
                  ]
                : [],
        ).toStrictEqual([
            '1 of 2 on · off leaves its navigation',
            'Accounts:true:extensions.off:accounts:dev:none',
            'Storage:false:extensions.on:storage:dev:none',
        ]);
    });

    test('only an extension of the Machine space with a page is a card: a brick of the core and a page-less extension are none', async () => {
        // Given - the extensions of the program: two of the Machine space, one with no page, one of no space
        const home = homeOf(given());

        // When - its home is read
        const document = await home?.(background(), 'dev');

        // Then - the cards are the two Machine extensions with a page, never the core's brick nor the quiet one
        const block = document?.blocks.find((one) => one.kind === 'cards');
        const labels = block?.kind === 'cards' ? block.cards.map((one) => one.label) : [];
        expect(labels).toStrictEqual(['Accounts', 'Storage']);
        expect(labels).not.toContain('Core');
        expect(labels).not.toContain('quiet');
    });

    test('a stopped machine is read for nothing, and a refused read of its needs is said in Health', async () => {
        // Given - one machine stopped, one whose needs are refused
        const stopped = homeOf(given({ stopped: async () => await Promise.resolve(true) }));
        const failing = new Mode({
            code: 'needs.failed',
            repair: 'read again',
            type: refused,
            when: 'the needs could not be read',
        });
        const refusing = homeOf(
            given({ needs: async () => await Promise.reject(failing.of('dev')) }),
        );

        // When - each home is read
        const [quiet, said] = await Promise.all([
            stopped?.(background(), 'dev'),
            refusing?.(background(), 'dev'),
        ]);

        // Then - neither has a notice, and Health says why nothing was read
        expect([shape(quiet ?? place)[0], why(quiet), why(said)]).toStrictEqual([
            'tiles',
            'Nothing is read on dev while it is stopped.',
            'the needs could not be read',
        ]);
    });

    test('no home is read where the space gives no place', () => {
        // Given - a space with no place
        // When - the home is composed
        // Then - there is none
        expect(homeOf(given({ place: undefined }))).toBeUndefined();
        expect(shape(placed('dev', place, { extensions: [], needs: [] }))).toStrictEqual([
            'tiles',
            'table:Health',
            'facts:Facts',
        ]);
    });

    test('an extension that runs on This Mac alone is a card on no machine of the fleet, and This Mac draws no switch', async () => {
        // Given - the extensions of the program, one of them declaring it runs on This Mac
        const awake: Extension = {
            name: 'awake',
            pages: [
                {
                    answers: 'awake.show',
                    icon: 'sun',
                    id: 'awake',
                    order: 5,
                    pattern: 'dashboard',
                    title: 'Awake',
                },
            ],
            runsOn: ['this-mac'],
            space: 'machine',
            summary: 'Keep a machine from sleeping.',
        };
        const home = homeOf(given({ extensions: [...given().extensions, awake] }));

        // When - the home of This Mac and the home of a machine of the fleet are read
        const [mac, dev] = await Promise.all([
            home?.(background(), thisMac),
            home?.(background(), 'dev'),
        ]);

        // Then - Awake is no card on dev, and This Mac draws no switch at all (plan amendment 145 (b), D3)
        expect([cardsOf(mac), cardsOf(dev)]).toStrictEqual([[], ['Accounts', 'Storage']]);
    });

    test('an extension that runs on Macs is a card on a guest of macOS and none on a guest of Linux (plan amendment 158)', async () => {
        // Given - the extensions of the program, one of them declaring it runs on This Mac and on a guest of macOS
        const jobs: Extension = {
            name: 'jobs',
            pages: [
                {
                    answers: 'jobs.list',
                    icon: 'clock',
                    id: 'jobs',
                    order: 6,
                    pattern: 'table',
                    title: 'Jobs',
                },
            ],
            runsOn: ['this-mac', 'macos-guest'],
            space: 'machine',
            summary: 'What a machine runs with no window.',
        };
        const home = homeOf(given({ extensions: [...given().extensions, jobs] }));

        // When - the home of lab, a guest of macOS, and of dev, a guest of Linux, are read
        const [lab, dev] = await Promise.all([
            home?.(background(), 'lab'),
            home?.(background(), 'dev'),
        ]);

        // Then - Jobs is a card on lab alone
        expect([cardsOf(lab), cardsOf(dev)]).toStrictEqual([
            ['Accounts', 'Jobs', 'Storage'],
            ['Accounts', 'Storage'],
        ]);
    });
});
