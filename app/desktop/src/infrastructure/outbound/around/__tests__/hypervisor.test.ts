import type { Asked, PageRead } from '@spwn/core/extension/display';
import { describe, expect, test } from 'vitest';

import type { Engine, Hypervisor, HypervisorRead } from '../../../../application/gateway/engine.ts';
import { framed } from '../framed.ts';
import { apple, asking, badge, detail, unknown, walkedPages } from './__setup__/framing.ts';

// value: a hypervisor the engine shows, and how many times it was asked.
function showing(shown: Hypervisor): {
    readonly asked: () => number;
    readonly read: HypervisorRead;
} {
    let count = 0;
    return {
        asked: () => count,
        read: (heard) => {
            count += 1;
            queueMicrotask(() => {
                heard(shown);
            });
            return () => undefined;
        },
    };
}

async function tick(): Promise<void> {
    await new Promise((resolve) => {
        setTimeout(resolve, 0);
    });
}

// value: the last drawing of a page once every answer pending was heard.
async function readSettled(engine: Engine, page: string, asked: Asked = {}): Promise<PageRead> {
    let heard: PageRead = { state: 'loading' };
    engine.read(page, asked, (answer) => {
        heard = answer;
    });
    await tick();
    return heard;
}

describe('framed, the hypervisor', () => {
    test('the engine path’s Settings draws the hypervisor the engine read: its version and its trust, asked once', async () => {
        // Given - an engine that shows Tart 2.42.0, trusted
        const shown = showing({ name: 'Tart', trust: 'trusted', version: '2.42.0' });
        const engine = framed(asking().engine, apple, shown.read);

        // When - Settings is read under its tab Hypervisor, and the engine has answered
        const drawn = await readSettled(engine, 'around/settings', { tabs: 'hypervisor' });

        // Then - the version and the trust the engine read, KVM still unchosen, and the hypervisor asked once
        const text = JSON.stringify(drawn);
        expect(
            ['Tart', '2.42.0', 'In use · trusted', 'KVM', 'After the beta'].filter(
                (one) => !text.includes(one),
            ),
        ).toStrictEqual([]);
        expect([text.includes('Not read'), shown.asked()]).toStrictEqual([false, 1]);
    });

    test.each([
        ['untrusted', { text: 'In use · untrusted', tone: 'bad' }],
        ['not-placed', { text: 'In use · placed at the first machine', tone: 'plain' }],
        ['not-read', { text: 'In use · trust not read', tone: 'plain' }],
    ] as const)(
        'the engine path’s Settings says a hypervisor %s as the engine read it, with no version',
        async (trust, state) => {
            // Given - an engine that shows Tart with that trust and no version
            const engine = framed(asking().engine, apple, showing({ name: 'Tart', trust }).read);

            // When - Settings is read under its tab Hypervisor
            const drawn = await readSettled(engine, 'around/settings', { tabs: 'hypervisor' });

            // Then - the state the engine read, and its version not read
            const text = JSON.stringify(drawn);
            expect([
                text.includes(`"kind":"badge",${JSON.stringify(state).slice(1)}`),
                text.includes('"Not read"'),
            ]).toStrictEqual([true, true]);
        },
    );

    test('the engine path’s This Mac step says the hypervisor the engine read, and not read while nothing answered', async () => {
        // Given - the engine path over an engine that shows Tart 2.42.0 trusted, and over one that answers nothing
        const trusted = framed(
            asking().engine,
            apple,
            showing({ name: 'Tart', trust: 'trusted', version: '2.42.0' }).read,
        );
        const silent = framed(asking().engine, apple, unknown);

        // When - the step This Mac is read on each
        const drawn = await readSettled(trusted, 'around/guide/this-mac');
        const unread = await readSettled(silent, 'around/guide/this-mac');

        // Then - the step says Tart, its version and trust; with nothing read, it says so; the Mac's check is unchanged
        expect([detail(drawn), detail(unread)]).toStrictEqual([
            expect.stringContaining('Machines run on Tart 2.42.0, trusted.'),
            expect.stringContaining('Tart: not read.'),
        ]);
        expect(badge(drawn)).toStrictEqual({ text: 'Apple silicon · 182 GB free', tone: 'ok' });
    });

    test('a page of the desktop’s own is drawn at once, its hypervisor not read, and closing it hangs up the asking', () => {
        // Given - the engine path over an engine whose show has not answered
        let hung = false;
        const engine = framed(asking().engine, apple, () => () => {
            hung = true;
        });
        const heard: PageRead[] = [];

        // When - Settings is read under its tab Hypervisor, then closed
        const close = engine.read('around/settings', { tabs: 'hypervisor' }, (one) => {
            heard.push(one);
        });
        close();

        // Then - one drawing, its version not read, and the asking hung up
        expect([heard.length, JSON.stringify(heard[0]).includes('"Not read"'), hung]).toStrictEqual(
            [1, true, true],
        );
    });

    test('the hypervisor is asked by the step This Mac and the tab Hypervisor alone, never by another page of the window', async () => {
        // Given - an engine that shows Tart, counting each ask
        const shown = showing({ name: 'Tart', trust: 'trusted', version: '2.42.0' });
        const engine = framed(asking().engine, apple, shown.read);

        // When - every step of the Guide but This Mac, and Settings under Permissions, are read
        const others = walkedPages(engine).filter((page) => page !== 'around/guide/this-mac');
        await Promise.all(
            [...others, 'around/settings'].map(async (page) => await readSettled(engine, page)),
        );
        const quiet = shown.asked();

        // Then - none of them asked it; This Mac and the tab Hypervisor ask it once each
        await readSettled(engine, 'around/guide/this-mac');
        await readSettled(engine, 'around/settings', { tabs: 'hypervisor' });
        expect([others.length, quiet, shown.asked()]).toStrictEqual([5, 0, 2]);
    });
});
