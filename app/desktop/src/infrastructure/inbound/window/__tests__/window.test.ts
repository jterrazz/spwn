import { definePage, escaped, isDocument } from '@spwn/extension';
import { describe, expect, test } from 'vitest';

import { machine } from '../window.ts';

function isGauge(document: unknown): document is { level: string } {
    return isDocument(document) && typeof Reflect.get(document, 'level') === 'string';
}

// value: the one coded body of the proofs, since the core's own pages are blocks.
const coded = {
    gauge: definePage('gauge', isGauge, (document) => `<p>${escaped(document.level)}</p>`),
};

const shown = {
    name: 'dev',
    pages: [
        {
            call: 'gauge.read',
            code: 'gauge',
            id: 'gauge',
            pattern: 'dashboard',
            title: 'Gauge',
        },
        { call: 'disk.show', id: 'disk', pattern: 'table', title: 'Disk' },
        { call: 'moon.read', code: 'moon', id: 'moon', pattern: 'dashboard', title: 'Moon' },
    ],
};

const tree = {
    agent: [],
    machine: [],
    os: [],
    places: [
        {
            back: { label: 'Machines', page: 'machine/overview' },
            entry: { label: 'dev', mark: 'machine', nested: false, page: 'machine/dev' },
            groups: [
                {
                    entries: [
                        { label: 'Disk', mark: 'page', nested: false, page: 'machine/dev/disk' },
                    ],
                },
            ],
        },
    ],
};

function core(read: unknown): { ask: (words: string[]) => unknown; asked: string[][] } {
    const asked: string[][] = [];
    const answers: Record<string, unknown> = {
        'configuration show': {
            sections: [{ keys: [{ name: 'hypervisor', value: 'tart' }], name: 'engine' }],
        },
        'machines show dev': shown,
        'navigation read': tree,
        'gauge read dev': { level: 'full' },
        'pages read machine/dev/disk': read,
    };
    return {
        ask: (words) => {
            asked.push(words);
            return answers[words.join(' ')];
        },
        asked,
    };
}

describe('window', () => {
    test('draws a coded page with the body its name gives, and a page of blocks from the document the engine read', () => {
        // Given - a core that answers a coded page, a page of blocks read under the name its entry opens, and a page whose code this build lacks
        const { ask, asked } = core({
            document: {
                blocks: [
                    { detail: '2 GB left', kind: 'notice', title: 'Nearly full', tone: 'warn' },
                ],
                says: 'What the disk holds.',
            },
            kept: false,
            state: 'read',
        });

        // When - the window of the machine is drawn
        const html = machine(ask, 'dev', coded);

        // Then - the tree was read once, the page of blocks by the name its entry gave, and the missing code is said
        expect(asked).toStrictEqual([
            ['machines', 'show', 'dev'],
            ['navigation', 'read'],
            ['gauge', 'read', 'dev'],
            ['pages', 'read', 'machine/dev/disk'],
            ['configuration', 'show'],
        ]);
        expect(html).toBe(
            '<main class="machine"><section id="gauge"><h2>Gauge</h2><p>full</p></section><section id="disk"><h2>Disk</h2><p>What the disk holds.</p><div class="notice"><p>Nearly full</p><p>2 GB left</p></div></section><section id="moon"><h2>Moon</h2><p>This build has no code named moon.</p></section><footer>hypervisor: tart</footer></main>',
        );
    });

    test('says why a page of blocks was not read, in the words of the engine', () => {
        // Given - a core whose read of the page of blocks was refused
        const { ask } = core({
            marked: 'disk.asleep',
            state: 'unread',
            why: 'the machine is asleep',
        });

        // When - the window of the machine is drawn
        const html = machine(ask, 'dev');

        // Then - the section of the page says the refusal, and draws no block
        expect(html).toContain(
            '<section id="disk"><h2>Disk</h2><p>It was not read: the machine is asleep.</p></section>',
        );
    });
});
