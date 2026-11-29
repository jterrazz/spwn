import { describe, expect, test } from 'vitest';

import { machine } from '../window.ts';

describe('window', () => {
    test('draws each coded page the core answers with the body its name gives, and says how the program runs', () => {
        // Given - a core that answers a coded page of its own, a page of blocks, a page whose code this build lacks, and its configuration
        const asked: string[][] = [];
        const ask = (words: string[]): unknown => {
            asked.push(words);
            const answers: Record<string, unknown> = {
                'configuration show': {
                    sections: [{ keys: [{ name: 'hypervisor', value: 'tart' }], name: 'engine' }],
                },
                'machines show dev': {
                    name: 'dev',
                    pages: [
                        {
                            call: 'overview.read',
                            code: 'overview',
                            id: 'overview',
                            pattern: 'dashboard',
                            title: 'Overview',
                        },
                        { call: 'disk.show', id: 'disk', pattern: 'table', title: 'Disk' },
                        {
                            call: 'moon.read',
                            code: 'moon',
                            id: 'moon',
                            pattern: 'dashboard',
                            title: 'Moon',
                        },
                    ],
                },
                'overview read dev': { findings: [], machine: 'dev' },
            };
            return answers[words.join(' ')];
        };

        // When - the window of the machine is drawn
        const html = machine(ask, 'dev');

        // Then - the coded page was asked by its own call, the two others were asked nothing, and the missing code is said
        expect(asked).toStrictEqual([
            ['machines', 'show', 'dev'],
            ['overview', 'read', 'dev'],
            ['configuration', 'show'],
        ]);
        expect(html).toBe(
            '<main class="machine"><section id="overview"><h2>Overview</h2><section class="overview"><h1>dev</h1><p>Nothing needs you.</p></section></section><section id="disk"><h2>Disk</h2><p>Its body is blocks, laid out as table.</p></section><section id="moon"><h2>Moon</h2><p>This build has no code named moon.</p></section><footer>hypervisor: tart</footer></main>',
        );
    });
});
