import { chromium } from 'playwright';
import type { Browser, Locator, Page } from 'playwright';

import { opened } from './kept.ts';
import { started } from './measure.ts';
import type { Engine } from './measure.ts';

// value: how long what a page is to show is waited for: a hosted machine under load took over ten seconds to draw one.
const PATIENCE = 15_000;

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

/** Read the heading of the requested step from the same dialog as its progress indicator. */
export async function guideTitle(page: Page, step: 1 | 2 | 3 | 4): Promise<string> {
    await page
        .locator('[role="dialog"]')
        .getByRole('group', {
            name: `Step ${String(step)} of 4`,
            exact: true,
        })
        .waitFor();
    return await visible(page.getByRole('dialog').getByRole('heading', { level: 1 }));
}

/** Read the page title after the Guide closes and the requested section appears. */
export async function guideDestination(page: Page, section: string): Promise<string> {
    await page.locator('[role="dialog"]').waitFor({ state: 'hidden' });
    await page.locator('main').getByText(section, { exact: true }).first().waitFor();
    return await visible(page.locator('main h1'));
}

// value: one Mac with no machine and no other Mac.
const ALONE = 'real=none&linked=none';

export async function preview(
    site: URL,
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
    await page.goto(`${site.origin}/proof.html?${query}#/${route}`);
    await page.locator('main').waitFor();
    return page;
}

/** The new window on a query of the proof build, as wide as asked. */
export async function windowOn(
    site: URL,
    engine: Engine,
    asked: { readonly query: string; readonly route: string; readonly width: number },
): Promise<Page> {
    const window = await opened(await browserOf(engine), 1440);
    const page: Page = window.page;
    await page.setViewportSize({ height: 900, width: asked.width });
    await page.goto(`${site.origin}/proof.html?${asked.query}#/${asked.route}`);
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

/** What was drawn is on the page no more. */
export async function gone(page: Page, selector: string): Promise<void> {
    await page.locator(selector).waitFor({ state: 'detached' });
}

/** The app was handed a file to open in the editor: its name is kept on the page. */
export async function edited(page: Page): Promise<void> {
    await page.locator('html[data-edited]').waitFor({ state: 'attached' });
}

/** A text is drawn in a part of the page, or is no more. */
export async function textIn(
    page: Page,
    [selector, text]: readonly [string, RegExp | string],
    state: 'attached' | 'hidden' | 'visible' = 'visible',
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
    await page
        .locator('main')
        .getByText(text)
        .filter({ visible: true })
        .first()
        .waitFor({ timeout: PATIENCE });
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
    await page.locator('main .notices').waitFor({ state, timeout: PATIENCE });
}

export async function diskShown(
    page: Page,
    meter: boolean,
    state: 'hidden' | 'visible',
): Promise<void> {
    if (meter) {
        await page.locator('main .bm[aria-label^="Disk 60"]').waitFor({ state, timeout: PATIENCE });
        return;
    }
    await page
        .locator('main')
        .getByText(/40\s*GB free/u)
        .first()
        .waitFor({ state, timeout: PATIENCE });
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
export async function leavable(site: URL, address: string): Promise<Page> {
    const browser = browsers.get('whole') ?? (await chromium.launch({ channel: 'chromium' }));
    browsers.set('whole', browser);
    const context = await browser.newContext();
    const page: Page = await context.newPage();
    await page.goto(`${site.origin}/proof.html?${address}`);
    await page.locator('main h1').waitFor();
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setFocusEmulationEnabled', { enabled: false });
    return page;
}

/** The contrast of one colour of an element with what lies under it, each opacity above it counted. */
export async function contrastOf(
    item: Locator,
    colour: '--bar' | 'background-color' | 'border-bottom-color' | 'color' | 'stroke',
): Promise<number> {
    return await item.evaluate((el, drawn) => {
        const pixel = document.createElement('canvas').getContext('2d');
        if (!pixel) {
            throw new Error('Cannot measure colours');
        }
        type Paint = readonly [number, number, number, number];
        const read = (color: string): Paint => {
            pixel.clearRect(0, 0, 1, 1);
            pixel.fillStyle = color;
            pixel.fillRect(0, 0, 1, 1);
            const [red = 0, green = 0, blue = 0, alpha = 0] = pixel.getImageData(0, 0, 1, 1).data;
            return [red, green, blue, alpha / 255];
        };
        const over = (top: Paint, base: Paint): Paint => {
            const alpha = top[3] + base[3] * (1 - top[3]);
            const mix = (i: 0 | 1 | 2) =>
                alpha === 0 ? 0 : (top[i] * top[3] + base[i] * base[3] * (1 - top[3])) / alpha;
            return [mix(0), mix(1), mix(2), alpha];
        };
        const light = (own: Paint): number => {
            let seen = own;
            for (let node: Element | null = el; node; node = node.parentElement) {
                const style = getComputedStyle(node);
                if (
                    node !== el ||
                    drawn === 'border-bottom-color' ||
                    drawn === 'color' ||
                    drawn === 'stroke'
                ) {
                    seen = over(seen, read(style.backgroundColor));
                }
                seen = [seen[0], seen[1], seen[2], seen[3] * Number(style.opacity)];
            }
            const linear = (i: 0 | 1 | 2) => {
                const c = (seen[i] * seen[3]) / 255;
                return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            };
            return 0.05 + 0.2126 * linear(0) + 0.7152 * linear(1) + 0.0722 * linear(2);
        };
        const mark = light(read(getComputedStyle(el).getPropertyValue(drawn)));
        const ground = light([0, 0, 0, 0]);
        return Math.max(mark, ground) / Math.min(mark, ground);
    }, colour);
}

/** The focus ring drawn around an element: its strokes across and down, and whether it is 3 px clear of the words. */
export async function ringOf(item: Locator) {
    const box = await boxOf(item);
    // invariant: a picture starts and ends on whole pixels, or its strokes are placed up to one pixel off.
    const [x, y] = [Math.floor(box.x) - 6, Math.floor(box.y) - 6];
    const clip = {
        height: Math.ceil(box.y + box.height) + 6 - y,
        width: Math.ceil(box.x + box.width) + 6 - x,
        x,
        y,
    };
    const picture = await item.page().screenshot({ clip });
    return await item.evaluate(
        async (el, { left, png, width }) => {
            const bytes = Uint8Array.from(atob(png), (one) => one.codePointAt(0) ?? 0);
            const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
            const pixels = new OffscreenCanvas(image.width, image.height).getContext('2d');
            if (!pixels) {
                throw new Error('Cannot read the drawn ring');
            }
            pixels.fillStyle = getComputedStyle(el).getPropertyValue('--focus');
            pixels.fillRect(0, 0, 1, 1);
            const ring = [...pixels.getImageData(0, 0, 1, 1).data];
            pixels.drawImage(image, 0, 0);
            const strokes = (data: Uint8ClampedArray): readonly number[] => {
                const on = Array.from({ length: data.length / 4 }, (_, at) =>
                    ring.every((value, i) => Math.abs(value - (data[at * 4 + i] ?? 0)) < 16),
                );
                return on.flatMap((one, at) => (one && on[at - 1] !== true ? [at] : []));
            };
            const middle = { x: Math.floor(image.width / 2), y: Math.floor(image.height / 2) };
            const across = strokes(pixels.getImageData(0, middle.y, image.width, 1).data);
            const down = strokes(pixels.getImageData(middle.x, 0, 1, image.height).data);
            const words = document.createRange();
            words.selectNodeContents(el);
            const text = words.getBoundingClientRect();
            const [first = 0, last = 0] = across.map((at) => left + (at * width) / image.width);
            const air = Math.min(text.left - first - 2, last - text.right);
            return { across: across.length, clear: Math.round(air) >= 3, down: down.length };
        },
        { left: clip.x, png: picture.toString('base64'), width: clip.width },
    );
}
