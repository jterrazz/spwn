import { button, component, content } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { hosted } from '../../pages/journal/__tests__/hosted.tsx';
import { NeedRow, ResolvedNeed } from '../need.tsx';

import parts from '../parts.css?inline';

const SUBJECT = { kind: 'text', name: 'domekitchen-linux: not answering' } as const;

const SHEET = <style>{parts}</style>;

// invariant: the pointer an earlier test left may rest where the row mounts, so the rest state moves it beside the row first.
const ELSEWHERE = { kind: 'text', name: 'Elsewhere on the page' } as const;

// invariant: the sentence opens in 300 ms, so a state is read once every transition of the page has ended.
async function settled(): Promise<void> {
    await Promise.all(
        document.getAnimations().map(async (animation) => {
            await animation.finished;
        }),
    );
}

function restart(pressed: string[]): ReactElement {
    return (
        <NeedRow
            sentence="Its agent has not answered for 92 minutes; a restart brings it back."
            subject="domekitchen-linux: not answering"
            verb={{
                label: 'Restart…',
                press: () => {
                    pressed.push('restart');
                },
            }}
            why="Why: not answering"
        />
    );
}

describe('need', () => {
    test('a need is one line: an amber dot, the subject and exactly one verb', async () => {
        // Given - a need
        const result = await component.render(restart([]));

        // Then - the sentence is the row's description, told after its one line
        await expect(result.tree).toMatch(`- text: "domekitchen-linux: not answering"
- 'button "Why: not answering"'
- button "Restart…"
- tooltip "Its agent has not answered for 92 minutes; a restart brings it back."`);
        expect(result.html.text).toContain(
            '<i aria-hidden="true" class="dot" data-tone="warn"></i>',
        );
    });

    test('its sentence opens in its own row on hover, and is transparent otherwise', async () => {
        // Given - the row under the sheets, first with the pointer moved beside it, then hovered
        const rest = await component.render(
            <>
                {SHEET}
                <p>Elsewhere on the page</p>
                {restart([])}
            </>,
            async (visitor) => {
                await visitor.hover(ELSEWHERE);
                await settled();
            },
        );
        const hovered = await component.render(
            <>
                {SHEET}
                <p>Elsewhere on the page</p>
                {restart([])}
            </>,
            async (visitor) => {
                await visitor.hover(SUBJECT);
                await settled();
            },
        );

        // Then - the sentence is drawn only under the pointer
        expect(rest.visibleContent.text).not.toContain('a restart brings it back');
        expect(hovered.visibleContent.text).toContain('a restart brings it back');
    });

    test('a click on the row pins its sentence as a second line, and its verb does not', async () => {
        // Given - the row, clicked on its subject, then its verb pressed
        const pressed: string[] = [];
        const result = await component.render(restart(pressed), async (visitor) => {
            await visitor.click(SUBJECT);
            await visitor.click(button('Restart…'));
        });

        // Then - pinned once, the chevron says it, and the verb answered without unpinning
        expect(result.html.text).toContain('class="row need pinned"');
        expect(result.html.text).toContain('aria-expanded="true"');
        expect(pressed).toStrictEqual(['restart']);
    });

    test('a need whose machine is busy holds its verb, and a need fixed elsewhere names the place', async () => {
        // Given - a busy restart, and a need fixed in the machine's Machinefile tab
        const busy = await component.render(
            <NeedRow
                sentence="A check fails."
                subject="disk"
                verb={{ disabled: true, label: 'Free space…', press: () => undefined }}
                why="Why: disk"
            />,
        );
        const elsewhere = await component.render(
            <NeedRow
                sentence="A check fails."
                subject="disk"
                verb={{ place: 'In its Machinefile' }}
                why="Why: disk"
            />,
        );

        // Then - the verb is disabled, or the place is said in place of a verb
        expect(busy.html.text).toContain(
            '<button class="jd-button btn sm" data-size="sm" data-variant="secondary" disabled="" type="button">Free space…</button>',
        );
        expect(elsewhere.html.text).toContain('<span class="t3 small">In its Machinefile</span>');
    });

    test('a long repair is whole under its need, its command on a line of its own, the rest one press away', async () => {
        // Given - a repair of two sentences whose second holds a long command, in a narrow card
        const run =
            'spwn-next plugins remove @spwn/browser-sandbox --on tour-book --confirm "@spwn/browser-sandbox"';
        const place = `Apply the job again. If the browser stays broken, on the Mac run \`${run}\`, then apply the job again.`;
        let cut: readonly string[] = [];
        const before: string[] = [];

        // When - the row is drawn, then its rest is opened
        const result = await component.render(
            hosted(
                {
                    Page: () => (
                        <div className="card" style={{ width: 420 }}>
                            <NeedRow
                                sentence={place}
                                subject="browser"
                                verb={{ place }}
                                why="Why"
                            />
                        </div>
                    ),
                    routes: ['overview'],
                },
                '#/overview',
            ),
            async (visitor) => {
                before.push(
                    document.querySelector('.fixes')?.textContent ?? '',
                    String(document.querySelector('.fixes details')?.hasAttribute('open')),
                );
                await visitor.click(content('If that is not enough'));
                await visitor.see(button('Copy the command'));
                const card = document.querySelector('.card')?.getBoundingClientRect();
                cut = [...document.querySelectorAll('.need p, .need code, .need .btn')]
                    .filter((one) => {
                        const box = one.getBoundingClientRect();
                        return (
                            one.scrollWidth > one.clientWidth + 1 || box.right > (card?.right ?? 0)
                        );
                    })
                    .map((one) => one.textContent);
            },
        );

        // Then - the short words first, the rest folded, and no part cut or on the border
        expect(before[0]).toMatch(/^Apply the job again\./u);
        expect(before[1]).toBe('false');
        expect(cut).toStrictEqual([]);
        expect(result.html.text).toContain('Then apply the job again.');
        expect(result.html.text).not.toContain('class="tip"');
    });

    test('a resolved need is a check that folds away, hidden from a screen reader', async () => {
        // Given - the need just fixed
        const result = await component.render(
            <ResolvedNeed subject="domekitchen-linux: not answering" />,
        );

        // Then - the check in place of the dot, the row marked gone
        expect(result.html.text).toMatch(
            /^<div aria-hidden="true" class="row need gone"><span class="okc"><svg/u,
        );
    });

    test('a need met by a button keeps what to do by hand behind it, closed', async () => {
        // Given - a sign-in Spwn can do, with the command the engine gives for it
        const folded: unknown[] = [];
        const result = await component.render(
            hosted(
                {
                    Page: () => (
                        <NeedRow
                            sentence="The check of its sign-in fails."
                            subject="dev: the GitHub sign-in fails"
                            verb={{
                                label: 'Sign in…',
                                otherwise: 'Sign in on the machine with `gh auth login`.',
                                press: () => undefined,
                            }}
                            why="Why: signed out"
                        />
                    ),
                    routes: ['overview'],
                },
                '#/overview',
            ),
            async (visitor) => {
                await visitor.see(button('Sign in…'));
                await visitor.see(content('If that is not enough'));
                folded.push(document.querySelector('details')?.open);
                await visitor.click(content('If that is not enough'));
                await visitor.see(content('gh auth login'));
            },
        );

        // Then - it was closed first, and no mark of the command is drawn
        expect(folded).toStrictEqual([false]);
        expect(result.content.text).not.toContain('`');
    });
});
