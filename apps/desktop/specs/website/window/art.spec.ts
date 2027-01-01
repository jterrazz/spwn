import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, windowOn } from './__setup__/drawn.ts';

afterAll(closed);

describe.each(['cr', 'wk'] as const)('art — bundled artwork in %s', (engine) => {
    test('the offline window draws the bundled new machine icon', async () => {
        // Given - the same bundled artwork as in the installed app
        const page = await windowOn(website, engine, {
            query: 'real&store',
            route: 'build',
            width: 1190,
        });
        // When - the browser parses the icon mask for the local SVG
        const mask = await page
            .locator('.top .st-new .st-i')
            .evaluate((node) => getComputedStyle(node).maskImage);
        await page.context().close();
        // Then - it recognizes an image, keeping the drawing from turning into a solid square
        expect(mask).toMatch(/^url\("[^"]+\.svg"\)$/u);
    });
});
