import { chromium } from 'playwright';
import type { Browser, Locator, Page } from 'playwright';

import { opened } from './kept.ts';
import { started } from './measure.ts';
import type { Engine } from './measure.ts';

/** The specification that serves the proof build, as far as a measure asks it. */
export type Site = { readonly visit: (path: string) => Promise<{ readonly url: string }> };

// invariant: never kept: files share a worker's modules, and an earlier file's server is gone.
/** Where the new window is served now, asked of its specification. */
export async function originOf(site: Site): Promise<string> {
    const { url } = await site.visit('/proof.html');
    return new URL(url).origin;
}

const browsers = new Map<'whole' | Engine, Browser>();

/** The browser of an engine, started once for the file that asks it. */
export async function browserOf(engine: Engine): Promise<Browser> {
    const known = browsers.get(engine) ?? (await started(engine));
    browsers.set(engine, known);
    return known;
}

/** Every browser a file started, closed. */
export async function closed(): Promise<void> {
    for (const browser of browsers.values()) {
        await browser.close();
    }
    browsers.clear();
}

export async function visible(item: Locator): Promise<string> {
    const texts = await item.allInnerTexts();
    return texts.join(' ');
}

// value: one Mac with no machine and no other Mac.
const ALONE = 'real=none&linked=none';

export async function preview(
    site: Site,
    engine: Engine,
    route: string,
    scenario?: string,
): Promise<Page> {
    const window = await opened(await browserOf(engine), 1440);
    const page: Page = window.page;
    const stall = scenario === 'uncounted' ? undefined : scenario;
    if (stall !== undefined) {
        await page.clock.install();
    }
    const query =
        scenario === 'uncounted'
            ? `${ALONE}&uncounted`
            : stall === undefined
              ? ALONE
              : `${ALONE}&stall=${stall}`;
    await page.goto(`${await originOf(site)}/proof.html?${query}#/${route}`);
    await page.locator('main').waitFor();
    return page;
}

/** The new window on a query of the proof build, as wide as asked. */
export async function windowOn(
    site: Site,
    engine: Engine,
    asked: { readonly query: string; readonly route: string; readonly width: number },
): Promise<Page> {
    const window = await opened(await browserOf(engine), 1440);
    const page: Page = window.page;
    await page.setViewportSize({ height: 900, width: asked.width });
    await page.goto(`${await originOf(site)}/proof.html?${asked.query}#/${asked.route}`);
    await page.locator('main h1').waitFor();
    return page;
}

/** Every transition of the page ended. */
export async function still(page: Page): Promise<void> {
    await page.evaluate(async () => {
        await Promise.all(document.getAnimations().map(async (one) => await one.finished));
    });
}

export async function shown(page: Page, selector: string, index = 0): Promise<void> {
    await page.locator(selector).nth(index).waitFor();
}

/** A text is drawn in a part of the page, or is no more. */
export async function textIn(
    page: Page,
    [selector, text]: readonly [string, RegExp | string],
    state: 'hidden' | 'visible' = 'visible',
): Promise<void> {
    await page.locator(selector, { hasText: text }).first().waitFor({ state });
}

// invariant: React arms the timer of what it just drew in a task of its own, which a read of the page can overtake: a
// invariant: clock moved before it would leave that timer unarmed. A message queued now is heard after that task.
/** The page took one turn: what it just drew has armed its timers, and a stopped clock may be moved. */
export async function turned(page: Page): Promise<void> {
    await page.evaluate(async () => {
        const { port1, port2 } = new MessageChannel();
        await new Promise((resolve) => {
            port1.addEventListener('message', resolve);
            port1.start();
            port2.postMessage(null);
        });
        port1.close();
    });
}

export async function textOn(page: Page, text: RegExp | string): Promise<void> {
    await page.locator('main').getByText(text).first().waitFor({ timeout: 3000 });
}

/** The read a page was asked to stall was made: only from there does its wait run. */
export async function stalled(page: Page): Promise<void> {
    await page.locator('html[data-stalled]').waitFor({ state: 'attached' });
}

/** The window asked its engine for the machines and follows them: only from there is what the engine says heard. */
export async function following(page: Page): Promise<void> {
    await page.locator('html[data-asked]').waitFor({ state: 'attached' });
}

export async function waitingFor(page: Page, state: 'hidden' | 'visible'): Promise<void> {
    await page.locator('main .notices').waitFor({ state, timeout: 3000 });
}

export async function diskShown(
    page: Page,
    meter: boolean,
    state: 'hidden' | 'visible',
): Promise<void> {
    if (meter) {
        await page.locator('main .bm[aria-label^="Disk 60"]').waitFor({ state, timeout: 3000 });
        return;
    }
    await page
        .locator('main')
        .getByText(/40\s*GB free/u)
        .first()
        .waitFor({ state, timeout: 3000 });
}

/** Where a part is drawn, empty when it is not. */
export async function boxOf(item: Locator) {
    const box = await item.boundingBox();
    return box ?? { height: 0, width: 0, x: 0, y: 0 };
}

/** Whether a text is drawn without a cut. */
export const whole = async (item: Locator): Promise<boolean> =>
    await item.evaluate((element) => element.scrollWidth <= element.clientWidth);

// invariant: the light browser of the measures holds every page in front at all times: only the whole one can have a
// invariant: page left for another. WebKit's own has no such switch, so its windows are left by hand on a Mac.
/** A page of the window that can be left: Playwright's promise to hold it in front is taken back. */
export async function leavable(site: Site, address: string): Promise<Page> {
    const browser = browsers.get('whole') ?? (await chromium.launch({ channel: 'chromium' }));
    browsers.set('whole', browser);
    const context = await browser.newContext();
    const page: Page = await context.newPage();
    await page.goto(`${await originOf(site)}/proof.html?${address}`);
    await page.locator('main h1').waitFor();
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    return page;
}
