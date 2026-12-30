import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { under } from './__setup__/checks.ts';
import { closed, shown, visible, windowOn } from './__setup__/drawn.ts';

// value: reviewed promises on the five job cards. The transport reads the actual store independently.
const JOBS = [
    {
        name: '@spwn/bookkeeper',
        title: 'Bookkeeper',
        skills: [
            'Reconcile an account against its bank statement.',
            "Prepare a period's journal entries for you to post.",
            'Run the month-end close as a checklist.',
            'Read, write and recalculate a spreadsheet.',
            'Read, fill, merge and split a PDF (needs the network the first time).',
        ],
        sample: 'Compares a made-up statement with its receipts. No account needed.',
    },
    {
        name: '@spwn/customer-support',
        title: 'Customer support',
        skills: [
            'Sort a ticket by urgency, topic and who owns it.',
            'Draft a reply for you to check and send.',
            'Turn a solved ticket into a knowledge-base article.',
            'Hand a ticket to a person with what they need to act.',
        ],
        sample: 'Puts three made-up tickets in order and drafts a reply. No account needed.',
    },
    {
        name: '@spwn/data-analyst',
        title: 'Data analyst',
        skills: [
            'Look over new data first: what is in it, what is missing.',
            'Turn a question into a database query.',
            'Test whether a difference is real.',
            'Chart a result so it reads at a glance.',
            'Check the numbers before they are reported.',
        ],
        sample: 'Turns a small sales file into a table and a chart. No account needed.',
    },
    {
        name: '@spwn/developer',
        title: 'Developer',
        skills: [
            'Write the failing test first, then the code that passes it.',
            'Find the cause of a bug before changing anything.',
            'Check that a change really works before calling it done.',
            'Review a change for correctness, security and clarity.',
            'Plan which tests a project needs.',
        ],
        sample: 'Fixes a failing test and checks the change. No account needed.',
    },
    {
        name: '@spwn/video-editor',
        title: 'Video editor',
        skills: [
            'Make a video from pictures, clips, text and charts.',
            'Preview a video, check it and save it as a file.',
            'Add ready-made titles, transitions and effects to a video.',
        ],
        sample: 'Makes a four-second video from two drawings and a clip. No account needed.',
    },
];

afterAll(closed);

describe.each(['cr', 'wk'] as const)('jobs — the store in %s', (engine) => {
    test('the gallery offers every job in the store', async () => {
        // Given - the Library is served from the files that ship
        const page = await windowOn(website, engine, {
            query: 'real&store',
            route: 'library/gallery',
            width: 1440,
        });

        // When - the gallery has loaded its machine cards
        await shown(page, 'main .job-title');
        const titles = await page.locator('main .job-title').allInnerTexts();
        await page.context().close();

        // Then - every reviewed job is reachable and none appears twice
        expect(titles).toStrictEqual([
            'Bookkeeper',
            'Customer support',
            'Data analyst',
            'Developer',
            'Video editor',
        ]);
    });

    test.each(JOBS)(
        '$title opens from the keyboard and keeps its promises on reload',
        async ({ name, title, sample, skills }) => {
            // Given - a visitor choosing a job in the Library
            const page = await windowOn(website, engine, {
                query: 'real&store',
                route: 'library/gallery',
                width: 1440,
            });
            const card = page
                .getByRole('link')
                .filter({ has: page.getByText(title, { exact: true }) });

            // When - the visitor follows the card and reopens its address
            await card.press('Enter');
            await shown(page, 'main section li');
            const address = new URL(page.url()).hash;
            await page.reload();
            await shown(page, 'main section li');
            const heading = await visible(page.getByRole('heading', { level: 1 }));
            const can = await under(page, 'What it can do', 'li');
            const works = await under(page, 'Works right away', 'p');
            await page.context().close();

            // Then - the bookmark leads to the chosen job, its ordered skills and the example available without an account
            expect(address).toBe(`#/library/${encodeURIComponent(name)}`);
            expect(heading).toBe(title);
            expect(can).toStrictEqual(skills);
            expect(works).toStrictEqual([sample]);
        },
    );
});
