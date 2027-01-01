import { button, component } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { Button } from '../button.tsx';
import { PageHead, Row, RowText, Section } from '../layout.tsx';

const still = (): void => undefined;

async function drawn(ui: ReactElement): Promise<string> {
    const result = await component.render(ui);
    return result.html.text;
}

describe('layout', () => {
    test('a page head holds its title as the h1, a live fact, and its actions on the right', async () => {
        // Given - a list page head, and a machine head with its tile
        const list = await drawn(<PageHead sub="12 machines" title="Machines" />);
        const machine = await drawn(
            <PageHead
                actions={<Button press={still}>Stop</Button>}
                tile={<svg />}
                title="domekitchen-linux"
            />,
        );

        // Then - the head is the demo's structure, the tile first when there is one
        expect([list, machine]).toStrictEqual([
            '<header class="ph"><div style="flex: 1 1 0%; min-width: 0px;"><h1>Machines</h1><p>12 machines</p></div></header>',
            '<header class="ph"><span class="htile"><svg></svg></span><div style="flex: 1 1 0%; min-width: 0px;"><h1>domekitchen-linux</h1></div><div class="acts"><button class="jd-button btn" data-size="md" data-variant="secondary" type="button">Stop</button></div></header>',
        ]);
    });

    test('a section titles its card from outside; a row is a button only when it opens something', async () => {
        // Given - a section of two rows, one that opens a machine
        const html = await drawn(
            <Section description="What the fleet does by itself" title="Rules">
                <Row>
                    <RowText title="Upkeep" />
                </Row>
                <Row open={still} two>
                    <RowText detail="Mac mini" title="domekitchen-linux" />
                </Row>
            </Section>,
        );

        // Then - the title is an h2 outside the card, the opening row is a button
        expect(html).toBe(
            '<section class="sx"><div class="sxh"><div class="tt"><h2>Rules</h2><p>What the fleet does by itself</p></div></div><div class="blk"><div class="row"><span class="tx"><b>Upkeep</b></span></div><button class="row go two" type="button"><span class="tx"><b>domekitchen-linux</b><span>Mac mini</span></span></button></div></section>',
        );
    });

    test('↓ and ↑ move the focus between the rows of a card that open something', async () => {
        // Given - a card of three opening rows
        const rows = (
            <Section title="Machines">
                {['one', 'two', 'three'].map((name) => (
                    <Row key={name} open={still}>
                        <RowText title={name} />
                    </Row>
                ))}
            </Section>
        );

        // When - the first is clicked, then the focus goes down twice and up once
        const result = await component.render(rows, async (visitor) => {
            await visitor.click(button('one'));
            await visitor.press('ArrowDown');
            await visitor.press('ArrowDown');
            await visitor.press('ArrowUp');
            await visitor.see({ ...button('two'), focused: true });
        });

        // Then - the focus rests on the second row, and nothing failed on the way
        expect(result.errors.text).toBe('');
    });
});
