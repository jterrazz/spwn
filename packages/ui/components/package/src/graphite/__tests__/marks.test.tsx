import { component } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Chip, Count, Dot, Tag, Toast } from '../marks.tsx';

const still = (): void => undefined;

async function drawn(ui: ReactElement): Promise<string> {
    const result = await component.render(ui);
    return result.html.text;
}

describe('marks', () => {
    test('a status dot says its tone as data and hides from a screen reader', async () => {
        // Given - a dot of each tone, and one with none
        const tones: string[] = [];
        for (const tone of ['ok', 'warn', 'bad', 'busy', 'off', undefined] as const) {
            tones.push(await drawn(<Dot tone={tone} />));
        }

        // Then - the tone is the attribute the sheet colours, empty when none is given
        expect(tones).toStrictEqual([
            '<i aria-hidden="true" class="dot" data-tone="ok"></i>',
            '<i aria-hidden="true" class="dot" data-tone="warn"></i>',
            '<i aria-hidden="true" class="dot" data-tone="bad"></i>',
            '<i aria-hidden="true" class="dot" data-tone="busy"></i>',
            '<i aria-hidden="true" class="dot" data-tone="off"></i>',
            '<i aria-hidden="true" class="dot" data-tone=""></i>',
        ]);
    });

    test('a dot that has just settled ripples once, by its class', async () => {
        // Given - a green dot asked to ripple, and one not
        const dots = [await drawn(<Dot ripple tone="ok" />), await drawn(<Dot tone="ok" />)];

        // Then - the ripple is the class the sheet animates once, on the same dot
        expect(dots).toStrictEqual([
            '<i aria-hidden="true" class="dot ripple" data-tone="ok"></i>',
            '<i aria-hidden="true" class="dot" data-tone="ok"></i>',
        ]);
    });

    test('a chip is a button only when it acts, a tag is a filter, a count names what it counts', async () => {
        // Given - a still chip, a solid chip that acts, a tag and a count
        const chip = await drawn(<Chip>Reports</Chip>);
        const acting = await drawn(
            <Chip press={still} solid>
                Failing
            </Chip>,
        );
        const tag = await drawn(<Tag name="dev" press={still} />);
        const count = await drawn(<Count label="3 machines follow it" n={3} />);

        // Then - the classes are the demo's, and a tag's # is drawn by the sheet
        expect([chip, acting, tag, count]).toStrictEqual([
            '<span class="chip">Reports</span>',
            '<button class="chip solid" type="button">Failing</button>',
            '<button class="tag" type="button">dev</button>',
            '<span class="cnt" title="3 machines follow it">3</span>',
        ]);
    });

    test('a toast says one line after a green dot', async () => {
        // Given - a copied command
        const html = await drawn(<Toast>Copied: spwn stop dev</Toast>);

        // Then - one line, the dot first
        expect(html).toBe(
            '<div class="toast"><i aria-hidden="true" class="dot" data-tone="ok"></i>Copied: spwn stop dev</div>',
        );
    });
});
