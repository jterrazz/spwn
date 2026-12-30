import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test, vi } from 'vitest';

import type { Ask } from '../../../../../application/fleet/acts.ts';
import type { Answer, Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import { Overlaying } from '../../overlays/__tests__/given.tsx';
import { Overlaid } from '../../overlays/overlaid.tsx';
import { fixture, NOW } from '../../pages/journal/__tests__/hosted.tsx';
import { module as machine } from '../../pages/machine/page.tsx';
import { module as machines } from '../../pages/machines/page.tsx';
import { module as post } from '../../pages/overview/page.tsx';
import { Composed } from '../../shell/composed.tsx';
import type { PageModule } from '../../shell/modules.ts';

const yes: Ask = async () => {
    await Promise.resolve();
    const answer: Answer = { kind: 'yes' };
    return answer;
};

// value: a fleet that refuses its first act, on an old list or for good, and does the next one.
function refusing(ran: string[], old: boolean, fresh = true, said = 'It was refused.'): Fleet {
    return {
        ...fixture('drawn'),
        fresh: async () => {
            ran.push('read again');
            return await Promise.resolve(fresh);
        },
        run: async (call) => {
            ran.push(call.name);
            return await Promise.resolve(
                ran.length === 1
                    ? { kind: 'refused', said, ...(old ? { old } : {}) }
                    : { kind: 'done', said: 'Done it' },
            );
        },
    };
}

function drawn(page: PageModule, address: string, fleet: Fleet) {
    globalThis.history.replaceState(null, '', address);
    return (
        <Overlaying seen={[]}>
            <Composed
                ask={yes}
                clock={() => NOW}
                find={() => undefined}
                fleet={fleet}
                pages={[page]}
                tabs={[]}
            />
        </Overlaying>
    );
}

describe('refused', () => {
    test.each([
        ['Command post', post, '#/overview'],
        ['a machine', machine, '#/machine/tmp-desktop7-build/overview'],
    ] as const)(
        '%s shows a refusal, and tries again once the list was read',
        async (_, page, at) => {
            // Given - a restart refused on an old list
            const ran: string[] = [];
            const result = await component.render(
                drawn(page, at, refusing(ran, true)),
                async (visitor) => {
                    await visitor.click(button('Restart…'));
                    await visitor.see(content('It was refused.', { exact: false }));
                    await visitor.click(button('Try again'));
                    await visitor.see(content('Done it'));
                },
            );

            // Then - refused, the list read, the same act asked again, and nothing left in the way
            expect(ran).toStrictEqual(['machines.restart', 'read again', 'machines.restart']);
            expect(result.html.text).not.toContain('role="alert"');
        },
    );

    test('a list that could not be read again is said, and the act is not asked', async () => {
        // Given - a restart refused on an old list, and an engine that no longer answers
        const ran: string[] = [];
        await component.render(
            drawn(post, '#/overview', refusing(ran, true, false)),
            async (visitor) => {
                await visitor.click(button('Restart…'));
                await visitor.click(button('Try again'));
                await visitor.see(
                    content('The machines could not be read again. Nothing was done.', {
                        exact: false,
                    }),
                );
            },
        );

        // Then - one act, one read
        expect(ran).toStrictEqual(['machines.restart', 'read again']);
    });

    test('a refusal on a fresh list is said without a button that could not help', async () => {
        // Given - a restart the engine refuses for good
        const result = await component.render(
            drawn(post, '#/overview', refusing([], false)),
            async (visitor) => {
                await visitor.click(button('Restart…'));
                await visitor.see(content('It was refused.', { exact: false }));
            },
        );

        // Then - its sentence alone
        expect(result.html.text).toContain('role="alert"');
        expect(result.content.text).not.toContain('Try again');
    });

    test('a refusal longer than the page is read whole', async () => {
        // Given - a sentence no window holds on one line
        const said = 'Nothing was done, and this says why. '.repeat(12);
        let [right, edge] = [0, 0];
        await component.render(
            drawn(post, '#/overview', refusing([], false, true, said)),
            async (visitor) => {
                await visitor.click(button('Restart…'));
                await visitor.see(
                    content('Nothing was done, and this says why.', { exact: false }),
                );
                const told = document.querySelector('[role="alert"] .told > span:last-child');
                right = told?.getBoundingClientRect().right ?? Infinity;
                edge = document.querySelector('main')?.getBoundingClientRect().right ?? 0;
            },
        );

        // Then - it stays within the page
        expect(right).toBeLessThanOrEqual(edge);
    });

    test('a refusal said in the page is not said again in the corner of the window', async () => {
        // Given - the whole window, on an engine that refuses a restart
        globalThis.history.replaceState(null, '', '#/overview');
        const result = await component.render(
            <Overlaid clock={() => NOW} fleet={refusing([], false)} pages={[post]} tabs={[]} />,
            async (visitor) => {
                await visitor.click(button('Restart…'));
                await visitor.click(button('Restart'));
                await visitor.see(content('It was refused.', { exact: false }));
            },
        );

        // Then - one sentence, where the act was asked from
        expect(result.content.text.split('It was refused.')).toHaveLength(2);
        expect(result.html.text).not.toContain('act-result');
    });

    test('a next step that is a command is drawn with its Copy, and the voice says it without its marks', async () => {
        // Given - a refusal that ends in a line to run
        const said = 'The disk is full. Free it with `spwn storage free --on dev`.';
        const copied: string[] = [];
        const write = vi
            .spyOn(globalThis.navigator.clipboard, 'writeText')
            .mockImplementation(async (text) => {
                await Promise.resolve();
                copied.push(text);
            });
        const result = await component.render(
            drawn(post, '#/overview', refusing([], false, true, said)),
            async (visitor) => {
                await visitor.click(button('Restart…'));
                await visitor.click(button('Copy the command'));
                await visitor.see(content('Copied'));
            },
        );
        write.mockRestore();

        // Then - the line alone was copied, and no backtick is on screen
        expect(copied).toStrictEqual(['spwn storage free --on dev']);
        expect(result.html.text).toContain('<code>spwn storage free --on dev</code>');
        expect(result.content.text).not.toContain('`');
    });

    test('a plan that changed is read again by a button of that name', async () => {
        // Given - a window whose act was refused with a way to read it again
        const ran: Call[] = [];
        const fleet: Fleet = {
            ...fixture('drawn'),
            run: async (call) => {
                ran.push(call);
                return await Promise.resolve(
                    ran.length === 1
                        ? {
                              kind: 'refused',
                              offer: { call, verb: 'Plan again' },
                              said: 'The plan changed.',
                          }
                        : { kind: 'done', said: 'Done it' },
                );
            },
        };
        await component.render(drawn(machines, '#/machines', fleet), async (visitor) => {
            await visitor.click(field('Select Mac mini and its machines'));
            await visitor.click(button('Stop 2…'));
            // When - the first plan is stale and the owner asks for another
            await visitor.click(button('Plan again'));
            await visitor.see(content('Done it'));
        });

        // Then - the retry asks to stop the same two running machines and no others
        expect(ran.map(({ name, inputs }) => ({ name, inputs }))).toStrictEqual([
            {
                inputs: { names: ['domekitchen-linux', 'domekitchen-macos'] },
                name: 'machines.stop',
            },
            {
                inputs: { names: ['domekitchen-linux', 'domekitchen-macos'] },
                name: 'machines.stop',
            },
        ]);
    });
});
