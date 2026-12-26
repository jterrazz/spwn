import { button, component, content, heading } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Ran } from '../../../../../application/fleet/gateway.ts';
import type { Shell } from '../../../../../application/gateway/shell.ts';
import { working } from '../../../../../application/gateway/work.ts';
import type { Work } from '../../../../../application/gateway/work.ts';
import {
    clock as fakeClock,
    heard,
    holding,
    line,
    FLEET as listed,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { Cut } from '../../parts/dated.tsx';
import { Composed } from '../composed.tsx';
import { usePage, useRead } from '../context.tsx';
import type { PageModule } from '../modules.ts';
import { FLEET } from './shown.ts';

const APP: Shell = {
    allow: () => undefined,
    app: 'Spwn Next',
    drawn: () => undefined,
    keep: () => undefined,
    kept: () => undefined,
    system: 'macos',
};

function Reading(): ReactElement {
    const { clock, fleet, route, shell } = usePage();
    const devices = useRead(fleet.devices);
    const count = devices.kind === 'read' ? devices.value.length : 0;
    return (
        <>
            <h1>{`${String(count)} devices at ${String(clock())} on ${route.page} in ${shell?.app ?? 'no app'}`}</h1>
            <Cut />
        </>
    );
}

function Failing(): ReactElement {
    const { begin } = usePage();
    return (
        <>
            <h1>Machines</h1>
            <button
                onClick={() => {
                    begin(async () => {
                        await Promise.resolve();
                        throw new Error('The engine refused the stop.');
                    });
                }}
                type="button"
            >
                Stop
            </button>
        </>
    );
}

const rows = () => Array.from(document.querySelectorAll('.notice'), (one) => one.textContent);

function composed(
    Page: () => ReactElement,
    held: { readonly shell?: Shell; readonly work?: Work } = {},
): ReactElement {
    const pages: readonly PageModule[] = [{ Page, routes: ['machines'] }];
    return (
        <Composed
            clock={() => 7}
            find={() => undefined}
            fleet={FLEET}
            pages={pages}
            tabs={[]}
            {...held}
        />
    );
}

describe('context', () => {
    test('a stalled revalidation keeps the page mounted with an active retry outside it', async () => {
        // Given - the shell and page share a watch that goes silent after an action
        globalThis.history.replaceState(null, '', '#/machines');
        const timer = fakeClock();
        const engine = holding();
        const acts = actsOf();
        const fleet = engineFleet({ timer, transport: engine.transport, acts });
        const watches = () => engine.of('machines.list');
        const states: boolean[] = [];
        const result = await component.render(
            <Composed
                clock={() => 7}
                find={() => undefined}
                fleet={fleet}
                pages={[{ Page: Reading, routes: ['machines'] }]}
                tabs={[]}
            />,
            async (visitor) => {
                await visitor.see(heading('0 devices at 7 on machines in no app'));
                watches()[0]?.tell(line({ answer: listed }));
                await visitor.see(heading('1 devices at 7 on machines in no app'));
                const page = document.querySelector('main h1');
                acts.answered();
                timer.pass(32_000);
                await visitor.see(button('Try again'));
                states.push(page?.closest('[inert]') !== null, fleet.built('machines.start'));
                await visitor.click(button('Try again'));
                watches()[2]?.tell(line({ answer: listed }));
                await visitor.gone(content('as of'));
                states.push(
                    page === document.querySelector('main h1'),
                    page?.closest('[inert]') === null,
                );
            },
        );
        // Then - the same page, open as it names no guest, its acts pressable all along
        expect(states).toStrictEqual([false, true, true, true]);
        expect(watches()).toHaveLength(3);
        expect(watches()[1]?.hung()).toBe(true);
        expect(result.errors.text).toBe('');
    });

    test('a first list that fails says why and offers one retry above the open page', async () => {
        // Given - an engine that answers nothing but a failure of its first list
        globalThis.history.replaceState(null, '', '#/machines');
        const timer = fakeClock();
        const engine = holding();
        const fleet = engineFleet({ timer, transport: engine.transport });
        const watches = () => engine.of('machines.list');
        const failure = { code: 'machine.host-failed', when: 'the host is unplugged' };
        const result = await component.render(
            <Composed
                clock={() => 7}
                find={() => undefined}
                fleet={fleet}
                pages={[{ Page: Reading, routes: ['machines'] }]}
                tabs={[]}
            />,
            async (visitor) => {
                await visitor.see(heading('0 devices at 7 on machines in no app'));
                watches()[0]?.tell(line({ failure }));
                await visitor.see(
                    content('The machines could not be read: the host is unplugged.'),
                );
                await visitor.click(button('Try again'));
                watches()[1]?.tell(line({ answer: listed }));
                await visitor.see(heading('1 devices at 7 on machines in no app'));
                await visitor.gone(button('Try again'));
            },
        );

        // Then - one press asked once
        expect(watches()).toHaveLength(2);
        expect(result.errors.text).toBe('');
    });

    test('an act that lasts and a read that fails are one line, the read behind a count', async () => {
        // Given - the devices read, an act sent, and one read of the page that never answers
        globalThis.history.replaceState(null, '', '#/machines');
        const timer = fakeClock();
        const engine = holding();
        const fleet = engineFleet({ acts: actsOf(), timer, transport: engine.transport });
        const drawn: (readonly (null | string)[])[] = [];
        await component.render(
            <Composed
                clock={() => 7}
                find={() => undefined}
                fleet={fleet}
                pages={[{ Page: Reading, routes: ['machines'] }]}
                tabs={[]}
            />,
            async (visitor) => {
                engine.of('machines.list')[0]?.tell(line({ answer: listed }));
                engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));
                for (const one of engine.of('machines.show')) {
                    one.tell(line({ answer: { cpus: 4, memory: 8192 } }));
                }
                await visitor.see(heading('1 devices at 7 on machines in no app'));
                heard(fleet.extensions);
                void fleet.run({ inputs: { at: '03:00' }, name: 'upkeep.set' }, { kind: 'yes' });
                timer.pass(4000);
                await visitor.click(button('1 more'));
                await visitor.see(button('Read again'));
                drawn.push(rows());
                timer.pass(28_000);
                await visitor.see(content('The engine did not answer', { exact: false }));
                drawn.push(rows());
                await visitor.click(button('1 more'));
                await visitor.gone(button('Read again'));
                drawn.push(rows());
            },
        );

        // Then - nothing offers to try again beside the words of the act
        expect(drawn).toStrictEqual([
            [
                'Waiting for the engine to finish.1 more',
                'This page is taking longer than usual to read.Read again',
            ],
            [
                'Still waiting. The action may be running. Do not repeat it.1 more',
                'The engine did not answer for all of this page.Read again',
            ],
            ['Still waiting. The action may be running. Do not repeat it.1 more'],
        ]);
    });

    test('a sign-in that never ends can be left from its notice', async () => {
        // Given - the devices read, and a sign-in whose service waits for an answer
        globalThis.history.replaceState(null, '', '#/machines');
        const timer = fakeClock();
        const engine = holding();
        const fleet = engineFleet({ acts: actsOf(), timer, transport: engine.transport });
        const inputs = { account: 'npm', on: 'm1' };
        const left: Ran[] = [];
        await component.render(
            <Composed
                clock={() => 7}
                find={() => undefined}
                fleet={fleet}
                pages={[{ Page: Reading, routes: ['machines'] }]}
                tabs={[]}
            />,
            async (visitor) => {
                engine.of('machines.list')[0]?.tell(line({ answer: listed }));
                await visitor.see(heading('1 devices at 7 on machines in no app'));
                const run = fleet.run({ inputs, name: 'accounts.sign-in' }, { kind: 'yes' });
                timer.pass(32_000);
                await visitor.click(button('Stop waiting'));
                left.push(await run);
                await visitor.gone(button('Stop waiting'));
            },
        );

        // Then - it is over for the window, and said to be running still
        expect(left[0]?.said).toContain('It may still be running there.');
        expect(engine.of('accounts.sign-in')[0]?.hung()).toBe(true);
    });

    test('a list of the other devices that fails says so, and never that the machines did', async () => {
        // Given - this device read, the others refused
        globalThis.history.replaceState(null, '', '#/machines');
        const engine = holding();
        const fleet = engineFleet({
            acts: actsOf(),
            timer: fakeClock(),
            transport: engine.transport,
        });
        const failure = { code: 'device.broken', when: 'the list is locked' };
        const result = await component.render(
            <Composed
                clock={() => 7}
                find={() => undefined}
                fleet={fleet}
                pages={[{ Page: Reading, routes: ['machines'] }]}
                tabs={[]}
            />,
            async (visitor) => {
                engine.of('machines.list')[0]?.tell(line({ answer: listed }));
                engine.of('devices.list')[0]?.tell(line({ failure }));
                await visitor.see(
                    content('Your other devices could not be read: the list is locked'),
                );
                await visitor.click(button('Try again'));
                engine
                    .of('devices.list')[1]
                    ?.tell(line({ answer: { devices: [], linked: [{ name: 'lab' }] } }));
                await visitor.see(heading('2 devices at 7 on machines in no app'));
                await visitor.gone(button('Try again'));
            },
        );

        // Then - the page was never closed, and nothing else was asked again
        expect(engine.of('machines.list')).toHaveLength(1);
        expect(result.errors.text).toBe('');
    });

    test('a page reads the fleet, the clock, its route and the shell of the app through the one page context', async () => {
        // Given - the window composed on the fixture and on the shell of the app, on Machines
        globalThis.history.replaceState(null, '', '#/machines');
        const result = await component.render(
            composed(Reading, { shell: APP }),
            async (visitor) => {
                await visitor.see(heading('3 devices at 7 on machines in Spwn Next'));
            },
        );

        // Then - nothing was said wrong
        expect(result.errors.text).toBe('');
    });

    test('a press whose work fails is said in the live region when the composition handed no work', async () => {
        // Given - Machines, whose stop fails, on a composition that holds no work of its own
        globalThis.history.replaceState(null, '', '#/machines');
        const result = await component.render(composed(Failing), async (visitor) => {
            // When - the owner presses it
            await visitor.click(button('Stop'));

            await visitor.see(content('The engine refused the stop.'));
        });

        // Then - the failure reached the live region, never dropped
        expect(result.html.text).toMatch(/role="status">The engine refused the stop\.</u);
    });

    test("a press is begun in the composition's work, which keeps it and is told its failure", async () => {
        // Given - Machines, whose stop fails, on a composition that holds its own work
        globalThis.history.replaceState(null, '', '#/machines');
        const told: string[] = [];
        const work = working((error) => {
            told.push(error instanceof Error ? error.message : String(error));
        });
        const result = await component.render(composed(Failing, { work }), async (visitor) => {
            // When - the owner presses it, and the work settles
            await visitor.click(button('Stop'));
            await work.settled();
        });

        // Then - the composition was told the failure, and the window said nothing in its place
        expect(told).toStrictEqual(['The engine refused the stop.']);
        expect(result.html.text).not.toContain('The engine refused the stop.');
    });
});
