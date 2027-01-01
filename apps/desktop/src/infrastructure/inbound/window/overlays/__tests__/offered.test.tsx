import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { gb } from '../../../../../application/fleet/said.ts';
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
import { WithEditor } from './given.tsx';
import type { Visitor } from './pressed.tsx';
import { NOW } from './world.ts';

const MARK = 'doubt:0123456789abcdef';

const row = (unproved?: string, state = 'older') =>
    line({
        answer: {
            images: [
                {
                    doubt: unproved === undefined ? undefined : MARK,
                    name: 'macos',
                    state,
                    system: 'darwin',
                    unproved,
                },
            ],
        },
    });

const refusedWith = (seen: string) =>
    line({
        failure: {
            code: 'image.unproved',
            seen,
            subject: 'macos: It would go for good with its disk of 50 GB',
            when: 'Spwn cannot tell whether it made that guest',
        },
    });

const REFUSED = refusedWith(MARK);

const NO_ROOM = line({ failure: { code: 'image.no-room', when: 'no room' } });

// value: the images page, on an engine that refused an update of a guest the list did not doubt.
function refusing() {
    globalThis.history.replaceState(null, '', '#/library/images');
    const engine = holding();
    const fleet = engineFleet({ acts: actsOf(), timer: clock(), transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));
    const tell = (call: string, said: ReturnType<typeof line>) => {
        for (const one of engine.of(call)) {
            one.tell(said);
        }
    };
    return {
        drawn: <WithEditor clock={() => NOW} fleet={fleet} pages={[library]} tabs={[]} />,
        engine,
        tell,
    };
}

// value: how far the end of the table stands above the top of the notice, once the page is scrolled to its end.
function clearance(): number {
    const pg = document.querySelector('.pg');
    pg?.scrollTo(0, pg.scrollHeight);
    const [table, notice] = ['main .sp-systems', '.act-result'].map((one) =>
        document.querySelector(one)?.getBoundingClientRect(),
    );
    return (notice?.top ?? 0) - (table?.bottom ?? Infinity);
}

// value: an update pressed on its row, then on its question, which reads the image again as it opens.
async function updating(visitor: Visitor, tell: ReturnType<typeof refusing>['tell']) {
    await visitor.click(button('Update…'));
    await visitor.see(content('Update macos?'));
    tell('images.list', row());
    await visitor.click(button('Update', { exact: true }));
}

const result = () => document.querySelector('.act-result')?.textContent ?? '';

describe('offered', () => {
    test('a doubt found only at the act opens its question, which one name and its mark answer', async () => {
        // Given - an update the engine refused, of an image the list did not doubt
        const { drawn, engine, tell } = refusing();
        let [question, sent] = ['', 0];
        await component.render(drawn, async (visitor) => {
            tell('images.list', row());
            await updating(visitor, tell);
            tell('images.update', REFUSED);
            await visitor.gone(content('Update macos?'));
            tell('images.list', row());
            await visitor.see(field('Type macos to confirm'));
            question = document.querySelector('#ovl')?.textContent ?? '';
            sent = engine.of('images.update').length;
            await visitor.fill(field('Type macos to confirm'), 'macos');
            await visitor.click(button('Update', { exact: true }));
        });

        // Then - nothing was sent before the name, and the image alone is the input
        expect(question).toContain(
            `updating it erases its ${gb(50)} disk and everything on it, for good.`,
        );
        expect(sent).toBe(1);
        expect(engine.of('images.update').map((one) => one.input)).toStrictEqual([
            { image: 'macos' },
            { image: 'macos' },
        ]);
        expect(engine.of('images.update')[1]?.word).toMatchObject({ seen: MARK, typed: 'macos' });
    });

    test('a second refusal after the name was typed asks again, with the mark of that refusal', async () => {
        // Given - a doubt already on its row, whose guest changed under the first answer
        const { drawn, engine, tell } = refusing();
        const doubtful = row('unread');
        const next = 'doubt:fedcba9876543210';
        let told = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', doubtful);
            await visitor.click(button('Update…'));
            await visitor.see(content('Update macos?'));
            tell('images.list', doubtful);
            await visitor.fill(field('Type macos to confirm'), 'macos');
            await visitor.click(button('Update', { exact: true }));
            tell('images.update', refusedWith(next));
            await visitor.gone(content('Update macos?'));
            tell('images.list', row());
            await visitor.see(
                content('This image changed since you were asked.', { exact: false }),
            );
            told = result();
            await visitor.fill(field('Type macos to confirm'), 'macos');
            await visitor.click(button('Update', { exact: true }));
        });

        // Then - no dead end, and the second answer is for the second doubt
        expect(told).not.toContain('Tart');
        expect(engine.of('images.update').map((one) => one.word?.seen)).toStrictEqual([MARK, next]);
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
                await updating(visitor, tell);
                tell('images.update', NO_ROOM);
                await visitor.click(button('Delete the image first…'));
                tell('images.list', row(now));
                await visitor.see(content('Delete macos?'));
                question = document.querySelector('#ovl')?.textContent ?? '';
            });

            // Then - the first question carries it, and nothing is sent before the name
            expect(question.includes('Spwn cannot be sure it made this image')).toBe(doubt);
            expect(question).not.toContain('--unproved');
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
            document.querySelector<HTMLElement>('main .sp-system-card .btn')?.click();
            await visitor.see(content('Update macos?'));
            tell('images.list', line({ answer: { images } }));
            await visitor.click(button('Update', { exact: true }));
            tell('images.update', NO_ROOM);
            await visitor.see(button('Delete the image first…'));
            tell('images.list', line({ answer: { images } }));
            await visitor.see(content('image-29'));
            room.push(clearance());
        });

        // Then - it stands clear
        expect(room[0]).toBeGreaterThan(0);
    });

    test.each([
        [
            'has another state',
            row(undefined, 'here'),
            'macos changed since then. Nothing was done.',
        ],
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
        // Given - an update refused for want of room
        const { drawn, engine, tell } = refusing();
        let told = '';
        await component.render(drawn, async (visitor) => {
            tell('images.list', row());
            await updating(visitor, tell);
            tell('images.update', NO_ROOM);
            await visitor.click(button('Delete the image first…'));
            tell('images.list', answer);
            await visitor.see(content(said, { exact: false }));
            told = result();
        });

        // Then - what the list says now, on the page that shows it, and no second update
        expect(told).toContain(said);
        expect(told).not.toContain('System images');
        expect(engine.of('images.update')).toHaveLength(1);
    });
});
