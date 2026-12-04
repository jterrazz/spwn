import { component } from '@jterrazz/test';
import type { Navigation, PageRead } from '@spwn/core/extension/display';
import { createElement } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { EngineLine, Space } from '../../../../application/gateway/engine.ts';
import { opened, START, switched } from '../../../../application/navigation/state.ts';
import type { Navigated } from '../../../../application/navigation/state.ts';
import { Page, Top } from '../main.tsx';
import { dated as said } from '../page.tsx';
import { DECLARED, FORMED, READ } from './declared.ts';

const NAVIGATION: Navigation<Space> = {
    agent: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'agent/overview' }],
        },
    ],
    machine: [
        {
            entries: [{ label: 'Overview', mark: 'grid', nested: false, page: 'machine/overview' }],
        },
    ],
    os: [],
};

const RUNNING: EngineLine = { state: 'running', version: 'dev' };

const still = (): void => undefined;

async function top(state: Navigated): Promise<string> {
    return await rendered(createElement(Top, { act: still, navigation: NAVIGATION, state }));
}

const ABSENT: PageRead = { state: 'absent' };

async function page(
    state: Navigated,
    line: EngineLine,
    read: PageRead = ABSENT,
    pending: readonly string[] = [],
): Promise<string> {
    return await rendered(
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

async function rendered(drawn: ReactElement): Promise<string> {
    const result = await component.render(drawn);
    return result.html.text;
}

describe('main', () => {
    test('says where the open page is, and offers back only when a page is behind', async () => {
        // Given - the first page, then Agent opened from it
        const first = await top(START);
        const second = await top(switched(START, 'agent'));

        // Then - the path is the space then the page; back is off at first and on after a move
        expect(first).toContain('<div class="crumb"><span>Machine</span>');
        expect(first).toContain('<button aria-label="Back (⌘[)" class="ib" disabled=""');
        expect(second).toContain('<div class="crumb"><span>Agent</span>');
        expect(second).toContain('<button aria-label="Back (⌘[)" class="ib" title="Back (⌘[)"');
    });

    test('draws Find closed, and an inbox the engine does not give as doing nothing', async () => {
        // Given - the top bar of the first page, over a navigation with no inbox
        const drawn = await top(START);

        // Then - Find is a button that opens, with its key; the inbox says it is not given
        expect(drawn).toContain('<button aria-expanded="false" class="find" title="Find (⌘K)"');
        expect(drawn).toContain(
            '<button aria-disabled="true" aria-label="Inbox" class="ib" title="The engine gives no inbox"',
        );
        expect(drawn).not.toContain('class="pip"');
    });

    test('marks the inbox while something waits there, and says how many', async () => {
        // Given - the top bar of a navigation that counts two things waiting in the inbox
        const drawn = await rendered(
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

    test('a page says it is not built yet, under its own name, and shows no sample', async () => {
        // Given - the first page of Agent, the engine running
        const drawn = await page(switched(START, 'agent'), RUNNING);

        // Then - its head and its plain state name it, and nothing of the engine is said
        expect(drawn).toContain('<h3>Overview</h3><p>Agent · not built yet</p>');
        expect(drawn).toContain('<b>Overview is not built yet</b>');
        expect(drawn).not.toContain('class="nb"');
    });

    test('a page says the whole sentence of an engine that does not run', async () => {
        // Given - the first page, and no engine answering
        const drawn = await page(START, { at: '/Users/you/engine.sock', state: 'absent' });

        // Then - the sentence of the engine stands above the plain state
        expect(drawn).toContain(
            '<div class="nb" data-engine="absent"><span class="idot"></span><div><b>No engine</b><span>No engine answers at /Users/you/engine.sock. Quit and reopen Spwn Next to start it.</span></div></div>',
        );
    });

    test('a page that was read says the sentence of its document, and draws each block with its component', async () => {
        // Given - the first page, read, the engine running
        const drawn = await page(START, RUNNING, READ);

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

    test('a page draws the buttons, the span and the scope its document declares, and no other', async () => {
        // Given - a document that declares a call, a way to a page, a span and a scope
        const drawn = await page(START, RUNNING, DECLARED);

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

    test('a call that is being made keeps its button, busy, and takes no press', async () => {
        // Given - the same document while the call of its leading button is pending
        const drawn = await page(START, RUNNING, DECLARED, ['machines.create:']);

        // Then - that button alone says it is busy
        expect(drawn).toContain(
            '<button aria-busy="true" class="ui-btn" data-weight="primary" disabled="" type="button">New machine</button>',
        );
        expect(drawn.match(/aria-busy="true"/gu)).toHaveLength(1);
    });

    test('a form draws each setting with its control as read, and a switch whose call is being made is busy', async () => {
        // Given - a form of a choice whose second option is picked, and of a switch that is on, its call pending
        const drawn = await page(START, RUNNING, FORMED, ['greet.keep:This Mac']);

        // Then - the title stands over the settings, the option read as picked is pressed, and the switch is on and busy
        expect(drawn).toContain(
            '<h4>Greeting</h4></div><div class="ui-card ui-flush"><div class="ui-setting"><div><b>Greet</b><small>Once a day</small></div>',
        );
        expect(drawn).toContain('<button aria-pressed="true" type="button">1 h</button>');
        expect(drawn).toContain(
            '<button aria-busy="true" aria-checked="true" aria-label="Loud" class="ui-switch" disabled="" role="switch" type="button"></button>',
        );
    });

    test('the window forms what a number, an instant, a length of time and a series are read as', async () => {
        // Given - a row of a number, an instant twelve minutes before the read, eight minutes, a series and a share
        const drawn = await page(START, RUNNING, DECLARED);

        // Then - each is said as it is read, the columns of numbers end at their right, and the bars are shares
        expect(drawn).toContain(
            '<th scope="col">Took</th><th class="ui-end" scope="col">CPU</th><th class="ui-end" scope="col">Memory</th>',
        );
        expect(drawn).toContain(
            '<span class="ui-quiet" title="12 min ago">12 min ago</span></td><td><span class="ui-quiet" title="8 min">8 min</span>',
        );
        expect(drawn).toContain(
            'data-colour="blue"><i style="height: 50%;"></i><i style="height: 25%;"></i></span><span>38 %</span>',
        );
        expect(drawn).toContain(
            'data-colour="purple"><i style="width: 25%;"></i></span><span>8 GB</span>',
        );
    });

    test('a page the engine did not answer keeps its head, says so, and offers to read it again', async () => {
        // Given - the same page, not answered in five seconds, with the document it gave last
        const drawn = await page(START, RUNNING, {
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

    test('a page being read holds the shapes of its head and its body, with no word in them', async () => {
        // Given - the first page, which the engine has not read yet
        const drawn = await page(START, RUNNING, { state: 'loading' });

        // Then - no head is said: its shapes stand in its place, announced busy
        expect(drawn).not.toContain('<h3>');
        expect(drawn).toContain('aria-busy="true" aria-label="Reading Overview"');
        expect(drawn).toContain('ui-bone-head');
    });

    test('a page the engine refused says the words of the engine, or its mark as a mark, and no cause it did not say', async () => {
        // Given - the first page, refused in the words of the engine, then with a mark alone, then with neither
        const reasoned = await page(START, RUNNING, {
            marked: 'failed',
            state: 'unread',
            why: 'the record is unreadable',
        });
        const marked = await page(START, RUNNING, {
            marked: 'failed',
            state: 'unread',
        });
        const bare = await page(START, RUNNING, {
            state: 'unread',
        });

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

    test('a page the desktop could not read says its reason as a reason, never as words of the engine', async () => {
        // Given - the first page, unread for a reason of the desktop's own, with no mark of the engine
        const lost = await page(START, RUNNING, {
            state: 'unread',
            why: 'the engine ended the call before it answered',
        });

        // Then - it says it could not be read, and why, given to nobody
        expect(lost).toContain(
            '<b>Overview could not be read</b><span>Not read: the engine ended the call before it answered</span>',
        );
        expect(lost).not.toContain('The engine said');
    });

    test('a page read as holding nothing says so, in its own words when it has some, with the way to what explains', async () => {
        // Given - the first page, read, its document without a row, with and without its own sentence
        const bare = await page(START, RUNNING, {
            document: { blocks: [{ kind: 'tiles', tiles: [] }], says: '' },
            kept: false,
            state: 'read',
        });
        const worded = await page(START, RUNNING, {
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

    test('with no engine answering, a page never read says there is nothing to show', async () => {
        // Given - the first page, no engine answering, nothing read
        const drawn = await page(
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

    test('a page said kept stays drawn, and its head says when it was read before its sentence', async () => {
        // Given - the first page, read, then said kept as no engine answers, with and without its instant
        const line: EngineLine = { at: '/Users/you/engine.sock', state: 'absent' };
        const dated = await page(START, line, { ...READ, kept: true });
        const undated = await page(START, line, {
            document: READ.document,
            kept: true,
            state: 'read',
        });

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

    test('an instant is said in English whatever the language of the Mac, in its zone, the zone named beside it', async () => {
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

    test('over a page drawn as read, an engine that says it is stopped is not said a second time', async () => {
        // Given - the first page, read, the engine saying it is stopped
        const drawn = await page(START, { state: 'stopped' }, READ);

        // Then - the blocks are drawn under the sentence of the document, with no notice of the engine
        expect(drawn).not.toContain('data-engine="stopped"');
        expect(drawn).toContain('<b>npm sign-in fails</b>');
        expect(drawn).not.toContain('Read on');
    });

    test('with no engine answering and no tree read, the open page says it is not read, never that nothing opens it', async () => {
        // Given - a first launch where no engine started: the tree never read, so it lists no Overview
        const line: EngineLine = { at: '/Users/you/engine.sock', state: 'absent' };
        const unread: Navigation<Space> = {
            agent: [],
            machine: [{ entries: [], title: 'Machines', unread: { why: 'no engine answers' } }],
            os: [],
        };
        const body = await rendered(
            createElement(Page, {
                hands: { act: still, again: still, pending: [], pick: still },
                line,
                navigation: unread,
                read: { state: 'loading' },
                state: START,
                told: { says: '', state: 'none' },
            }),
        );
        const crumb = await rendered(
            createElement(Top, { act: still, line, navigation: unread, state: START }),
        );

        // Then - the body and the path say no engine read it, and nothing says the page went away
        expect(body).toContain(
            '<b>No engine to read it</b><span>This page is read once Spwn Next&#x27;s engine answers.</span>',
        );
        expect(body).not.toContain('any more');
        expect(crumb).toContain('<b>Not read</b>');
        expect(crumb).not.toContain('Not found');
    });

    test('a kept page that held nothing says when no engine answers that nothing was listed when it was last read', async () => {
        // Given - the first page, read empty, then kept as no engine answers
        const drawn = await page(
            START,
            { at: '/Users/you/engine.sock', state: 'absent' },
            { document: { blocks: [], says: '' }, kept: true, state: 'read' },
        );

        // Then - it never says the engine reads it now
        expect(drawn).toContain(
            '<b>Nothing in Overview yet</b><span>Nothing was listed when the engine last read it.</span>',
        );
        expect(drawn).not.toContain('The engine read it, and lists nothing.');
    });

    test('a page nothing opens any more says so', async () => {
        // Given - a kept page of a machine the engine lists no more
        const drawn = await page(opened(START, 'machine/vm:studio/gone'), RUNNING);

        // Then - it says nothing opens it, and names no machine
        expect(drawn).toContain('<b>Nothing opens this page any more</b>');
        expect(drawn).not.toContain('gone');
    });
});
