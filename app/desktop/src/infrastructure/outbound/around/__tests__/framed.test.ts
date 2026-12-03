import type { Asked, PageRead } from '@spwn/core/extension/display';
import { fetcher, unpacker } from '@spwn/core/machine/hypervisor/contract/rests';
import { describe, expect, test } from 'vitest';

import type { Engine } from '../../../../application/gateway/engine.ts';
import type { Mac } from '../../../../application/gateway/shell.ts';
import { demoEngine } from '../../demo/demo.ts';
import { framed } from '../framed.ts';

const GB = 1000 ** 3;

// value: an engine that answers every page it is asked as absent, and remembers the names it was asked.
function asking(): { readonly asked: string[]; readonly engine: Engine } {
    const asked: string[] = [];
    return {
        asked,
        engine: {
            act: async () => await Promise.resolve({ says: 'done', state: 'done' }),
            follow: () => () => undefined,
            list: () => () => undefined,
            navigate: () => () => undefined,
            read: (page, _asked, heard) => {
                asked.push(page);
                heard({ state: 'absent' });
                return () => undefined;
            },
        },
    };
}

function read(engine: Engine, page: string, asked: Asked = {}): PageRead {
    let heard: PageRead = { state: 'loading' };
    engine.read(page, asked, (answer) => {
        heard = answer;
    });
    return heard;
}

function badge(answer: PageRead): unknown {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.badge : undefined;
}

function says(answer: PageRead): unknown {
    const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
    return walk?.kind === 'steps' ? walk.on.says : undefined;
}

describe('framed', () => {
    test('the engine path draws the This Mac step from what the shell read, and asks the engine nothing for the Guide', () => {
        // Given - the engine of this tree framed over an Apple silicon Mac with room, and over one the shell did not read
        const roomy = asking();
        const mac: Mac = { chip: 'apple', free: 182 * GB };

        // When - the step This Mac is read on each
        const drawn = read(framed(roomy.engine, mac), 'around/guide/this-mac');
        const unread = read(framed(asking().engine, undefined), 'around/guide/this-mac');

        // Then - each says what was read, as read and never kept, and the engine was asked no page of the Guide
        expect([badge(drawn), badge(unread)]).toStrictEqual([
            { text: 'Apple silicon · 182 GB free', tone: 'ok' },
            { text: 'Not read', tone: 'plain' },
        ]);
        expect(drawn).toMatchObject({ kept: false, state: 'read' });
        expect(roomy.asked).toStrictEqual([]);
    });

    test('the engine path says the permissions of the Guide are not read, where the demo says the reference', () => {
        // Given - the step Local Network on the engine path and in the demo
        const engine = read(framed(asking().engine, undefined), 'around/guide/local-network');
        const demo = read(
            demoEngine('drawn', [], {}, { allow: () => undefined }),
            'around/guide/local-network',
        );

        // Then - the engine path reads no permission, and the demo draws the reference's state
        expect([badge(engine), badge(demo)]).toStrictEqual([
            { text: 'Not read', tone: 'plain' },
            { text: 'Checking', tone: 'busy' },
        ]);
    });

    test('the Ready step never says Spwn runs on a Mac that is not Apple silicon, on either path', () => {
        // Given - an Intel Mac, read by the shell of the engine path and handed to the demo
        const intel: Mac = { chip: 'other', free: 500 * GB };
        const engine = read(framed(asking().engine, intel), 'around/guide/ready');
        const demo = read(
            demoEngine('drawn', [], {}, { allow: () => undefined, mac: intel }),
            'around/guide/ready',
        );

        // Then - both say no machine runs here, in the tone of a chip that is not Apple silicon
        const runsNot = {
            badge: { text: 'Not Apple silicon', tone: 'bad' },
            says: 'Spwn runs no machine on this Mac: its chip is not Apple silicon.',
        };
        expect([
            { badge: badge(engine), says: says(engine) },
            { badge: badge(demo), says: says(demo) },
        ]).toStrictEqual([runsNot, runsNot]);
    });

    test('the engine path draws Settings with the hypervisor in use, unread, and what it rests on as its brick names it', () => {
        // Given - Settings on the engine path, as first asked and under its tab Hypervisor
        const engine = asking();
        const first = read(framed(engine.engine, undefined), 'around/settings');
        const hypervisor = read(framed(engine.engine, undefined), 'around/settings', {
            tabs: 'hypervisor',
        });

        // Then - two tabs; Tart in use, its version and trust not read, the programs its placing runs, KVM unchosen
        expect(first.state === 'read' ? first.document.tabs?.picked : undefined).toBe(
            'permissions',
        );
        const text = JSON.stringify(hypervisor);
        const said = [
            'Tart',
            'Not read',
            'In use · trust not read',
            'KVM',
            'After the beta',
            fetcher,
            unpacker,
        ];
        expect(said.filter((one) => !text.includes(one))).toStrictEqual([]);
        expect([text.includes('"kind":"action"'), text.includes('2.42')]).toStrictEqual([
            false,
            false,
        ]);
        expect(engine.asked).toStrictEqual([]);
    });

    test('a page outside the Guide and Settings is the engine’s own', () => {
        // Given - the engine path framed over an engine that answers every page absent
        const engine = asking();

        // When - a page of Machine and Devices are read
        const pages = ['machine/overview', 'around/devices'].map((page) =>
            read(framed(engine.engine, undefined), page),
        );

        // Then - each is the engine's answer
        expect(pages).toStrictEqual([{ state: 'absent' }, { state: 'absent' }]);
        expect(engine.asked).toStrictEqual(['machine/overview', 'around/devices']);
    });
});
