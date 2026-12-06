import { component } from '@jterrazz/test';
import { createElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { EngineLine } from '../../../../application/gateway/engine.ts';
import type { Freshened } from '../../../../application/gateway/shell.ts';
import { Named } from '../engine-line.ts';
import { FRESH, freshSaid } from '../form.tsx';
import type { Freshen } from '../freshened.ts';
import { Notice } from '../notice.tsx';

// value: the window's sentence of the engine's refusal of its memory's shape.
const REFUSED =
    "Spwn's engine refused to open: the memory holds another shape than this build's, so this build neither reads it nor writes over it: memory.db: shape 7, and this build reads 9. To repair it: start fresh: quit Spwn, move memory.db out of its folder, and open Spwn again, which makes an empty memory.";

// value: a yes to a fresh memory, answered at once as the memory set aside.
const freshened: Freshen = (said) => {
    said({ aside: 'memory.db.shape-7.20251206T101500Z.bak', state: 'aside' });
};

async function drawn(line: EngineLine, fresh?: Freshen): Promise<string> {
    const result = await component.render(createElement(Notice, { fresh, line }));
    return result.html.text;
}

describe('notice', () => {
    test.each([
        ['the memory refused, a shell that sets it aside', { fresh: true } as const, true, true],
        ['the memory refused, no shell that sets it aside', { fresh: true } as const, false, false],
        ['another refusal', {}, true, false],
    ])(
        'an engine that refused to open is said in its words, and only its memory of another shape offers a fresh one: %s',
        async (_case, fresh, sets, offered) => {
            // Given - no engine answering, its refusal read
            const line: EngineLine = {
                at: '/Users/you/engine.sock',
                state: 'absent',
                unplaced: REFUSED,
                ...fresh,
            };

            // When - the notice is drawn
            const html = await drawn(line, sets ? freshened : undefined);

            // Then - the refusal in its words, with its repair, and the button only where it is offered
            expect(html).toContain(
                `<b>No engine</b><span>No engine answers at /Users/you/engine.sock. ${REFUSED}</span>`,
            );
            expect(html).not.toContain('Quit and reopen');
            expect(html.includes(`>${FRESH.ask}</button>`)).toBe(offered);
        },
    );

    test('a stopped engine is said with the name of the app the window is named in, the product where none is', async () => {
        // Given - a stopped engine
        const line: EngineLine = { state: 'stopped' };

        // When - the notice is drawn in the window named Spwn Next, and in one named by no process
        const named = await component.render(
            createElement(
                Named.Provider,
                { value: 'Spwn Next' },
                createElement(Notice, { fresh: undefined, line }),
            ),
        );
        const unnamed = await drawn(line);

        // Then - each says to reopen the app it is named in
        expect(
            [named.html.text, unnamed].map(
                (html) => /<span>Engine stopped\. [^<]*<\/span>/u.exec(html)?.[0],
            ),
        ).toStrictEqual([
            '<span>Engine stopped. Quit and reopen Spwn Next to start it.</span>',
            '<span>Engine stopped. Quit and reopen Spwn to start it.</span>',
        ]);
    });

    test('what a fresh memory became is said in the window: the name it took, or why nothing moved', () => {
        // Given - the memory set aside, and a yes the process refused
        const aside: Freshened = {
            aside: 'memory.db.shape-7.20251206T101500Z.bak',
            state: 'aside',
        };
        const refused: Freshened = {
            state: 'refused',
            why: 'the engine holds its memory now, so nothing was moved',
        };

        // Then - each as a sentence of the window
        expect([freshSaid(aside), freshSaid(refused)]).toStrictEqual([
            'memory.db was set aside as memory.db.shape-7.20251206T101500Z.bak. The engine starts again with an empty memory.',
            'The engine holds its memory now, so nothing was moved.',
        ]);
    });
});
