import type { Page } from 'playwright';

import { failing } from './checks.ts';
import { FRAME } from './state.ts';

// value: how long a page is watched once it is ready, in milliseconds: a change nothing announces has come by then.
const STAYS = 400;

// value: where each part of the frame stands and what it takes, a transform aside.
async function laid(page: Page): Promise<readonly string[]> {
    return await page
        .locator(`${FRAME}, ${FRAME} *`)
        .evaluateAll((parts) =>
            parts
                .filter((part) => part instanceof HTMLElement)
                .map(
                    (part) =>
                        `${part.tagName.toLowerCase()} ${[part.offsetLeft, part.offsetTop, part.offsetWidth, part.offsetHeight].join(' ')}`,
                ),
        );
}

// invariant: a page is measured as soon as it says it is ready, so an error or a change of layout that says nothing and
// invariant: comes later is seen here alone.
/** What fails on a page when it is ready, then once it stayed: its checks again, and the first part that moved. */
export async function staying(
    page: Page,
    asked: Parameters<typeof failing>[1],
    afterBaseline?: () => Promise<void>,
): Promise<readonly string[]> {
    const ready = await failing(page, asked);
    const before = await laid(page);
    if (afterBaseline !== undefined) {
        await afterBaseline();
    }
    await page.waitForTimeout(STAYS);
    const after = await laid(page);
    const longest = before.length > after.length ? before : after;
    const at = longest.findIndex((_, place) => before[place] !== after[place]);
    const moved =
        at === -1 ? [] : [`late: "${before[at] ?? 'none'}" became "${after[at] ?? 'none'}"`];
    return [...new Set([...ready, ...(await failing(page, asked)), ...moved])];
}
