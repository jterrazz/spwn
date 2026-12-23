import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { closed, textOn, visible, windowOn } from './__setup__/drawn.ts';

afterAll(closed);

describe.each(['cr', 'wk'] as const)('several — real answers in %s', (engine) => {
    test.each([
        // value: the Machinefile's title and what the machine runs, then a project file by its name.
        ['machine/dev/overview', '', /Developer[\s\S]*Linux/u, /Virtual machine|@spwn/u],
        ['machine/ios-build/overview', '', /ios-build\.yaml[\s\S]*macOS/u, /Virtual machine/u],
        // value: what was given, never what would be left of a memory nobody measures.
        ['overview', '', /24\s*GB given of 64\s*GB/u, /GB free of/u],
        ['devices', '', /Studio[\s\S]*Online[\s\S]*0\.11\.0/u, /Not checked/u],
        ['devices', '&linked=away', /Studio[\s\S]*Not answering/u, /0\.11\.0/u],
        // value: a linked Mac that says nothing holds no page.
        ['devices', '&linked=silent', /Studio[\s\S]*Not checked/u, /0\.11\.0/u],
    ] as const)('reads %s%s', async (route, linked, want, absent) => {
        // Given - the answers of an engine with a Linux machine, a macOS one and a linked Mac
        const page = await windowOn(website, engine, {
            query: `real${linked}`,
            route,
            width: 1440,
        });
        const main = page.locator('main');

        // When - its answers are drawn
        await textOn(page, want);

        // Then - it says what each one is
        const said = await visible(main);
        expect(said).toMatch(want);
        expect(said).not.toMatch(absent);
        await page.context().close();
    });

    test('draws no memory bar with no machine to draw on it', async () => {
        // Given - a Mac whose engine lists no machine
        const page = await windowOn(website, engine, {
            query: 'real=none',
            route: 'overview',
            width: 1440,
        });

        // When - its card is drawn
        await page.locator('.capc').first().waitFor();

        // Then - it holds no empty bar
        await expect(page.locator('.capc .share').count()).resolves.toBe(0);
        await page.context().close();
    });
});
