import { component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { Tabs } from '../tabs.tsx';

const still = (): void => undefined;

const ARROWS = {
    left: { icon: <b>‹</b>, label: 'Show the tabs on the left' },
    right: { icon: <b>›</b>, label: 'Show the tabs on the right' },
};

describe('tabs', () => {
    test('tabs are a tablist, the extensions after a divider, a count only on a problem', async () => {
        // Given - two core tabs, one with a problem, then two extension tabs, the last unset
        const result = await component.render(
            <Tabs
                arrows={ARROWS}
                items={[
                    { id: 'overview', label: 'Overview' },
                    {
                        count: { label: '1 problem', n: 1 },
                        id: 'machinefile',
                        label: 'Machinefile',
                    },
                    {
                        extension: true,
                        id: 'usage',
                        label: 'Usage',
                        title: 'Added by the Usage extension',
                    },
                    {
                        extension: true,
                        id: 'backups',
                        label: 'Backups',
                        title: 'Not set on this machine',
                        unset: true,
                    },
                ]}
                label="Sections"
                open="machinefile"
                pick={still}
            />,
        );

        // Then - one tab is selected and in the tab order, the divider sits before the first extension
        await expect(result.tree).toMatch(`- button "Show the tabs on the left": ‹
- tablist "Sections":
  - tab "Overview"
  - tab "Machinefile 1 problem" [selected]: Machinefile 1
  - tab "Usage"
  - tab "Backups"
- button "Show the tabs on the right": ›`);
        expect(result.html.text).toContain(
            '<button aria-selected="true" data-tab="machinefile" role="tab" tabindex="0" type="button"><span class="tl">Machinefile</span> <span aria-label="1 problem" class="tn">1</span></button><span aria-hidden="true" class="tdiv"></span><button aria-selected="false" class="tx-ext" data-tab="usage" role="tab" tabindex="-1" title="Added by the Usage extension" type="button">',
        );
    });

    test('→ and ← move between tabs and open the one reached', async () => {
        // Given - three tabs with the first open, which records what is picked
        const picked: string[] = [];
        const record = (id: string): void => {
            picked.push(id);
        };

        // When - the bar takes the focus, then right, then left from the first wraps to the last
        await component.render(
            <Tabs
                arrows={ARROWS}
                items={[
                    { id: 'a', label: 'Alpha' },
                    { id: 'b', label: 'Beta' },
                    { id: 'c', label: 'Gamma' },
                ]}
                label="Sections"
                open="a"
                pick={record}
            />,
            async (visitor) => {
                await visitor.press('Tab');
                await visitor.press('ArrowRight');
                await visitor.press('ArrowLeft');
            },
        );

        // Then - each arrow picked its neighbour of the open tab
        expect(picked).toStrictEqual(['b', 'c']);
    });
});
