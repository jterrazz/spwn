import { button, component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { flat, windowAt } from './drawn.tsx';

describe('health', () => {
    test('heads with the fleet line and draws the matrix by the counting rule, failing checks first', async () => {
        // Given - Health on the demo's fleet
        const result = await component.render(windowAt('#/overview/health'), async (visitor) => {
            await visitor.see(heading('Health'));
        });

        // Then - the head, the device groups, a failing cell, a can't-check ring and a column's kind said in their names
        const text = flat(result.content.text);
        expect(text).toContain(
            "4 checks fail on 4 machines · 3 machines can't be checked · checked 2 min ago",
        );
        expect(text.indexOf('Programs at their declared version')).toBeLessThan(
            text.indexOf('macOS updates'),
        );
        expect(result.html.text).toMatch(
            /colspan="5"[^>]*>Mac mini<[\s\S]*colspan="2"[^>]*>MacBook Pro<[\s\S]*colspan="2"[^>]*>Mac mini \(old\)</u,
        );
        expect(result.html.text).toMatch(
            /aria-label="Programs at their declared version fails on domekitchen-macos"[\s\S]*title="Programs at their declared version: can't check tmp-desktop7-build(?: · checked [^"]*)?"/u,
        );
        expect(flat(result.html.text)).toContain(
            'title="domekitchen-macos · macOS virtual machine · checked 2 min ago"',
        );
    });

    test('a failing cell opens the machine’s Machinefile tab, a failing check the machines it fails on', async () => {
        // Given - a failing cell pressed, back, then a failing check's name
        const result = await component.render(windowAt('#/overview/health'), async (visitor) => {
            await visitor.click(
                button('Programs at their declared version fails on domekitchen-macos'),
            );
            await visitor.click(button('Back'));
            await visitor.click(button('Programs at their declared version'));
        });

        // Then - the machines filtered by that check
        expect(globalThis.location.hash).toBe('#/machines?check=programs');
        expect(result.errors.text).toBe('');
    });

    test('unserved: draws a dash, never the fixture figures', async () => {
        // Given - Health on a source that serves no checks
        const result = await component.render(
            windowAt('#/overview/health', 'unserved'),
            async (visitor) => {
                await visitor.see(heading('Health'));
            },
        );

        // Then - no line, no matrix
        expect(flat(result.content.text)).not.toMatch(/checks? fail|passes/u);
        expect(result.html.text).not.toContain('class="tbl mtx"');
    });
});
