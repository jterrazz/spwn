import { button, component, content, disabled } from '@jterrazz/test';
import { useMemo } from 'react';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type {
    Composed,
    Composing,
    Foretold,
} from '../../../../../../application/fleet/composed.ts';
import type { Fleet, Ran } from '../../../../../../application/fleet/gateway.ts';
import type { Read } from '../../../../../../application/fleet/read.ts';
import { fleetOf } from '../../../overlays/__tests__/world.ts';
import { resumed, useChanging } from '../changing.ts';
import type { Changing } from '../changing.ts';
import { Planned } from '../rewriting.tsx';
import { Paged } from './paged.tsx';

const file: Composed = {
    faults: [],
    file: 'web',
    others: [],
    packs: [],
    parents: [],
    plugins: [],
    sum: 'sum-1',
    writable: true,
};
const read = (more: Partial<Extract<Read<Composed>, { readonly kind: 'read' }>> = {}) =>
    ({ at: 1, kept: false, kind: 'read', value: file, ...more }) as const;

const idle = (): void => undefined;
const silent = () => idle;
const foretold = (is: string): Foretold => ({
    kind: 'foretold',
    rewriting: { files: [], lines: [{ is, line: 1 }], machines: [], notices: [] },
});

// value: an engine whose every answer on a change waits for its proof, and the changes it was asked to write.
function answering() {
    const answers: PromiseWithResolvers<Foretold>[] = [];
    const wrote: string[] = [];
    const ran = Promise.withResolvers<Ran>();
    const composing: Composing = {
        foretell: async () => {
            const answer = Promise.withResolvers<Foretold>();
            answers.push(answer);
            return await answer.promise;
        },
        granted: () => silent,
        of: () => silent,
        text: () => silent,
    };
    const fleet: Fleet = {
        ...fleetOf(),
        composing,
        run: async (call) => {
            wrote.push(call.name);
            return await ran.promise;
        },
    };
    return { answers, composing, fleet, ran, wrote };
}

const named = (one: string): string => one;

// value: the part of a page that changes a file, with a second button that writes, closed by nothing but the change.
function Changed({ composing }: { readonly composing: Composing }): ReactElement {
    const held = useMemo(() => read(), []);
    const changing = useChanging({ composing, read: held, renew: idle });
    return (
        <>
            {['git', 'node'].map((one) => (
                <button
                    key={one}
                    onClick={() => {
                        changing.ask('plugins', { edit: { add: [one] }, title: `Add ${one}` });
                    }}
                    type="button"
                >
                    {one}
                </button>
            ))}
            <button onClick={changing.write} type="button">
                Write twice
            </button>
            <Planned area="plugins" changing={changing} named={named} open={idle}>
                {null}
            </Planned>
        </>
    );
}

describe('changing', () => {
    test('a file read again with the very same text has the change asked again', () => {
        // Given - the file as it was, and the same text read anew
        const [before, now] = [read(), read({ at: 2 })];

        // Then - the wait ends on the new read, and not before it
        expect(resumed(before, before, 1)).toBeUndefined();
        expect(resumed(before, now, 1)).toBe('again');
    });

    test('a read that is still on its way is waited for, and one that failed ends the wait', () => {
        // Given - what was held, shown again while it is read, then a read that failed
        const before = read();
        const waiting = read({ kept: true, refresh: { kind: 'waiting' } });
        const failed = read({ kept: true, refresh: { kind: 'unread', said: 'no engine answers' } });

        // Then - only the failure is told, and that nothing was written
        expect(resumed(before, waiting, 1)).toBeUndefined();
        expect(resumed(before, failed, 1)).toStrictEqual({
            kind: 'refused',
            said: 'This file could not be read again: no engine answers. Nothing was written.',
        });
    });

    test('a file that never stays the same is not asked for without end', () => {
        // Given - a third text in a row that was no longer the one of the file
        const next = resumed(read(), read({ at: 2 }), 3);

        // Then - its person is told
        expect(next).toMatchObject({ kind: 'refused' });
    });

    test('an answer that comes after another change was asked, or after it was left, is let go', async () => {
        // Given - a change asked, then another one
        const { answers, composing, fleet } = answering();
        const seen: string[] = [];
        await component.render(
            <Paged fleet={fleet}>
                <Changed composing={composing} />
            </Paged>,
            async (visitor) => {
                await visitor.click(button('git'));
                await visitor.click(button('node'));

                // When - the second is answered before the first, then a third is left before its answer
                answers[1]?.resolve(foretold('plugins: [node]'));
                await visitor.see(content('plugins: [node]'));
                answers[0]?.resolve(foretold('plugins: [git]'));
                await visitor.hover(button('git'));
                seen.push(document.body.textContent);
                await visitor.click(button('Cancel'));
                await visitor.click(button('git'));
                await visitor.click(button('Cancel'));
                answers[2]?.resolve(foretold('plugins: [late]'));
                await visitor.hover(button('node'));
                seen.push(document.body.textContent);
            },
        );

        // Then - only the change on the page was ever drawn
        expect(answers).toHaveLength(3);
        expect(seen[0]).toContain('Add node');
        expect(seen[0]).not.toContain('[git]');
        expect(seen[1]).not.toContain('[late]');
    });

    test('a writing refused because somebody wrote first is read again, and is no failure', async () => {
        // Given - a change being written
        const { answers, composing, fleet, ran } = answering();
        const drawn = await component.render(
            <Paged fleet={fleet}>
                <Changed composing={composing} />
            </Paged>,
            async (visitor) => {
                await visitor.click(button('git'));
                answers[0]?.resolve(foretold('plugins: [git]'));
                await visitor.click(button('Write to the file'));

                // When - the engine says that the text moved
                ran.resolve({ kind: 'refused', said: 'the text moved', stale: true });
                await visitor.see(content('Somebody changed this file. Reading it again…'));
            },
        );

        // Then - the words of the engine are not drawn as a reason
        expect(drawn.content.text).not.toContain('the text moved');
    });

    test('a writing that was left still says that it was refused', async () => {
        // Given - a change being written, which its person stops looking at
        const { answers, composing, fleet, ran } = answering();
        const said: string[] = [];
        await component.render(
            <Paged fleet={fleet} said={said}>
                <Changed composing={composing} />
            </Paged>,
            async (visitor) => {
                await visitor.click(button('git'));
                answers[0]?.resolve(foretold('plugins: [git]'));
                await visitor.click(button('Write to the file'));
                await visitor.click(button('Cancel'));

                // When - the engine refuses it
                ran.resolve({ kind: 'refused', said: 'The file is locked.' });
                await visitor.gone(button('Cancel'));
            },
        );

        // Then - they hear it
        expect(said).toStrictEqual(['The file is locked.']);
    });

    test('a change being written is not written a second time by any other way in', async () => {
        // Given - a change written, on a page with a second way to write it
        const { answers, composing, fleet, wrote } = answering();
        await component.render(
            <Paged fleet={fleet}>
                <Changed composing={composing} />
            </Paged>,
            async (visitor) => {
                await visitor.click(button('git'));
                answers[0]?.resolve(foretold('plugins: [git]'));
                await visitor.see(button('Write to the file'));
                await visitor.click(button('Write twice'));
                await visitor.click(button('Write twice'));
            },
        );

        // Then - the engine was asked once
        expect(wrote).toStrictEqual(['library.change']);
    });

    test('the button that writes is closed while it does', async () => {
        // Given - a change being written, which would accept a second press
        let writes = 0;
        const changing: Changing = {
            area: 'size',
            ask: idle,
            close: idle,
            start: idle,
            step: {
                answer: foretold('size: {}'),
                call: { inputs: {}, name: 'library.change' },
                change: { edit: {}, title: 'Change the size' },
                kind: 'writing',
                moved: false,
                read: read(),
            },
            write: () => {
                writes += 1;
            },
        };
        await component.render(
            <Planned area="size" changing={changing} named={named} open={idle}>
                {null}
            </Planned>,
            async (visitor) => {
                await visitor.see(disabled(button('Writing…')));
                document.querySelector<HTMLButtonElement>('.acts button:last-child')?.click();
            },
        );

        // Then - it takes none
        expect(writes).toBe(0);
    });
});
