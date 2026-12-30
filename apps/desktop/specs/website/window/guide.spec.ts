import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { browserOf, closed, guideDestination, guideTitle } from './__setup__/drawn.ts';
import { opened } from './__setup__/kept.ts';

afterAll(closed);

const OVERVIEW = { hash: '#/overview', heading: 'Command post', section: 'Devices' } as const;
const PERMISSIONS = {
    hash: '#/settings',
    heading: 'Settings',
    section: 'macOS permissions',
} as const;

describe('guide', () => {
    test.each([
        ['cr', 'Open Spwn', OVERVIEW],
        ['wk', 'Open Spwn', OVERVIEW],
        ['cr', 'Open Permissions', PERMISSIONS],
        ['wk', 'Open Permissions', PERMISSIONS],
    ] as const)(
        '%s takes the owner to the right page after %s',
        async (engine, action, { hash, heading, section }) => {
            // Given - the first launch, before Local Network has been requested
            const { errors, page } = await opened(await browserOf(engine), 1440);
            await page.goto(`${website.origin}/proof.html?guide#/overview`);
            const dialog = page.getByRole('dialog');
            const skip = dialog.getByRole('button', { name: 'Skip', exact: true });

            // When - skip all optional steps and choose a destination on Ready
            const titles: string[] = [];
            for (const step of [1, 2, 3] as const) {
                titles.push(await guideTitle(page, step));
                await skip.click();
            }
            titles.push(await guideTitle(page, 4));
            await dialog.getByRole('button', { name: action, exact: true }).click();
            const destination = await guideDestination(page, section);

            // Then - skipping the request is visible and the chosen page is usable outside the Guide
            expect(titles).toStrictEqual([
                'What do you call this Mac?',
                'Let Spwn reach your machines',
                'Keep Spwn close',
                'Spwn runs. One thing is missing.',
            ]);
            expect(new URL(page.url()).hash).toBe(hash);
            expect(destination).toBe(heading);
            expect(errors).toStrictEqual([]);
        },
    );
});
