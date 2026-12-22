import type { Page } from 'playwright';
import { afterAll, describe, expect, test } from 'vitest';

import { shippedJobs } from '../__setup__/stored.ts';
import { website } from '../website.specification.ts';
import { closed, shown, windowOn } from './__setup__/drawn.ts';

const JOBS = shippedJobs().map((job) => ({ job, name: job.listed.name }));

afterAll(closed);

// value: what the page says under one of its titles, line by line.
async function under(page: Page, title: string, lines: string): Promise<readonly string[]> {
    const heading = page.getByRole('heading', { exact: true, name: title });
    return await page
        .locator('main section')
        .filter({ has: heading })
        .locator(lines)
        .allInnerTexts();
}

describe.each(['cr', 'wk'] as const)('jobs — the store in %s', (engine) => {
    test.each(JOBS)('$name is told in the words of its own files', async ({ job, name }) => {
        // Given - the page of a job, on an engine that serves the store of this tree
        const route = `library/${encodeURIComponent(name)}`;
        const page = await windowOn(website, engine, { query: 'real&store', route, width: 1440 });
        await shown(page, 'main section li');
        const can = await under(page, 'What it can do', 'li');
        const works = await under(page, 'Works right away', 'p');
        await page.context().close();

        // Then - each sentence is the one of its file, and none is missing
        expect(job.skills.length).toBeGreaterThan(0);
        expect(can).toStrictEqual(job.skills.map((one) => one.summary));
        expect(works).toStrictEqual([`${job.start.sample} No account needed.`]);
    });
});
