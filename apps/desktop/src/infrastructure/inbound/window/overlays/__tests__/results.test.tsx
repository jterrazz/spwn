import { button, component, content, field } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet, Ran } from '../../../../../application/fleet/gateway.ts';
import type { Call } from '../../../../../application/fleet/model.ts';
import type { Pending } from '../../../../../application/fleet/read.ts';
import {
    clock,
    FLEET,
    heard,
    holding,
    line,
} from '../../../../outbound/engine/fleet/__tests__/bench.ts';
import { told } from '../../../../outbound/engine/fleet/__tests__/told.ts';
import { engineFleet } from '../../../../outbound/engine/fleet/fleet.ts';
import { actsOf } from '../../../../outbound/engine/watched.ts';
import { module as devices } from '../../pages/devices/page.tsx';
import { Choices } from '../../pages/extensions/choices.tsx';
import { Overlaid, useOverlays } from '../overlaid.tsx';
import { useResults } from '../results.tsx';
import { fleetOf, NOW } from './world.ts';

const choices: NonNullable<Fleet['choices']> = (read) => {
    read({
        kind: 'read',
        at: 1,
        kept: false,
        value: [
            {
                name: 'timezone',
                machines: [{ machine: 'lab', from: 'machine', pending: true, unknown: false }],
            },
        ],
    });
    return () => undefined;
};

// value: what a result leads on to, in a window that neither copies nor acts.
const LEADING = { copy: () => undefined, images: undefined, perform: () => undefined };

function Page() {
    const overlays = useOverlays();
    return (
        <>
            <h1>Machines</h1>
            <Choices follow={choices} />
            <button
                onClick={(event) => {
                    overlays.menu('mac-mini-old', event.currentTarget);
                }}
                type="button"
            >
                Menu
            </button>
        </>
    );
}

async function visible({ verb, said }: { verb: string; said: string }) {
    // Given - the engine returns a short result for an action in the current window
    globalThis.history.replaceState(null, '', verb === 'Link' ? '#/devices' : '#/machines');
    const base = fleetOf();
    const fleet: Fleet = {
        ...base,
        source: 'engine',
        built: () => true,
        run: async () => ({ kind: said === 'Reached lab' ? 'done' : 'refused', said }),
    };
    let visibleText;
    let live;

    // When - submit the action from the page that offers it
    await component.render(
        <Overlaid
            clock={() => NOW}
            fleet={fleet}
            pages={[devices, { Page, routes: ['machines'] }]}
            tabs={[]}
        />,
        async (visitor) => {
            if (verb === 'Link') {
                await visitor.click(button('Add a device…'));
                await visitor.fill(field('Device name'), 'lab');
                await visitor.click(button('Continue →'));
            } else if (verb === 'Try again') {
                await visitor.click(button('Menu'));
                await visitor.see(content('Open full Journal'));
                await visitor.click(content('Try again'));
            } else if (verb === 'Set') {
                await visitor.click(content('Change a setting…'));
                const level = document.querySelector<HTMLSelectElement>(
                    'select[aria-label="Level"]',
                );
                if (!level) {
                    throw new Error('Missing Level');
                }
                level.value = 'shared';
                level.dispatchEvent(new Event('change', { bubbles: true }));
                await visitor.fill(field('New value'), 'UTC');
                await visitor.click(button('Set…'));
            } else {
                document.querySelector<HTMLElement>('.choice > summary')?.click();
                await visitor.click(button('Refresh… lab'));
            }
            if (verb !== 'Try again') {
                await visitor.click(button(verb, { exact: true }));
            }
            await visitor.see(button('Dismiss'));
            visibleText = document.querySelector('aside[aria-label="Action result"]')?.textContent;
            await visitor.click(button('Dismiss'));
            await visitor.see(content(said));
            live = document.querySelector('#live')?.textContent;
        },
    );

    // Then - the visible result and the live announcement agree with the engine
    expect(visibleText).toContain(said);
    expect(live).toBe(said);
}
function Result({ source, store }: { source: Fleet; store: (ran: Ran) => void }) {
    const [fleet, result] = useResults(source);
    const rebuild = async () => {
        store(
            await fleet.run(
                { name: 'machines.rebuild', inputs: { machine: 'm1' } },
                { kind: 'typed', name: 'm1' },
            ),
        );
    };
    return (
        <>
            <button
                onClick={() => {
                    void rebuild();
                }}
                type="button"
            >
                Rebuild
            </button>
            {result(LEADING)}
        </>
    );
}

type Acts = readonly (readonly [string, Call])[];

const CHECKS: Acts = ['m1', 'm2'].map((machine) => [
    `Check ${machine}`,
    { name: 'checks.run', inputs: { machine } },
]);

// value: a stop, a start of the same machine, and the start of another.
const POWERS: Acts = [
    ['Stop m1', { name: 'machines.stop', inputs: { names: ['m1'] } }],
    ['Start m1', { name: 'machines.start', inputs: { name: 'm1' } }],
    ['Start m2', { name: 'machines.start', inputs: { name: 'm2' } }],
    ['Stop both', { name: 'machines.stop', inputs: { names: ['m1', 'm2'] } }],
    ['Set m1', { name: 'config.set', inputs: { name: 'm1', value: 'on' } }],
];

type Checking = { acts?: Acts; source: Fleet; store: (ran: Ran) => void };

function Checks({ acts = CHECKS, source, store }: Checking) {
    const [fleet, result] = useResults(source);
    const check = async (call: Call) => {
        store(await fleet.run(call, { kind: 'yes' }));
    };
    return (
        <>
            {acts.map(([word, call]) => (
                <button
                    key={word}
                    onClick={() => {
                        void check(call);
                    }}
                    type="button"
                >
                    {word}
                </button>
            ))}
            {result(LEADING)}
        </>
    );
}

// value: a fleet whose engine answers later and whose acts are wired, with the notice its window would draw.
function answeringLater() {
    const engine = holding();
    const timer = clock();
    const fleet = engineFleet({ acts: actsOf(), timer, transport: engine.transport });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    engine.of('devices.list')[0]?.tell(line({ answer: { devices: [] } }));
    for (const one of engine.of('machines.show')) {
        one.tell(line({ answer: { cpus: 4, memory: 8192 } }));
    }
    let notice: Pending | undefined;
    fleet.waiting?.((read) => {
        notice = read;
    });
    return { engine, fleet, notice: () => notice, timer };
}

const noticed = (): readonly string[] =>
    [...document.querySelectorAll('.act-result > span')].map((one) => one.textContent);

const verdict = (says: string) => line({ answer: { verdict: { says } } });

// value: what the engine says of a Mac that gives no answer (packages/core/engine/device, `reach`).
describe('results', () => {
    test('an act on a machine takes away the older notice about it, and no notice of another', async () => {
        // Given - a machine whose stop is said, and starts that do not end
        const { promise } = Promise.withResolvers<Ran>();
        const source: Fleet = {
            ...fleetOf(),
            run: async (call) =>
                call.name === 'machines.stop'
                    ? { kind: 'done', said: 'Stopped m1' }
                    : await promise,
        };
        const notices: (readonly string[])[] = [];

        // When - a setting that bears its name is set, another machine starts, then the same one
        await component.render(
            <Checks acts={POWERS} source={source} store={() => undefined} />,
            async (visitor) => {
                await visitor.click(button('Stop m1'));
                await visitor.see(content('Stopped m1'));
                for (const act of ['Set m1', 'Start m2', 'Start m1']) {
                    await visitor.click(button(act));
                    notices.push(noticed());
                }
            },
        );

        // Then - it stays through the first two and leaves at the third
        expect(notices).toStrictEqual([['Stopped m1'], ['Stopped m1'], []]);
    });

    test('a refusal nobody has read stays through other acts, and leaves once the same act succeeds', async () => {
        // Given - a stop of two machines refused at first, and starts that succeed
        let stops = 0;
        const source: Fleet = {
            ...fleetOf(),
            run: async (call) => {
                await Promise.resolve();
                stops += call.name === 'machines.stop' ? 1 : 0;
                return call.name === 'machines.stop' && stops === 1
                    ? { kind: 'refused', said: 'm1 is in use.' }
                    : { kind: 'done', said: `Done ${call.name}` };
            },
        };
        const notices: (readonly string[])[] = [];

        // When - one of the two starts, then both are stopped again
        await component.render(
            <Checks acts={POWERS} source={source} store={() => undefined} />,
            async (visitor) => {
                await visitor.click(button('Stop both'));
                await visitor.see(content('m1 is in use.'));
                await visitor.click(button('Start m2'));
                await visitor.see(content('Done machines.start'));
                notices.push(noticed());
                await visitor.click(button('Stop both'));
                await visitor.see(content('Done machines.stop'));
                notices.push(noticed());
            },
        );

        // Then - both are there to read, then the last success alone
        expect(notices).toStrictEqual([
            ['Done machines.start', 'm1 is in use.'],
            ['Done machines.stop'],
        ]);
    });

    test('two checks at once each tell their own answer, whatever page is opened meanwhile', async () => {
        // Given - a second check pressed while the first still runs, then another page
        const { engine, fleet } = answeringLater();
        const returned: Ran[] = [];
        const store = (ran: Ran) => {
            returned.push(ran);
        };
        const checks = () => engine.of('checks.run');
        await component.render(<Checks source={fleet} store={store} />, async (visitor) => {
            await visitor.click(button('Check m1'));
            await visitor.click(button('Check m2'));
            globalThis.dispatchEvent(new Event('hashchange'));
            checks()[1]?.tell(verdict('2 of 2 pass'));
            await visitor.see(content('tmp-bench9 · 2 of 2 pass'));
            checks()[0]?.tell(verdict('3 of 3 pass'));
            await visitor.see(content('domekitchen-linux · 3 of 3 pass'));
        });

        // Then - neither was cancelled
        expect(returned).toStrictEqual([
            { kind: 'done', said: 'tmp-bench9 · 2 of 2 pass' },
            { kind: 'done', said: 'domekitchen-linux · 3 of 3 pass' },
        ]);
    });

    test('a slow check asked again answers the one who pressed first', async () => {
        // Given - a check slow enough to offer its retry
        const { engine, fleet, notice, timer } = answeringLater();
        const returned: Ran[] = [];
        const store = (ran: Ran) => {
            returned.push(ran);
        };
        await component.render(<Checks source={fleet} store={store} />, async (visitor) => {
            await visitor.click(button('Check m1'));
            timer.pass(4000);
            const press = notice()?.retry;
            press?.();
            engine.of('checks.run')[1]?.tell(verdict('3 of 3 pass'));
            await visitor.see(content('domekitchen-linux · 3 of 3 pass'));
        });

        // Then - one answer, and no word of a review
        expect(engine.of('checks.run').map((one) => one.hung())).toStrictEqual([true, true]);
        expect(returned).toStrictEqual([{ kind: 'done', said: 'domekitchen-linux · 3 of 3 pass' }]);
    });

    test('a check with no answer keeps its retry until another page is opened', async () => {
        // Given - a check past its deadline
        const { fleet, notice, timer } = answeringLater();
        const kinds: (string | undefined)[] = [];
        await component.render(
            <Checks source={fleet} store={() => undefined} />,
            async (visitor) => {
                await visitor.click(button('Check m1'));
                timer.pass(32_000);
                await visitor.see(content('No response.'));
                kinds.push(notice()?.kind);
                globalThis.dispatchEvent(new Event('hashchange'));
                kinds.push(notice()?.kind);
            },
        );

        // Then - the offer leaves with the page it was made on
        expect(kinds).toStrictEqual(['unread', undefined]);
    });

    test('a stale rebuild request is refused visibly without reaching the transport', async () => {
        // Given - a formerly valid local call and exact typed word
        const { engine, fleet } = told();
        const returned: Ran[] = [];
        const before = engine.asked.length;
        let displayed;
        await component.render(
            <Result
                source={fleet}
                store={(ran) => {
                    returned.push(ran);
                }}
            />,
            async (visitor) => {
                await visitor.click(button('Rebuild'));
                await visitor.see(button('Dismiss'));
                displayed = document.querySelector(
                    'aside[aria-label="Action result"] span',
                )?.textContent;
            },
        );
        // Then - the reason is visible and no engine request was sent
        const said = 'Not available yet.';
        expect(engine.asked.slice(before)).toStrictEqual([]);
        expect(returned).toStrictEqual([{ kind: 'refused', said }]);
        expect(displayed).toBe(said);
    });

    test.each([
        {
            verb: 'Set',
            said: 'Shared timezone choice saved · dev applied · lab pending (stopped) · bad failed (plugin.failed)',
        },
        { verb: 'Refresh', said: 'timezone · lab pending (stopped)' },
        { verb: 'Link', said: 'device.link.failed' },
        { verb: 'Try again', said: 'lab is offline' },
        { verb: 'Try again', said: 'Reached lab' },
    ])('shows and announces what $verb became: $said', visible);
});
