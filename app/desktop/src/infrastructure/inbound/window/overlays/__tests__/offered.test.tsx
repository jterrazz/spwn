import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import {
    clock,
    FLEET,
    heard,
    holding,
    line,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { module as library } from '../../pages/library/page.tsx';
import { Overlaid } from '../overlaid.tsx';
import { NOW } from './world.ts';

const row = (unproved?: string, state = 'older') =>
    line({ answer: { images: [{ name: 'macos', state, system: 'darwin', unproved }] } });

const REFUSED = line({
    failure: {
        code: 'image.unproved',
        repair: 'try `spwn images update macos --unproved macos` if nothing of yours is in it',
        subject: 'macos: Spwn could not compare it with the guest it made there',
        when: 'Spwn cannot tell whether it made that guest',
    },
});

const NO_ROOM = line({ failure: { code: 'image.no-room', when: 'no room' } });

// value: the images page, on an engine that refused an update of a guest the list did not doubt.
function refusing() {
    globalThis.history.replaceState(null, '', '#/library/images');
    const engine = holding();
    const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.watch')[0]?.tell(line({ each: FLEET }));
    engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));
    const tell = (call: string, said: ReturnType<typeof line>) => {
        for (const one of engine.of(call)) {
            one.tell(said);
        }
    };
    return {
        drawn: <Overlaid clock={() => NOW} fleet={fleet} pages={[library]} tabs={[]} />,
        engine,
        tell,
    };
}

// value: how far the end of the table stands above the top of the notice, once the page is scrolled to its end.
function clearance(): number {
    const pg = document.querySelector('.pg');
    pg?.scrollTo(0, pg.scrollHeight);
    const [table, notice] = ['main .tbl', '.act-result'].map((one) =>
        document.querySelector(one)?.getBoundingClientRect(),
    );
    return (notice?.top ?? 0) - (table?.bottom ?? Infinity);
}

const result = () => document.querySelector('.act-result')?.textContent ?? '';

describe('offered', () => {
    test('a refusal for a doubt leads to its question, which is answered by the name typed once', async () => {
        // Given - an update the engine refused, and a list that says the doubt when read again
        const { drawn, engine, tell } = refusing();
        const seen: number[] = [];
        await component.render(drawn, async (visitor) => {
            tell('images.list', row());
            await visitor.click(button('Update…'));
            await visitor.click(button('Update', { exact: true }));
            tell('images.update', REFUSED);
            await visitor.click(button('Look, then update…'));
            seen.push(engine.of('images.update').length);
            tell('images.list', row('unread'));
            await visitor.fill(field('Type macos to confirm'), 'macos');
            seen.push(engine.of('images.update').length);
            await visitor.click(button('Update', { exact: true }));
            tell('images.update', REFUSED);
            await visitor.gone(button('Look, then update…'));
        });

        // Then - nothing was sent before the name, and the second refusal offers nothing new
        expect(seen).toStrictEqual([1, 1]);
        expect(engine.of('images.update').map((one) => one.input)).toStrictEqual([
            { image: 'macos' },
            { image: 'macos', unproved: 'macos' },
        ]);
    });

    test.each([
        ['a doubt', 'unread', true],
        ['none', undefined, false],
    ])(
        'a deletion offered for room on a row with %s says it from the start',
        async (_, now, doubt) => {
            // Given - an update refused for want of room, and the row as the list has it then
            const { drawn, engine, tell } = refusing();
            let question = '';
            await component.render(drawn, async (visitor) => {
                tell('images.list', row());
                await visitor.click(button('Update…'));
                await visitor.click(button('Update', { exact: true }));
                tell('images.update', NO_ROOM);
                await visitor.click(button('Delete the image first…'));
                tell('images.list', row(now));
                await visitor.see(content('Delete macos?'));
                question = document.querySelector('#ovl')?.textContent ?? '';
            });

            // Then - the first question carries it, and nothing is sent before the name
            expect(question.includes('Spwn cannot tell whether it made this one')).toBe(doubt);
            expect(question.includes('--unproved macos')).toBe(doubt);
            expect(engine.of('images.delete')).toHaveLength(0);
        },
    );

    test('the last row of a long page can be read above the notice of a refusal', async () => {
        // Given - a list longer than the window, and an update refused in it
        const { drawn, tell } = refusing();
        const names = ['macos', ...Array.from({ length: 30 }, (_, at) => `image-${String(at)}`)];
        const images = names.map((name) => ({ name, state: 'older', system: 'darwin' }));
        const room: number[] = [];
        await component.render(<div style={{ height: '100vh' }}>{drawn}</div>, async (visitor) => {
            tell('images.list', line({ answer: { images } }));
            await visitor.see(content('image-29'));
            document.querySelector<HTMLElement>('main .tbl .btn')?.click();
            await visitor.click(button('Update', { exact: true }));
            tell('images.update', REFUSED);
            await visitor.see(button('Look, then update…'));
            tell('images.list', line({ answer: { images } }));
            await visitor.see(content('image-29'));
            room.push(clearance());
        });

        // Then - it stands clear
        expect(room[0]).toBeGreaterThan(0);
    });

    test.each([
        ['is no longer in doubt', row(), 'macos changed since then. Nothing was done.'],
        ['has another state', row('unread', 'here'), 'macos changed since then. Nothing was done.'],
        [
            'is gone',
            line({ answer: { images: [] } }),
            'macos is no longer on this Mac. Nothing was done.',
        ],
        [
            'cannot be read again',
            line({ failure: { code: 'image.host-failed', when: 'no list' } }),
            'The images could not be read again. Nothing changed.',
        ],
    ])('an image that %s opens no question', async (_what, answer, said) => {
        // Given - an update refused for a doubt
        const { drawn, engine, tell } = refusing();
        let told = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', row());
            await visitor.click(button('Update…'));
            await visitor.click(button('Update', { exact: true }));
            tell('images.update', REFUSED);
            await visitor.click(button('Look, then update…'));
            tell('images.list', answer);
            await visitor.see(content(said, { exact: false }));
            told = result();
        });

        // Then - what the list says now, on the page that shows it, and no second update
        expect(told).toContain(said);
        expect(told).not.toContain('System images');
        expect(engine.of('images.update')).toHaveLength(1);
    });

    test('a doubt answered in a terminal keeps its command whole, with its Copy', async () => {
        // Given - a refusal that names a build, which the window does not run
        const { drawn, tell } = refusing();
        const command = 'spwn images build machines/macos.yaml --unproved macos';
        let shown: null | string | undefined;
        await component.render(drawn, async (visitor) => {
            tell('images.list', row());
            await visitor.click(button('Update…'));
            await visitor.click(button('Update', { exact: true }));
            tell(
                'images.update',
                line({
                    failure: { code: 'image.unproved', repair: `try \`${command}\``, when: 'no' },
                }),
            );
            await visitor.see(button('Copy the command'));
            shown = document.querySelector('.act-result .cmdline code')?.textContent;
        });

        // Then - the field of the dialogs, and no command inside the sentence
        expect(shown).toBe(command);
    });
});
