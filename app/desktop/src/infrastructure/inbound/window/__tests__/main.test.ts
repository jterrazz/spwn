import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import type { EngineLine, Navigation } from '../../../../application/gateway/engine.ts';
import { opened, START, switched } from '../../../../application/navigation/state.ts';
import type { Navigated } from '../../../../application/navigation/state.ts';
import type { PageRead } from '../../../../application/page/document.ts';
import { Page, Top } from '../main.tsx';
import { dated as said } from '../page.tsx';
import { DECLARED } from './declared.ts';

const NAVIGATION: Navigation = {
    agent: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'agent/overview' }],
            title: undefined,
            unread: undefined,
        },
    ],
    machine: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' }],
            title: undefined,
            unread: undefined,
        },
    ],
    os: [],
};

const RUNNING: EngineLine = { state: 'running', version: 'dev' };

const still = (): void => undefined;

function top(state: Navigated): string {
    return renderToStaticMarkup(createElement(Top, { act: still, navigation: NAVIGATION, state }));
}

const ABSENT: PageRead = { state: 'absent' };

const READ: PageRead = {
    at: '2026-11-04T10:00:00Z',
    document: {
        blocks: [
            {
                detail: 'Sign-ins · studio',
                kind: 'notice',
                title: 'npm sign-in fails',
                tone: 'bad',
            },
            {
                kind: 'tiles',
                tiles: [
                    {
                        line: '1 misplaced',
                        reads: { figure: '388', kind: 'said', words: 'GB free' },
                        series: undefined,
                        title: 'Disk',
                    },
                ],
            },
            { briefs: [{ says: '8 ok · 2 updates', title: 'Apps' }], kind: 'briefs', none: '' },
            {
                columns: ['Machine', 'State'],
                kind: 'table',
                none: 'The engine lists no Mac.',
                rows: [
                    [
                        { kind: 'named', label: 'This Mac', mark: 'mac', nested: false },
                        { kind: 'badge', text: 'Engine running.', tone: 'plain' },
                    ],
                    [
                        { kind: 'named', label: 'linux-1', mark: 'blue', nested: true },
                        { kind: 'badge', text: 'Running.', tone: 'ok' },
                    ],
                ],
                title: 'Fleet',
            },
        ],
        says: '2 things need you. The rest is fine.',
    },
    kept: false,
    state: 'read',
};

function page(
    state: Navigated,
    line: EngineLine,
    read: PageRead = ABSENT,
    pending: readonly string[] = [],
): string {
    return renderToStaticMarkup(
        createElement(Page, {
            hands: { act: still, again: still, pending, pick: still },
            line,
            navigation: NAVIGATION,
            read,
            state,
            told: { says: '', state: 'none' },
        }),
    );
}

describe('main', () => {
    test('says where the open page is, and offers back only when a page is behind', () => {
        // Given - the first page, then Agent opened from it
        const first = top(START);
        const second = top(switched(START, 'agent'));

        // Then - the path is the space then the page; back is off at first and on after a move
        expect(first).toContain('<div class="crumb"><span>Machine</span>');
        expect(first).toContain('<button aria-label="Back (⌘[)" class="ib" disabled=""');
        expect(second).toContain('<div class="crumb"><span>Agent</span>');
        expect(second).toContain('<button aria-label="Back (⌘[)" class="ib" title="Back (⌘[)"');
    });

    test('draws Find and the inbox as what this build does not open', () => {
        // Given - the top bar of the first page
        const drawn = top(START);

        // Then - both say they are not built, and are marked as doing nothing
        expect(drawn).toContain(
            '<button aria-disabled="true" class="find" title="Find is not built yet"',
        );
        expect(drawn).toContain(
            '<button aria-disabled="true" aria-label="Inbox" class="ib" title="The inbox is not built yet"',
        );
        expect(drawn).not.toContain('class="pip"');
    });

    test('marks the inbox while something waits there, and says how many', () => {
        // Given - the top bar of a navigation that counts two things waiting in the inbox
        const drawn = renderToStaticMarkup(
            createElement(Top, {
                act: still,
                navigation: { ...NAVIGATION, waiting: { inbox: 2, settings: 0 } },
                state: START,
            }),
        );

        // Then - the inbox says the count and carries its mark
        expect(drawn).toContain('aria-label="Inbox, 2 need you"');
        expect(drawn).toContain('<span class="pip"></span></button>');
    });

    test('a page says it is not built yet, under its own name, and shows no sample', () => {
        // Given - the first page of Agent, the engine running
        const drawn = page(switched(START, 'agent'), RUNNING);

        // Then - its head and its plain state name it, and nothing of the engine is said
        expect(drawn).toContain('<h3>Overview</h3><p>Agent · not built yet</p>');
        expect(drawn).toContain('<b>Overview is not built yet</b>');
        expect(drawn).not.toContain('class="nb"');
    });

    test('a page says the whole sentence of an engine that does not run', () => {
        // Given - the first page, and no engine answering
        const drawn = page(START, { at: '/Users/you/engine.sock', state: 'absent' });

        // Then - the sentence of the engine stands above the plain state
        expect(drawn).toContain(
            '<div class="nb" data-engine="absent"><span class="idot"></span><div><b>No engine</b><span>No engine answers at /Users/you/engine.sock. Open Spwn to start it.</span></div></div>',
        );
    });

    test('a page that was read says the sentence of its document, and draws each block with its component', () => {
        // Given - the first page, read, the engine running
        const drawn = page(START, RUNNING, READ);

        // Then - the head says the document's sentence, and the notice, the tiles and the table are drawn in order
        expect(drawn).toContain('<h3>Overview</h3><p>2 things need you. The rest is fine.</p>');
        expect(drawn).toContain(
            '<div class="ui-notice" data-tone="bad"><span class="ui-pip"></span><div><b>npm sign-in fails</b><span>Sign-ins · studio</span></div></div><div class="ui-tiles" data-count="1">',
        );
        expect(drawn).toContain(
            '<div class="ui-figure">388 <small>GB free</small></div><div class="ui-quiet">1 misplaced</div></div></div></div><div class="ui-card ui-briefs"><span class="ui-brief"><span class="ui-quiet">Apps</span>8 ok · 2 updates</span></div>',
        );
        expect(drawn).toContain('<td><span class="ui-named"><span class="nic"><svg');
        expect(drawn).toContain(
            '<td><span class="ui-named"><span class="idot" data-colour="blue"></span>linux-1</span></td><td><span class="ui-badge" data-tone="ok" title="Running."><span>Running.</span></span></td>',
        );
    });

    test('a page draws the buttons, the span and the scope its document declares, and no other', () => {
        // Given - a document that declares a call, a way to a page, a span and a scope
        const drawn = page(START, RUNNING, DECLARED);

        // Then - the head ends on the span then the buttons, the first leading, and the scope stands under it
        expect(drawn).toContain(
            '<div class="acts"><span aria-label="Span" class="ui-seg" role="group">',
        );
        expect(drawn).toContain(
            '<button class="ui-btn" data-weight="primary" type="button">New machine</button><button class="ui-btn" data-weight="plain" type="button">Add a Mac</button></div></div><div class="scp"><span>Scope</span>',
        );
        expect(drawn).toContain('<button aria-pressed="true" type="button">All machines</button>');
        expect(drawn).toContain('<button aria-pressed="true" type="button">1 h</button>');
    });

    test('a call that is being made keeps its button, busy, and takes no press', () => {
        // Given - the same document while the call of its leading button is pending
        const drawn = page(START, RUNNING, DECLARED, ['machines.create:']);

        // Then - that button alone says it is busy
        expect(drawn).toContain(
            '<button aria-busy="true" class="ui-btn" data-weight="primary" disabled="" type="button">New machine</button>',
        );
        expect(drawn.match(/aria-busy="true"/gu)).toHaveLength(1);
    });

    test('the window forms what a number, an instant, a length of time and a series are read as', () => {
        // Given - a row of a number, an instant twelve minutes before the read, eight minutes, a series and a share
        const drawn = page(START, RUNNING, DECLARED);

        // Then - each is said as it is read, the columns of numbers end at their right, and the bars are shares
        expect(drawn).toContain(
            '<th scope="col">Took</th><th class="ui-end" scope="col">CPU</th><th class="ui-end" scope="col">Memory</th>',
        );
        expect(drawn).toContain(
            '<span class="ui-quiet" title="12 min ago">12 min ago</span></td><td><span class="ui-quiet" title="8 min">8 min</span>',
        );
        expect(drawn).toContain(
            'data-colour="blue"><i style="height:50%"></i><i style="height:25%"></i></span><span>38 %</span>',
        );
        expect(drawn).toContain(
            'data-colour="purple"><i style="width:25%"></i></span><span>8 GB</span>',
        );
    });

    test('a page the engine did not answer keeps its head, says so, and offers to read it again', () => {
        // Given - the same page, not answered in five seconds, with the document it gave last
        const drawn = page(START, RUNNING, {
            after: 5,
            document: { ...DECLARED.document, blocks: [] },
            remedy: {
                asks: { kind: 'none' },
                call: 'restart',
                kind: 'call',
                label: 'Start the engine',
                weight: 'primary',
            },
            state: 'unanswered',
        });

        // Then - the head stands, then the notice with its way back, then that there is nothing to show
        expect(drawn).toContain('<h3>Overview</h3><p>Two Macs.</p>');
        expect(drawn).toContain(
            '<b>The engine did not answer</b><span>This page could not be read: no answer in 5 s. What you saw last is kept.</span></div><button class="ui-btn ui-sm" data-weight="plain" type="button">Try again</button>',
        );
        expect(drawn).toContain(
            '<b>Nothing to show</b><span>The engine runs on this Mac. Start it, then try again.</span><button class="ui-btn" data-weight="primary" type="button">Start the engine</button>',
        );
    });

    test('a page being read holds the shapes of its head and its body, with no word in them', () => {
        // Given - the first page, which the engine has not read yet
        const drawn = page(START, RUNNING, { state: 'loading' });

        // Then - no head is said: its shapes stand in its place, announced busy
        expect(drawn).not.toContain('<h3>');
        expect(drawn).toContain('aria-busy="true" aria-label="Reading Overview"');
        expect(drawn).toContain('ui-bone-head');
    });

    test('a page the engine refused says the words of the engine, or its mark as a mark, and no cause it did not say', () => {
        // Given - the first page, refused in the words of the engine, then with a mark alone, then with neither
        const reasoned = page(START, RUNNING, {
            marked: 'failed',
            state: 'unread',
            why: 'the record is unreadable',
        });
        const marked = page(START, RUNNING, { marked: 'failed', state: 'unread', why: undefined });
        const bare = page(START, RUNNING, { marked: undefined, state: 'unread', why: undefined });

        // Then - all say it could not be read, and only the first says the engine said something
        expect(reasoned).toContain('<h3>Overview</h3><p>Machine · not read</p>');
        expect(reasoned).toContain(
            '<b>Overview could not be read</b><span>The engine said: the record is unreadable</span>',
        );
        expect(marked).toContain(
            '<b>Overview could not be read</b><span>The engine marked it failed, and sent no cause.</span>',
        );
        expect(marked).not.toContain('The engine said');
        expect(bare).toContain('<span>The engine refused it, and said no more.</span>');
    });

    test('a page read as holding nothing says so, in its own words when it has some, with the way to what explains', () => {
        // Given - the first page, read, its document without a row, with and without its own sentence
        const bare = page(START, RUNNING, {
            at: undefined,
            document: { blocks: [{ kind: 'tiles', tiles: [] }], says: '' },
            kept: false,
            state: 'read',
        });
        const worded = page(START, RUNNING, {
            at: undefined,
            document: { blocks: [], none: 'A Mac appears here once paired.', says: 'No Mac yet.' },
            kept: false,
            state: 'read',
        });

        // Then - each says nothing is in it yet; the second keeps its sentence and says its own words
        expect(bare).toContain('<p>Machine · nothing yet</p>');
        expect(bare).toContain(
            '<b>Nothing in Overview yet</b><span>The engine read it, and lists nothing.</span>',
        );
        expect(worded).toContain('<p>No Mac yet.</p>');
        expect(worded).toContain(
            '<span>A Mac appears here once paired.</span><button class="ui-btn" data-weight="plain" type="button">Read how it fills</button>',
        );
    });

    test('with no engine answering, a page never read says there is nothing to show', () => {
        // Given - the first page, no engine answering, nothing read
        const drawn = page(
            START,
            { at: '/Users/you/engine.sock', state: 'absent' },
            { state: 'loading' },
        );

        // Then - the sentence of the engine stands above a body that says why it is blank
        expect(drawn).toContain('data-engine="absent"');
        expect(drawn).toContain(
            '<b>Nothing to show</b><span>Overview is read from the engine. It is drawn as soon as the engine can be read.</span>',
        );
        expect(drawn).not.toContain('aria-busy');
    });

    test('a page said kept stays drawn, and its head says when it was read before its sentence', () => {
        // Given - the first page, read, then said kept as no engine answers, with and without its instant
        const line: EngineLine = { at: '/Users/you/engine.sock', state: 'absent' };
        const dated = page(START, line, { ...READ, kept: true });
        const undated = page(START, line, { ...READ, at: undefined, kept: true });

        // Then - the head dates the sentence, the engine says once why it is not read, and the blocks stay
        expect(dated).toContain(
            `<p>Read ${said('2026-11-04T10:00:00Z')}, and not since: 2 things need you. The rest is fine.</p>`,
        );
        expect(undated).toContain(
            '<p>Read at a time the engine did not give, and not since: 2 things need you. The rest is fine.</p>',
        );
        expect(dated.split('data-engine="absent"')).toHaveLength(2);
        expect(dated).toContain('<b>npm sign-in fails</b>');
    });

    test('an instant is said in English whatever the language of the Mac, in its zone, the zone named beside it', () => {
        // Given - a Mac whose own language is French, and one instant the engine wrote
        const Clock = Intl.DateTimeFormat;
        class French extends Clock {
            constructor(language?: string, options?: Intl.DateTimeFormatOptions) {
                super(language ?? 'fr-FR', options);
            }
        }
        Reflect.set(Intl, 'DateTimeFormat', French);
        const instant = '2026-11-04T10:00:00Z';

        // When - the Mac says a month its own way, and the instant is said for Paris, for Tokyo, as written, not given
        const own = new Intl.DateTimeFormat(undefined, { month: 'short' }).format(
            new Date(instant),
        );
        const dates = [
            said(instant, 'Europe/Paris'),
            said(instant, 'Asia/Tokyo'),
            said('this morning'),
            said(undefined),
        ];
        Reflect.set(Intl, 'DateTimeFormat', Clock);

        // Then - the Mac's month is French, and each date is English, of 24 hours, with the short name of its zone
        expect(own).toBe('nov.');
        expect(dates).toStrictEqual([
            'on 4 Nov 2026, 11:00 CET',
            'on 4 Nov 2026, 19:00 GMT+9',
            'at this morning',
            'at a time the engine did not give',
        ]);
    });

    test('over a page drawn as read, an engine that says it is stopped is not said a second time', () => {
        // Given - the first page, read, the engine saying it is stopped
        const drawn = page(START, { state: 'stopped' }, READ);

        // Then - the blocks are drawn under the sentence of the document, with no notice of the engine
        expect(drawn).not.toContain('data-engine="stopped"');
        expect(drawn).toContain('<b>npm sign-in fails</b>');
        expect(drawn).not.toContain('Read on');
    });

    test('a page nothing opens any more says so', () => {
        // Given - a kept page of a machine the engine lists no more
        const drawn = page(opened(START, 'machine/vm:studio/gone'), RUNNING);

        // Then - it says nothing opens it, and names no machine
        expect(drawn).toContain('<b>Nothing opens this page any more</b>');
        expect(drawn).not.toContain('gone');
    });
});
