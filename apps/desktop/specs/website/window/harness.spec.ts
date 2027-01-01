import { afterAll, describe, expect, onTestFinished, test, vi } from 'vitest';

import { website } from '../website.specification.ts';
import { failing, unreached, words } from './__setup__/checks.ts';
import { differing } from './__setup__/compared.ts';
import { confirmKeys } from './__setup__/confirmed.ts';
import { browserOf, closed } from './__setup__/drawn.ts';
import { opened } from './__setup__/kept.ts';
import { builtAt, measured, pressed, recorded } from './__setup__/measure.ts';
import { forHost, withLayout } from './__setup__/reference.ts';
import { budgetAt } from './__setup__/state.ts';
import type { State } from './__setup__/state.ts';
import { STATES } from './__setup__/states.ts';
import { staying } from './__setup__/stayed.ts';
import { stepped } from './__setup__/stepped.ts';

const SELF = STATES.find((state) => state.lot === 'harness' && state.id === 'self');

function self(): State {
    if (SELF === undefined) {
        throw new Error('the harness lists its self-test state');
    }
    return SELF;
}

async function drawn(route: string): Promise<Awaited<ReturnType<typeof opened>>> {
    const shown = await opened(await browserOf('cr'), 1440);
    await builtAt(shown.page, website.origin, { ...self(), route });
    return shown;
}

afterAll(closed);

describe('harness', () => {
    test('a step that never ends is red by its name, after the time of those before it', async () => {
        // Given - a story whose first step ended, and one that is over its time
        const step = stepped({ step: 20, story: 60_000 });
        const over = stepped({ step: 60_000, story: 0 });
        const { promise } = Promise.withResolvers<never>();
        const never = async () => await promise;
        await expect(step('open', async () => await Promise.resolve('opened'))).resolves.toBe(
            'opened',
        );

        // When - the next one hangs, or fails by itself
        // Then - the first is named with what came before it, the other keeps its own words
        await expect(step('close', never)).rejects.toThrow(
            /^"close" did not end in 20 ms, after open \d+ ms$/u,
        );
        await expect(over('open', never)).rejects.toThrow('"open" did not end in 0 ms');
        await expect(
            step('press', async () => await Promise.reject(new Error('no such key'))),
        ).rejects.toThrow('no such key');
    });

    test('a different font rasterizer keeps two exact layouts and one copy', () => {
        // Given - the same page measured by Core Text and FreeType
        const base = {
            flat: { 'label.w': 76, 'label.x': 12 },
            size: { width: 390, height: 844 },
            text: 'Ready',
        };
        const linux = { ...base, flat: { ...base.flat, 'label.w': 76.12 } };
        // When - each runner reads the recorded layout
        const held = withLayout(base, linux, 'linux');
        const built = forHost(held, 'linux');
        // Then - every fractional position is still compared, and neither runner can change the words alone
        expect([forHost(held, 'darwin'), built]).toStrictEqual([base, linux]);
        expect(
            differing(self(), built, { ...linux, flat: { ...linux.flat, 'label.w': 76.13 } }),
        ).toHaveLength(1);
        expect(() => withLayout(base, { ...linux, text: 'Missing' }, 'linux')).toThrow('words');
        expect(() => withLayout(base, { ...linux, flat: {} }, 'linux')).toThrow('parts');
        expect(forHost(withLayout(held, base, 'darwin'), 'linux')).toStrictEqual(linux);
    });

    test.each(['cr', 'wk'] as const)(
        'a passing story in %s closes its page without a picture',
        async (engine) => {
            // Given - the last page of a story, left open for its verdict
            onTestFinished(() => {
                // Then - after the page's own cleanup the browser has closed it without a screenshot
                expect(page.isClosed()).toBe(true);
                expect(picture).not.toHaveBeenCalled();
            });
            const { page } = await opened(await browserOf(engine), 1440);
            const picture = vi.spyOn(page, 'screenshot');
            await page.setContent('<h1>Ready</h1>');
            await expect(page.locator('h1').textContent()).resolves.toBe('Ready');
        },
    );

    test('a part moved off its reference turns the state red, by that part alone', async () => {
        // Given - the self-test page with its probe moved by 4 px
        const { page } = await drawn('?moved');
        const moved = await measured(page, self().parts, 'built');
        await page.context().close();

        // Then - the probe's place is the one row that differs
        const rows = differing(self(), recorded(self(), 'cr', 1440), moved);
        expect(rows.map((row) => row.split(':')[0])).toStrictEqual(['probe01.x']);
    });

    test('a decided difference covers its part only when it says why', async () => {
        // Given - the moved probe, measured
        const { page } = await drawn('?moved');
        const moved = await measured(page, self().parts, 'built');
        await page.context().close();
        const reference = recorded(self(), 'cr', 1440);

        // Then - a reason covers it, an empty one does not
        expect(
            differing({ ...self(), decided: [['probe', 'moved on purpose']] }, reference, moved),
        ).toStrictEqual([]);
        expect(
            differing({ ...self(), decided: [['probe', ' ']] }, reference, moved).map(
                (row) => row.split(':')[0],
            ),
        ).toStrictEqual(['probe01.x']);
    });

    test('a decided difference whose part no longer differs turns the state red, by its part', async () => {
        // Given - the self-test page as recorded, and the same with its probe moved
        const { page } = await drawn('');
        const equal = await measured(page, self().parts, 'built');
        await page.context().close();
        const reference = recorded(self(), 'cr', 1440);
        const moved = { ...equal, flat: { ...equal.flat, 'probe01.x': 0 }, text: 'Other' };
        const decided: State = {
            ...self(),
            decided: [
                ['probe', 'moved on purpose'],
                ['text', 'says other words on purpose'],
            ],
        };

        // Then - each decision that covers no differing row is named, and none is once its part differs
        expect(differing(decided, reference, equal)).toStrictEqual([
            'decided but equal: probe',
            'decided but equal: text',
        ]);
        expect(differing(decided, reference, moved)).toStrictEqual([]);
        expect(
            differing({ ...decided, decided: [['probe01', 'that one probe']] }, reference, {
                ...moved,
                text: equal.text,
            }),
        ).toStrictEqual([]);
    });

    test('the words of a part marked so are compared whatever the frame text decided, and no style rule is a word', async () => {
        // Given - a frame saying words beside a style sheet and a script, its paragraph measured with its words
        const { page } = await opened(await browserOf('cr'), 1440);
        await page.setContent(
            '<div class="win"><style>.said { color: red }</style><p class="said">Four pass</p><script>void 0</script></div>',
        );
        const said = await measured(page, [['said', '.said', '.said', 'words']], 'built');
        await page.context().close();
        const state: State = {
            ...self(),
            decided: [['text', 'the frame says other words on purpose']],
            parts: [['said', '.said', '.said', 'words']],
        };
        const other = { ...said, text: 'Other', words: { said: 'Five pass' } };

        // Then - neither the rules nor the script are read, and the part's words stay compared under `text`
        expect(said.text).toBe('Four pass');
        expect(said.words).toStrictEqual({ said: 'Four pass' });
        expect(differing(state, said, other).map((row) => row.split(':')[0])).toStrictEqual([
            'said.words',
        ]);
        expect(
            differing(
                { ...state, decided: [...state.decided, ['said', 'its words differ on purpose']] },
                said,
                other,
            ),
        ).toStrictEqual([]);
    });

    test('a page is measured once every part of it was read, however slow the machine that draws it', async () => {
        // Given - the Extensions page, whose machines answer one after its list, on a processor twenty times slower
        const { page } = await opened(await browserOf('cr'), 1440);
        const session = await page.context().newCDPSession(page);
        await session.send('Emulation.setCPUThrottlingRate', { rate: 20 });

        // When - it is opened as every state is
        await builtAt(page, website.origin, { ...self(), route: '#/extensions' });
        const [cards, reading] = [
            await page.locator('main [role=tab].sp-tab').count(),
            await page.locator('main [aria-busy=true]').count(),
        ];
        await page.context().close();

        // Then - the list is drawn and nothing of the page is still being read
        expect([cards > 0, reading]).toStrictEqual([true, 0]);
    });

    test.each(['cr', 'wk'] as const)(
        'a press waits for the last answer and its animation in %s',
        async (engine) => {
            // Given - a press whose answer arrives after the first frame and then moves into place
            const { page } = await opened(await browserOf(engine), 1440);
            await page.setContent('<div class="win"><button>Open</button><p>Closed</p></div>');
            await page.evaluate(() => {
                const button = document.querySelector('button');
                const answer = document.querySelector('p');
                if (button === null || answer === null) {
                    throw new Error('the page needs a button and an answer');
                }
                button.addEventListener('click', () => {
                    answer.setAttribute('aria-busy', 'true');
                    const progress = button.animate({ opacity: [1, 0.6, 1] }, 600);
                    progress.onfinish = () => {
                        answer.removeAttribute('aria-busy');
                        answer.textContent = 'Opening';
                        const movement = answer.animate({ opacity: [0, 1] }, 150);
                        movement.onfinish = () => {
                            answer.textContent = 'Open';
                        };
                    };
                });
            });

            // Then - the part is measured when its answer is in place
            await pressed(page, { ...self(), press: ['Open'] });
            const answer = await page.locator('p').textContent();
            await page.context().close();
            expect(answer).toBe('Open');
        },
    );

    test.each(['cr', 'wk'] as const)(
        'an error and a block too wide that come after the page is ready are seen in %s',
        async (engine) => {
            // Given - a page whose first layout must be measured before the delayed change
            const { errors, page } = await opened(await browserOf(engine), 1440);
            await builtAt(page, website.origin, { ...self(), route: '?late' });

            // When - the error and the wide block arrive 300 ms into the observation
            const failures = await staying(page, { errors }, async () => {
                await page.evaluate(() => {
                    document.dispatchEvent(new Event('measured'));
                });
            });

            // Then - the check reports both failures and the change in layout
            errors.length = 0;
            expect(failures.map((failure) => failure.split(':')[0])).toStrictEqual([
                'errors',
                'overflow',
                'late',
            ]);
        },
    );

    test('the words counted are the ones a visitor sees', async () => {
        // Given - the self-test page, with words hidden for sight, transparent words and a select
        const { page } = await drawn('');
        const count = await words(page);
        await page.context().close();

        // Then - the heading, the sentence, the cards, the chosen option and the two buttons
        expect(count).toBe(17);
    });

    test.each([
        ['', []],
        ['?bare', ['h1']],
        ['?error', ['errors']],
        ['?styled', ['style']],
        ['?mac', ['mac']],
        ['?wide', ['overflow']],
        ['?lone', ['lone']],
        ['?wordy', ['words']],
    ] as const)('the page at "%s" fails the checks %j', async (route, expected) => {
        // Given - the self-test page breaking one rule on purpose
        const { errors, page } = await drawn(route);
        const failures = await failing(page, {
            budget: budgetAt(self().budget ?? 0, 1440),
            errors,
        });
        await page.context().close();
        // value: the errors made on purpose are read, so the end of the story holds none against it.
        errors.length = 0;

        // Then - the check of that rule, and that one alone, fails
        expect(failures.map((failure) => failure.split(':')[0])).toStrictEqual([...expected]);
    });

    test.each(['cr', 'wk'] as const)(
        'the pointer names every covered control of the top layer in %s',
        async (engine) => {
            // Given - the first control stays clear, two behind it can be covered and a fourth is inert
            const { page } = await opened(await browserOf(engine), 1440);
            await page.setContent(`
                <span><button>Behind the dialog</button></span>
                <div role="dialog">
                    <button>Clear</button>
                    <span><button aria-label="Save">+</button></span>
                    <span><button>Cancel</button></span>
                    <span inert><button>Idle</button></span>
                </div>
            `);
            const clear = await unreached(page);

            // When - each span covers its button
            await page.addStyleTag({
                content:
                    'span { display: inline-block; position: relative; } span::after { content: ""; position: absolute; inset: 0; }',
            });
            const covered = await unreached(page);
            await page.context().close();

            // Then - every covered button of the dialog, by its accessible name or its text, in order
            expect([clear, covered]).toStrictEqual([[], ['Save', 'Cancel']]);
        },
    );

    test.each(['cr', 'wk'] as const)(
        'the pointer names what a bar covers once a scroll brought it in %s',
        async (engine) => {
            // Given - a strip of tabs that scrolls, and a bar over the button after it, drawn when the strip has scrolled
            const { page } = await opened(await browserOf(engine), 1440);
            const tabs = Array.from({ length: 60 }, (_, at) => `<button>Tab ${at}</button>`);
            await page.setContent(`
                <style>
                    nav { overflow-x: auto; scrollbar-width: none; white-space: nowrap; width: 300px; }
                    nav button { appearance: none; width: 64px; height: 32px; }
                    span { display: inline-block; position: relative; }
                    .moved span::after { content: ""; inset: 0; position: absolute; }
                </style>
                <nav onscroll="document.body.className = 'moved'">${tabs.join('')}</nav>
                <span><button>Save</button></span>
            `);
            const before = await page.locator('body').getAttribute('class');

            // When - every control is looked for under the pointer
            const covered = await unreached(page);
            await page.context().close();

            // Then - the bar was not there at first, and the button it came over is named
            expect([before, covered]).toStrictEqual([null, ['Save']]);
        },
    );

    test.each([
        ['', 'Stop', undefined, []],
        ['', 'Delete', 'harness', []],
        ['?careless', 'Stop', undefined, ['escape: the focus did not return to the opener']],
    ] as const)(
        'a confirmation at "%s" opened by %s keeps the keys: %j',
        async (route, verb, typed, expected) => {
            // Given - the self-test page and one of its confirmations
            const { page } = await drawn(route);

            // When - it is cancelled by Escape, then confirmed by Enter
            const failures = await confirmKeys(page, {
                done: async () => (await page.locator(`body[data-done="${verb}"]`).count()) > 0,
                opener: page.locator('.pg').getByRole('button', { exact: true, name: verb }),
                sheet: '.sheet',
                typed,
                verb,
            });
            await page.context().close();

            // Then - it keeps the keys of a confirmation, or names the one it breaks
            expect(failures).toStrictEqual([...expected]);
        },
    );
});
