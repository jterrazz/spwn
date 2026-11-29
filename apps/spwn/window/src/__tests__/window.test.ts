import { describe, expect, test } from 'vitest';

import { machine } from '../window.ts';

describe('window', () => {
    test('draws each tab the core answers with the display its name gives, and says how the program runs', () => {
        // Given - a core that answers one tab of its own, one tab this build has no display for, and its configuration
        const asked: string[][] = [];
        const ask = (words: string[]): unknown => {
            asked.push(words);
            const answers: Record<string, unknown> = {
                'engine configuration': {
                    sections: [{ keys: [{ name: 'hypervisor', value: 'tart' }], name: 'engine' }],
                },
                'machine read dev': {
                    name: 'dev',
                    tabs: [
                        {
                            call: 'overview.read',
                            display: 'overview',
                            id: 'overview',
                            title: 'Overview',
                        },
                        { call: 'moon.read', display: 'moon', id: 'moon', title: 'Moon' },
                    ],
                },
                'overview read dev': { findings: [], machine: 'dev' },
            };
            return answers[words.join(' ')];
        };

        // When - the window of the machine is drawn
        const html = machine(ask, 'dev');

        // Then - each tab was asked by its own call, drawn or said missing, and the value came from the engine
        expect(asked).toStrictEqual([
            ['machine', 'read', 'dev'],
            ['overview', 'read', 'dev'],
            ['moon', 'read', 'dev'],
            ['engine', 'configuration'],
        ]);
        expect(html).toBe(
            '<main class="machine"><section id="overview"><h2>Overview</h2><section class="overview"><h1>dev</h1><p>Nothing needs you.</p></section></section><section id="moon"><h2>Moon</h2><p>This build has no display named moon.</p></section><footer>hypervisor: tart</footer></main>',
        );
    });
});
