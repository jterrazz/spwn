import { button, component, content, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import {
    clock,
    FLEET,
    holding,
    lined,
} from '../../../../../outbound/engine/fleet/__tests__/bench.ts';
import {
    app,
    check,
    drifting,
    installs,
    SETTING,
} from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import { engineFleet } from '../../../../../outbound/engine/fleet/fleet.ts';
import { Overlaid } from '../../../overlays/overlaid.tsx';
import { module as page } from '../../../pages/machine/page.tsx';
import { module } from '../tab.tsx';

type Visitor = Parameters<NonNullable<Parameters<typeof component.render>[1]>>[0];
type World = ReturnType<Parameters<typeof drifting>[1]>;
type Said = Partial<Omit<World, 'machines'>> & { readonly at?: string };

const RAN = {
    actor: 'you',
    at: '2026-12-13T09:00:00Z',
    call: 'machinefile.apply',
    outcome: 'done',
    target: 'development-linux',
    took: 120_000,
};

// value: the page of a machine on its Machinefile tab, in the whole window, from answers of an engine.
async function opened(
    { at = 'm1', ...world }: Said,
    look: (visitor: Visitor) => Promise<void> = async () => undefined,
) {
    globalThis.history.replaceState(null, '', `#/machine/${at}/machinefile`);
    const engine = holding();
    const { machines } = FLEET;
    const transport = lined(
        drifting(engine.transport, () => ({ machines, rows: [], steps: [], ...world })),
    );
    const timer = clock();
    const fleet = engineFleet({ timer, transport });
    let text = '';
    await component.render(
        <Overlaid
            clock={() => timer.now?.().getTime() ?? 0}
            fleet={fleet}
            pages={[page]}
            tabs={[module]}
        />,
        async (visitor) => {
            await visitor.see(heading(at === 'm1' ? 'development-linux' : 'tmp-bench4'));
            await look(visitor);
            text = document.body.textContent ?? '';
        },
    );
    return { engine, text };
}

const verbs = (): number =>
    [...document.querySelectorAll('main button')].filter((one) =>
        /^(?:Install|Repair)…/u.test(one.textContent ?? ''),
    ).length;

const TITLED = [
    {
        checks: { 'github-auth': 'GitHub sign-in' },
        name: '@spwn/gh',
        summary: 'GitHub.',
        title: 'GitHub CLI',
    },
    { name: '@spwn/node', summary: 'JavaScript.', title: 'Node.js' },
];
const SIGNED_OUT = check('github-auth', 'needs a look', {
    have: 'signed out',
    signin: 'gh',
    want: 'signed in',
});
const OLD = app('node', 'outdated', {
    fix: 'spwn machinefile update',
    have: '22.1',
    latest: '24.0',
});
const PRESENT = app('bun', 'present', { have: '1.3', want: '1.3' });

describe('apps', () => {
    test('each app says in one word whether it is there, missing, old or not read', async () => {
        // Given - one app in each state, and one the machine holds that its file no longer names
        const { text } = await opened({
            rows: [
                PRESENT,
                app('jq', 'absent'),
                app('node', 'outdated', { have: '22.1', latest: '24.0' }),
                app('gh', 'changed'),
                app('time-machine', 'unknown'),
                app('ripgrep', 'extra'),
            ],
            steps: [installs('jq'), installs('gh')],
        });

        // Then - by the names a person knows, with no name of a package file
        expect(text).toMatch(/jq[^]*Missing[^]*node[^]*Old version[^]*gh[^]*Changed/u);
        expect(text).toMatch(/Time machine[^]*Not read/u);
        expect(text).toMatch(/Left over, no longer in its Machinefile: ripgrep/u);
        expect(text).toContain('1 installed');
        expect(text).not.toContain('@spwn/');
    });

    test('an app has its own button only when the engine ties a step to it alone', async () => {
        // Given - two apps missing
        const rows = [app('jq', 'absent'), app('gh', 'absent')];
        const counted: number[] = [];
        const count = async (): Promise<void> => {
            counted.push(verbs());
        };

        // When - the plan is about one of the two, then about both
        await opened({ rows, steps: [installs('jq'), SETTING] }, count);
        await opened({ rows, steps: [installs('jq'), installs('gh')] }, count);

        // Then - one button, then none
        expect(counted).toStrictEqual([1, 0]);
    });

    test('one app is installed by the key of its step, after the question of the plan it drew', async () => {
        // Given - one app missing and a setting that differs
        const { engine } = await opened(
            { rows: [app('jq', 'absent')], steps: [installs('jq'), SETTING] },
            async (visitor) => {
                await visitor.click(button('Install…'));
                await visitor.see(content('Repair jq?'));
                await visitor.click(button('Repair', { exact: false }));
            },
        );

        // Then - only that key is planned and applied, on the plan that was seen
        expect(engine.of('machinefile.plan').map((one) => one.input)).toContainEqual({
            machine: 'm1',
            only: 'plugins',
        });
        expect(engine.of('machinefile.apply').map((one) => one.input)).toStrictEqual([
            { only: 'plugins', seen: 'bbbbbbbbbbbbbbbb' },
        ]);
    });

    test('the header applies every change of the plan, and says how long that usually takes', async () => {
        // Given - two changes, and three past runs
        const lines = [RAN, RAN, RAN];
        const { text } = await opened(
            { lines, rows: [app('jq', 'absent')], steps: [installs('jq'), SETTING] },
            async (visitor) => {
                await visitor.click(button('Apply 2 changes…'));
                await visitor.see(content('Usually takes about', { exact: false }));
            },
        );

        // Then - the question carries the time of the whole act
        expect(text).toMatch(/Usually takes about 2\s?min/u);
    });

    test('the question of one app gives no time, since past runs only time the whole act', async () => {
        // Given - one app missing, and three past runs of the whole Machinefile
        const { text } = await opened(
            {
                lines: [RAN, RAN, RAN],
                rows: [app('jq', 'absent')],
                steps: [installs('jq'), SETTING],
            },
            async (visitor) => {
                await visitor.click(button('Install…'));
                await visitor.see(content('Repair jq?'));
            },
        );

        // Then - nothing is said of how long it takes
        expect(text).not.toContain('Usually takes');
    });

    test('with too few past runs the question gives no time', async () => {
        // Given - two past runs
        const { text } = await opened(
            { lines: [RAN, RAN], rows: [app('jq', 'absent')], steps: [installs('jq'), SETTING] },
            async (visitor) => {
                await visitor.click(button('Apply 2 changes…'));
                await visitor.see(content('Apply its Machinefile', { exact: false }));
            },
        );

        // Then - nothing is invented
        expect(text).not.toContain('Usually takes');
    });

    test('a machine that matches its file offers nothing to apply', async () => {
        // Given - its one app there, and a plan with no step
        const { text } = await opened({ rows: [PRESENT] });

        // Then - its app passes, with no change
        expect(text).toContain('1 installed');
        expect(text).not.toMatch(/Apply \d/u);
    });

    test('an old version and a sign in are not changes to apply, whatever the list holds', async () => {
        // Given - an old app and a failed sign in, first alone, then with one app the plan installs
        const rows = [OLD, SIGNED_OUT];
        const alone = await opened({ rows });
        const with1 = await opened({
            rows: [...rows, app('jq', 'absent')],
            steps: [installs('jq')],
        });

        // Then - the number is the plan's, and there is no button when the plan is empty
        expect(alone.text).not.toMatch(/Apply \d/u);
        expect(with1.text).toContain('Apply 1 change…');
    });

    test('an old version says who updates it, and never offers to repair it', async () => {
        // Given - an old app that a step of the plan names
        const { text } = await opened({ rows: [OLD], steps: [installs('node')] }, async () => {
            expect(verbs()).toBe(0);
        });

        // Then - its row says so in plain words, and the command stays folded
        expect(text).toContain('Update it in a terminal');
        expect(text).not.toContain('spwn machinefile update');
    });

    test('an unfolded old app gives the command for that machine and its key', async () => {
        // Given - the row of an old app, unfolded
        const { text } = await opened({ library: TITLED, rows: [OLD] }, async (visitor) => {
            await visitor.click(button('Node.js', { exact: false }));
            await visitor.see(content('@spwn/node'));
        });

        // Then - the command names the machine, so that it never runs on this Mac by mistake
        expect(text).toContain('spwn machinefile update --on development-linux');
    });

    test('a machine being read for the first time is said to be checked', async () => {
        // Given - a machine that runs and whose file has not come
        const { text } = await opened({ silent: ['machinefile.list'] });

        // Then - it is being checked
        expect(text).toContain('Checking…');
    });

    test('a failed sign in is met by signing in to the service it names', async () => {
        // Given - a check that names its service
        const { engine } = await opened({ rows: [SIGNED_OUT] }, async (visitor) => {
            await visitor.click(button('Sign in…'));
            await visitor.click(button('Sign in', { exact: true }));
        });

        // Then - that service is asked, on that machine
        expect(engine.of('accounts.sign-in').map((one) => one.input)).toMatchObject([
            { service: 'gh' },
        ]);
    });

    test('a sign in and an app stand under their titles, and the sign in says one thing', async () => {
        // Given - a Library that titles both
        const rows = [app('gh', 'absent'), SIGNED_OUT];
        const { text } = await opened({ library: TITLED, rows }, async () => {
            expect(document.querySelectorAll('.srow .og')).toHaveLength(0);
        });

        // Then - no key is drawn, and what was read does not repeat the state
        expect(text).toMatch(/GitHub CLI[^]*GitHub sign-in[^]*Signed out/u);
        expect(text).not.toMatch(/github-auth|@spwn\/|Failed|signed (?:in|out)/u);
    });

    test('a machine at rest is not read, and says how to see it', async () => {
        // Given - a machine that is not running
        const { engine, text } = await opened({ at: 'm2' });

        // Then - nothing is asked of it
        expect(text).toContain('tmp-bench4 is not running.');
        expect(engine.of('machinefile.list')).toHaveLength(0);
        expect(engine.of('machinefile.plan')).toHaveLength(0);
    });
});
