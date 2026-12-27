import { button, content } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import {
    app,
    check,
    installs,
    KEY,
    SETTING,
} from '../../../../../outbound/engine/fleet/__tests__/drift.ts';
import { opened, RAN } from './opened.tsx';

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
    fix: 'spwn machinefile update --on domekitchen-linux',
    have: '22.1',
    latest: '24.0',
});
const PRESENT = app('bun', 'present', { have: '1.3', want: '1.3' });

const WHOLE = [RAN, RAN, RAN];
const ONE = WHOLE.map((one) => ({ ...one, part: '@spwn/jq', took: 20_000 }));
const DRIFT = { rows: [app('jq', 'absent')], steps: [installs('jq'), SETTING] };

const asked = async (lines: readonly object[]): Promise<string> => {
    const { text } = await opened({ ...DRIFT, lines }, async (visitor) => {
        await visitor.click(button('Install…'));
        await visitor.see(content('Repair jq?'));
    });
    return text;
};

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

    test('what a person did by hand is one quiet word on the row, its words and its repair under it', async () => {
        // Given - an app untouched, one whose file is gone and one changed by hand
        const made = {
            fix: 'Install the plugin again',
            why: '~/.a is gone',
        };
        const rows = [
            PRESENT,
            app('hushlogin', 'present', { handmade: { ...made, state: 'gone' } }),
            app('zsh', 'present', { handmade: { ...made, state: 'changed' } }),
        ];
        const tones: (string | undefined)[] = [];

        // When - the row of the first is unfolded
        const { text } = await opened({ rows }, async (visitor) => {
            for (const dot of document.querySelectorAll<HTMLElement>('.srow .dot')) {
                tones.push(dot.dataset.tone);
            }
            await visitor.click(button('hushlogin'));
            await visitor.see(content('Placed'));
        });

        // Then - each says its word in the quiet tone, no difference is counted, and nothing is offered to apply
        expect(tones).toStrictEqual(['off', 'off']);
        expect(text).toMatch(/hushlogin[^]*Removed by hand[^]*zsh[^]*Changed by hand/u);
        expect(text).toContain(made.why);
        expect(text).toContain(made.fix);
        expect(text).not.toMatch(/\d difference|Apply \d/u);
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
        expect(text).toMatch(
            /Updates every app[^]*spwn machinefile update --on domekitchen-linux/u,
        );
    });

    test('an app that moved is told how in the words of the engine, with nothing added to them', async () => {
        // Given - an app the plan cannot move, whose repair is a sentence
        const fix = 'remove it, then apply: an item moves only once removed';
        const { text } = await opened(
            { rows: [app('gh', 'changed', { fix })] },
            async (visitor) => {
                await visitor.click(button('gh', { exact: false }));
                await visitor.see(content('@spwn/gh'));
            },
        );

        // Then - the sentence stands alone, with no option of a command after it
        expect(text).toContain(fix);
        expect(text).not.toContain('--on');
    });

    test('the button of one app never runs a plan that has come to hold another', async () => {
        // Given - a button drawn for one app, and a plan that has turned to another since
        const steps = [installs('jq'), SETTING];
        const rows = [app('jq', 'absent'), app('gh', 'absent')];
        const { engine } = await opened({ rows, steps }, async (visitor) => {
            await visitor.see(button('Install…'));
            steps.splice(0, 1, installs('gh'));
            await visitor.click(button('Install…'));
            await visitor.see(content('jq can no longer be repaired alone', { exact: false }));
        });

        // Then - nothing is asked of the machine
        expect(engine.of('machinefile.apply')).toHaveLength(0);
    });

    test('the ring is never full beside what was not read, and says how many', async () => {
        // Given - one app there, two not read, then one there and a setting that differs
        const unread = await opened({
            rows: [PRESENT, app('jq', 'unknown'), app('gh', 'unknown')],
        });
        const other = await opened({ rows: [PRESENT, KEY], steps: [SETTING] });

        // Then - each says what keeps it from being full
        expect(unread.text).toMatch(/1\/3 met\s*2 not read/u);
        expect(other.text).toMatch(/1\/2 met\s*1 setting differs/u);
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
        expect(text).toContain('This machine is stopped.');
        expect(engine.of('machinefile.list')).toHaveLength(0);
        expect(engine.of('machinefile.plan')).toHaveLength(0);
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

    test('the question of one app is timed by the past runs of that app alone', async () => {
        // Given - one app missing, with three past runs of the whole, then three of that app too

        // Then - the whole teaches nothing about it, and its own runs do
        await expect(asked(WHOLE)).resolves.not.toContain('Usually takes');
        await expect(asked([...WHOLE, ...ONE])).resolves.toMatch(/Usually takes about 20\s?s/u);
    });

    test('a sign in is a button with its command behind it, and one made in a terminal is a sentence', async () => {
        // Given - a service Spwn signs in to, and one that asks its questions in a terminal
        const fix = 'Sign in on the machine with `gh auth login`.';
        const claude = check('claude-auth', 'needs a look', {
            fix: 'Sign in on the machine with `claude`.',
            have: 'signed out',
            want: 'signed in',
        });
        const { text } = await opened(
            { rows: [{ ...SIGNED_OUT, fix }, claude] },
            async (visitor) => {
                await visitor.see(button('Sign in…'));
                await visitor.click(button('GitHub sign-in'));
                await visitor.see(content('If that is not enough'));
            },
        );

        // Then - each is said as a sentence, with no mark of a command
        expect(text).toMatch(/Sign in on the machine with\s*claude/u);
        expect(text).not.toMatch(/`|In Sign in/u);
    });
});
