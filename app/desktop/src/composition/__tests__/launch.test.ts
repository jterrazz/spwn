import { describe, expect, test } from 'vitest';

import type { Shell } from '../../application/gateway/shell.ts';
import { launched, starting } from '../launch.ts';

describe('launch', () => {
    test('a launch with no word draws the demo world as drawn, where the shell kept the desktop', () => {
        // Given - a launch started with no word of its own
        const launch = launched(['spwn-next']);

        // Then - nothing is asked for but the demo world
        expect(launch).toStrictEqual({
            collapsed: false,
            page: undefined,
            variant: 'drawn',
            world: 'demo',
        });
    });

    test('a launch reads its world, its variant, its page and its bar from its words, and no unknown variant', () => {
        // Given - a launch that asks for each, and one that asks for a variant the demo world has not
        const asked = launched([
            '--world',
            'engine',
            '--variant',
            'failed',
            '--page',
            'os/overview',
            '--collapsed',
        ]);
        const unknown = launched(['--variant', 'broken', '--world', 'elsewhere']);

        // Then - each word is read, and what is unknown falls back to the demo world as drawn
        expect(asked).toStrictEqual({
            collapsed: true,
            page: 'os/overview',
            variant: 'failed',
            world: 'engine',
        });
        expect(unknown.variant).toBe('drawn');
        expect(unknown.world).toBe('demo');
    });

    test('a shell started by a launch says the page asked once, then what it kept', () => {
        // Given - a shell that kept a page and a width, started on another page
        const kept = JSON.stringify({ page: 'machine/overview', width: 300 });
        const shell: Shell = {
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => kept,
            system: 'macos',
        };
        const started = starting(shell, launched(['--page', 'agent/overview']));

        // Then - the first read opens the page asked and keeps the rest, and the next is the shell's own
        expect(JSON.parse(started.kept() ?? '')).toStrictEqual({
            collapsed: false,
            page: 'agent/overview',
            width: 300,
        });
        expect(started.kept()).toBe(kept);
        expect(starting(shell, launched([]))).toBe(shell);
    });
});
