import type { Locator, Page } from 'playwright';

import { browserOf, originOf } from './drawn.ts';
import type { Site } from './drawn.ts';
import { opened } from './measure.ts';
import type { Engine } from './measure.ts';

export async function visible(item: Locator): Promise<string> {
    const texts = await item.allInnerTexts();
    return texts.join(' ');
}

export async function preview(
    site: Site,
    engine: Engine,
    route: string,
    stall?: string,
): Promise<Page> {
    const window = await opened(await browserOf(engine), 1440);
    const page: Page = window.page;
    if (stall !== undefined) {
        await page.clock.install();
    }
    const query = stall === undefined ? 'real' : `real&stall=${stall}`;
    await page.goto(`${await originOf(site)}/proof.html?${query}#/${route}`);
    await page.locator('main').waitFor();
    return page;
}

export async function shown(page: Page, selector: string, index = 0): Promise<void> {
    await page.locator(selector).nth(index).waitFor();
}

export async function textOn(page: Page, text: RegExp | string): Promise<void> {
    await page.locator('main').getByText(text).first().waitFor({ timeout: 3000 });
}

export async function waitingFor(page: Page, state: 'hidden' | 'visible'): Promise<void> {
    await page.locator('main .waiting').waitFor({ state, timeout: 3000 });
}
