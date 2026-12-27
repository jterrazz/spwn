import { button, component, content, focused, heading, main, within } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { JournalEntry } from '../../../../../../application/fleet/model.ts';
import {
    changed,
    clock,
    FLEET,
    heard,
    holding,
    last,
    line,
    lined,
    valueOf,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../../outbound/engine/fleet/__tests__/told.ts';
import { engineFleet } from '../../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../../outbound/engine/watched.ts';
import { description } from '../../../parts/recorded.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { module as machine } from '../../machine/page.tsx';
import { rulesTile } from '../../overview/post.ts';
import { grouped, matching } from '../lines.ts';
import { module } from '../page.tsx';
import { fixture, flat, hosted, NOW } from './hosted.tsx';

const DAY = 86_400_000;

const sentences = () =>
    Array.from(
        document.querySelectorAll('main .recorded summary > span:first-of-type'),
        (one) => one.textContent,
    );

const OF_ONE = '#/machine/m1/overview';

// value: a journal that holds one restart at each instant.
const restarts = (...when: readonly number[]) => ({
    answer: {
        lines: when.map((one) => ({
            at: new Date(one).toISOString(),
            call: 'machines.restart',
            outcome: 'done',
            target: 'domekitchen-linux',
        })),
    },
});

function historyOf() {
    const { engine, fleet } = told();
    const reads = heard(fleet.journal);
    engine.of('journal.show')[0]?.tell(
        line({
            answer: {
                lines: [
                    { at: '2026-12-13T03:12:00Z', actor: 'upkeep', call: 'new', outcome: 'done' },
                    {
                        at: '2026-12-12T03:00:00Z',
                        actor: 'upkeep',
                        call: 'old',
                        outcome: 'refused',
                        failure: 'not.allowed',
                    },
                    {
                        at: '2026-12-11T03:00:00Z',
                        call: 'unsigned',
                        outcome: 'failed',
                        failure: 'plugin.failed',
                    },
                    {
                        at: '2026-12-13T08:00:00Z',
                        actor: 'upkeep',
                        call: 'day',
                        target: 'tmp-x',
                        sentence: 'The file is missing.',
                        outcome: 'done',
                    },
                ],
            },
        }),
    );
    const entries = valueOf(last(reads));
    if ('unserved' in entries) {
        throw new Error('No journal');
    }
    return entries;
}

function bounded() {
    const entries = historyOf();
    expect(entries.find((one) => one.who === 'day')).toMatchObject({
        where: 'tmp-x',
        sentence: 'The file is missing.',
    });
    expect(
        grouped(entries, NOW).map((group) => [group.title, group.lines.map((row) => row.who)]),
    ).toStrictEqual([
        ['Today', ['day', 'new']],
        ['Yesterday', ['old']],
        ['Dec 11, 2026', ['unsigned']],
    ]);
    expect(entries.filter(matching({ night: '1' }, NOW)).map((row) => row.who)).toStrictEqual([
        'new',
    ]);
    expect(rulesTile({ rules: [], upkeep: '03:00' }, entries, NOW)).toMatchObject({
        line: 'Last night 1 action',
    });
}

// value: the Journal on an engine that keeps these acts.
const kept = (entries: readonly JournalEntry[], query = '') =>
    hosted(module, `#/journal${query}`, {
        fleet: {
            ...fixture('drawn'),
            source: 'engine',
            journal: (read) => {
                read({ kind: 'read', at: NOW, kept: false, value: entries });
                return () => undefined;
            },
        },
    });

async function filtered({ result, words }: { result: string; words: string[] }) {
    const entries = historyOf();
    const first = entries.find(matching({ result }, NOW));
    const page = await component.render(kept(entries, `?result=${result}`), async (visitor) => {
        await visitor.see(heading('Journal'));
        for (const one of document.querySelectorAll<HTMLElement>('.recorded summary')) {
            one.click();
        }
        await visitor.see(content(`${first?.who ?? ''} · ${result}`, { exact: false }));
    });
    expect(entries.filter(matching({ result }, NOW)).map((row) => row.what)).toStrictEqual(words);
    expect(page.html.text).toContain('Result: Failed');
    expect(page.html.text).toContain('Result: Refused');
    expect(page.html.text).not.toContain('Result: Retried');
    expect(page.html.text).toContain(words[0]);
}

describe('page', () => {
    test('a guest opens by ID and finds its recorded actions by name in both views', async () => {
        // Given - the engine records the name Dev for the guest at dev
        const machines = [{ id: 'dev', name: 'Dev', state: 'running' }];
        const lines = [
            'machines.create',
            'machinefile.apply',
            'plugins.remove',
            'machines.stop',
        ].map((call, i) => ({
            at: new Date(NOW - i * 1000).toISOString(),
            call,
            outcome: 'done',
            ...(i === 3 ? {} : { target: 'Dev' }),
        }));
        const fleet = engineFleet({
            timer: clock(),
            transport: lined((call, _, tell) => {
                if (call === 'machines.list') {
                    tell(line({ answer: { machines } }));
                }
                if (call === 'journal.show') {
                    tell(line({ answer: { lines } }));
                }
                return () => undefined;
            }),
        });
        globalThis.history.replaceState(null, '', '#/machine/dev/overview');
        const views: (null | string)[][] = [];
        const result = await component.render(
            <Composed
                clock={() => NOW}
                find={() => undefined}
                fleet={fleet}
                pages={[machine, module]}
                tabs={[]}
            />,
            async (visitor) => {
                await visitor.see(button('All in Journal'));
                views.push(sentences());
                await visitor.click(button('All in Journal'));
                await visitor.see(heading('Journal'));
                views.push(sentences());
                await visitor.click(button('Clear'));
                await visitor.see(content('Stopped a machine'));
            },
        );
        // Then - matching sentences in both views, with the older line available after clearing
        const actions = [
            'Created Dev',
            'Applied a Machinefile on Dev',
            'Removed a plugin from Dev',
        ];
        expect(views).toStrictEqual([actions, actions]);
        expect(result.errors.text).toBe('');
    });

    test('a refused call can be invalid without a permission problem', () => {
        // Given - the engine records an invalid file as refused
        const entry = historyOf().find((one) => one.result === 'refused');
        if (entry === undefined) {
            throw new Error('No refusal');
        }
        // Then - keep the reason without guessing at permissions
        expect(
            description({
                ...entry,
                who: 'machines.create',
                sentence: 'Its Machinefile is not valid.',
            }),
        ).toBe('Could not create a machine. Its Machinefile is not valid.');
    });

    test.each([
        ['accounts.sign-in', 'sign-in to GitHub', 'Signed in to GitHub on tour-h2'],
        [
            'accounts.sign-in',
            'sign-in to claude asked for on tour-h2',
            'Signed in to claude on tour-h2',
        ],
        ['accounts.sign-in', undefined, 'Signed in to an account on tour-h2'],
        ['accounts.sign-out', 'sign-out of npm', 'Signed out of npm on tour-h2'],
        [
            'operations.cancel',
            'cancel of the sign-in on tour-h2',
            'Cancelled the sign-in on tour-h2',
        ],
        ['operations.cancel', undefined, 'Cancelled an action on tour-h2'],
        ['machines.edit', 'rename of tour-h2 to Lab', 'Renamed tour-h2 to Lab'],
        ['machines.edit', 'resize and rename of tour-h2 to Lab', 'Changed tour-h2'],
        ['machines.edit', undefined, 'Changed tour-h2'],
    ])('%s recorded with %o says « %s »', (who, output, said) => {
        // Given - an act on an account, a machine or another act, with the note the engine kept beside it or none
        const entry = {
            at: 0,
            duration: 0,
            night: false,
            result: 'done',
            what: 'done',
            where: 'tour-h2',
            who,
        } as const;

        // Then - what it was of, when the record has it
        expect(description({ ...entry, ...(output === undefined ? {} : { output }) })).toBe(said);
    });

    test('only the last night in retained history groups, filters and counts', bounded);

    test.each([
        { result: 'done', words: ['done', 'done'] },
        { result: 'failed', words: ['plugin.failed'] },
        { result: 'refused', words: ['not.allowed'] },
    ])('filters $result independently of failure and actor', filtered);

    test('says the last action, then the lines in calendar days with the machine a link', async () => {
        // Given - the Journal of the demo
        const result = await component.render(hosted(module, '#/journal'), async (visitor) => {
            await visitor.see(focused(heading('Journal')));
        });

        // Then - the head says how long ago, the groups come in order, a line says who did what and how long
        const text = flat(result.content.text);
        expect(text).toContain('Last action 6 min ago');
        expect(text).toMatch(/Today[\s\S]*Yesterday[\s\S]*Restarted/u);
        expect(text).toContain('6 min ago You Opened a terminal · domekitchen-linux 0.9 s');
        expect(result.html.text).toContain('title="09:54"');
        expect(result.errors.text).toBe('');
    });

    test('a rule in the address keeps its lines, and a machine of the line opens that machine', async () => {
        // Given - the lines of the security-updates rule alone
        const result = await component.render(
            hosted(module, '#/journal?rule=1'),
            async (visitor) => {
                await visitor.see(heading('Journal'));
                await visitor.click(within(main(), button('web-server')));
            },
        );

        // Then - the line of another rule is not there, and the click moved the window to the machine
        expect(result.content.text).not.toContain('Opened a terminal');
        expect(globalThis.location.hash).toBe('#/machine/web-server/overview');
    });

    test('the night filter is a chip that removes itself, and a retried line carries an amber dot', async () => {
        // Given - last night's lines only
        const result = await component.render(
            hosted(module, '#/journal?night=1'),
            async (visitor) => {
                await visitor.see(heading('Journal'));
                await visitor.see(button('Last night Remove this filter'));
                await visitor.click(button('Last night Remove this filter'));
            },
        );

        // Then - no line of the day showed, a retried one had its dot, and the filter left the address
        expect(result.html.text).toContain('data-tone="warn"');
        expect(globalThis.location.hash).toBe('#/journal');
    });

    test('no line matches: the sleeping ghost, one sentence, its verb and its command', async () => {
        // Given - a result no line has with a machine no line has
        const result = await component.render(
            hosted(module, '#/journal?machine=nowhere&result=retried'),
            async (visitor) => {
                await visitor.see(content('No action matches these filters.'));
                await visitor.see(content('spwn-next journal'));
                await visitor.click(button('Clear the filters'));
                await visitor.see(focused(heading('Journal')));
            },
        );

        // Then - clearing emptied the address, and the title has the focus
        expect(result.errors.text).toBe('');
        expect(globalThis.location.hash).toBe('#/journal');
    });

    test('a journal of nothing says so, with no filter to clear', async () => {
        // Given - an engine on which nothing was done yet
        const result = await component.render(kept([]), async (visitor) => {
            await visitor.see(content('No action yet.'));
        });

        // Then - its command, and no filter blamed
        expect(result.content.text).toContain('spwn-next journal');
        expect(result.content.text).not.toContain('filters');
    });

    test('the last older acts take the focus of the button that goes with them', async () => {
        // Given - more acts than the page draws at once, each of its own
        const [one] = historyOf();
        if (one === undefined) {
            throw new Error('No line');
        }
        const entries = Array.from({ length: 45 }, (_, at) => ({
            ...one,
            at: NOW - at * 1000,
            where: `tmp-${String(at)}`,
        }));
        let row = '';
        await component.render(kept(entries), async (visitor) => {
            await visitor.see(button('Older actions'));
            document.querySelector<HTMLElement>('.older button')?.focus();
            document.querySelector<HTMLElement>('.older button')?.click();
            await visitor.gone(button('Older actions'));
            row = document.activeElement?.textContent ?? '';
        });

        // Then - the first act that was not drawn yet
        expect(row).toContain('tmp-40');
    });

    test.each([
        { address: '#/journal', at: NOW - 60_000, page: module, said: ' · 2 times' },
        { address: OF_ONE, at: NOW - DAY, page: machine, said: 'Since last night' },
    ])(
        'an open row stays open when the same act is told again, $said, at $address',
        async ({ address, at, page, said }) => {
            // Given - an engine whose journal holds one act, its row opened
            const [engine, acts] = [holding(), actsOf()];
            const fleet = engineFleet({ acts, timer: clock(), transport: engine.transport });
            const before = { row: document.querySelector('.recorded') };
            await component.render(hosted(page, address, { fleet }), async (visitor) => {
                engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
                await visitor.see(button('tmp-bench9'));
                engine.of('journal.show')[0]?.tell(line(restarts(at)));
                await visitor.see(content('Details'));
                before.row = document.querySelector('.recorded');
                before.row?.querySelector('summary')?.click();
                await visitor.see(content('machines.restart · ', { exact: false }));

                // When - the act is done again, here or by the command, and the engine tells its line
                acts.answered('machines.restart');
                await changed(engine, 'journal.show', restarts(at, NOW));
                await visitor.see(content(said));
            });

            // Then - the row that was opened is the one on the page, still open, and nothing was asked for it
            expect(before.row?.isConnected).toBe(true);
            expect(before.row?.matches('[open]')).toBe(true);
            expect(engine.of('journal.show')).toHaveLength(1);
        },
    );

    test('on the engine source it draws its empty state and no line of the fixture', async () => {
        // Given - the unserved fleet, as the engine answers it
        const result = await component.render(
            hosted(module, '#/journal', { variant: 'unserved' }),
            async (visitor) => {
                await visitor.see(heading('Journal'));
            },
        );

        // Then - the command stands in place of lines, and the demo's lines are not there
        expect(result.content.text).toContain('spwn-next journal');
        expect(result.content.text).not.toContain('Opened a terminal');
        expect(result.content.text).not.toContain('Last action');
    });
});
