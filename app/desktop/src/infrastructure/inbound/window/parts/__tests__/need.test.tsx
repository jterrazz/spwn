import { button, component } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { NeedRow, ResolvedNeed } from '../need.tsx';

import parts from '../parts.css?inline';

const SUBJECT = { kind: 'text', name: 'development-linux: not answering' } as const;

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
            alternative={{
                label: 'Open terminal',
                press: () => {
                    pressed.push('terminal');
                },
            }}
            now
            sentence="Its agent has not answered for 92 minutes; a restart brings it back."
            subject="development-linux: not answering"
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
    test('a need is one line: an amber dot, the subject, one alternative and exactly one verb', async () => {
        // Given - a need of the now band
        const result = await component.render(restart([]));

        // Then - the sentence is the row's description, told after its one line
        await expect(result.tree).toMatch(`- text: "development-linux: not answering"
- 'button "Why: not answering"'
- button "Open terminal"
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
                now={false}
                sentence="A check fails."
                subject="disk"
                verb={{ disabled: true, label: 'Free space…', press: () => undefined }}
                why="Why: disk"
            />,
        );
        const elsewhere = await component.render(
            <NeedRow
                now={false}
                sentence="A check fails."
                subject="disk"
                verb={{ place: 'In its Machinefile' }}
                why="Why: disk"
            />,
        );

        // Then - the verb is disabled, or the place is said in place of a verb
        expect(busy.html.text).toContain(
            '<button class="btn sm" disabled="" type="button">Free space…</button>',
        );
        expect(elsewhere.html.text).toContain('<span class="t3 small">In its Machinefile</span>');
        expect(busy.html.text).toContain('<i aria-hidden="true" class="dot" data-tone=""></i>');
    });

    test('a resolved need is a check that folds away, hidden from a screen reader', async () => {
        // Given - the need just fixed
        const result = await component.render(
            <ResolvedNeed subject="development-linux: not answering" />,
        );

        // Then - the check in place of the dot, the row marked gone
        expect(result.html.text).toMatch(
            /^<div aria-hidden="true" class="row need gone"><span class="okc"><svg/u,
        );
    });
});
