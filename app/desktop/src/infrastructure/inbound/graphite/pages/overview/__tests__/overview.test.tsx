import { button, component, content, field, heading, link } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import { pinnedToUtc } from '../../../../../../application/fleet/__tests__/zone.ts';
import type { Act, Ask } from '../../../../../../application/fleet/acts.ts';
import type { Answer } from '../../../../../../application/fleet/gateway.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import { FIXED_NOW } from '../../../../../outbound/fixture/state.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';

function at(hash: string): void {
    globalThis.history.replaceState(null, '', hash);
}

// value: what an ask heard, and the answer it gives every act: yes, or nothing for a cancel.
function asking(answer: Answer | undefined): { readonly asked: Act[]; readonly ask: Ask } {
    const asked: Act[] = [];
    return {
        ask: async (act) => {
            asked.push(act);
            await Promise.resolve();
            return answer;
        },
        asked,
    };
}

function windowAt(hash: string, variant: Variant = 'drawn', ask?: Ask): ReactElement {
    at(hash);
    const fleet = fixtureFleet({
        timer: {
            after: (_ms, then) => {
                const waiting = globalThis.setTimeout(then, 0);
                return () => {
                    globalThis.clearTimeout(waiting);
                };
            },
            now: () => new Date(FIXED_NOW),
        },
        variant,
    });
    return (
        <Composed
            {...(ask === undefined ? {} : { ask })}
            clock={() => FIXED_NOW}
            find={() => undefined}
            fleet={fleet}
            pages={[module]}
            tabs={[]}
        />
    );
}

describe('command post', () => {
    pinnedToUtc();

    test('says what needs the owner now, the summary, the room on each device and the jobs to spawn', async () => {
        // Given - the Command post on the demo's fleet
        const result = await component.render(windowAt('#/overview'), async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - three needs of now, the rest folded, the two tiles by the counting rule, three devices, five jobs
        const text = result.content.text;
        expect(text).toContain('Needs you · 3');
        expect(text).toMatch(
            /tmp-desktop1-build: stopped answering[\s\S]*development-linux: signed out of GitHub[\s\S]*Mac mini: its disk is 86 % full/u,
        );
        expect(text).toContain('and 4 later');
        expect(text).toMatch(/Checks39\/ 43 pass4 checks fail on 4 machines · 3 machines can't be checked/u);
        expect(text).toMatch(/Rules5\/ 6 onLast night 5 actions, 1 retried/u);
        expect(text).toMatch(/Mac mini19 GB free[\s\S]*MacBook Pro21 GB free[\s\S]*Mac mini \(old\)as of Dec 10/u);
        expect(text).toContain('All 9 machines');
        expect(text).toMatch(
            /Software developerCustomer supportData analystBookkeeperVideo editorOther…/u,
        );
        expect(result.html.text).toContain('aria-label="Mac mini (old): unreachable"');
        expect(result.html.text).toContain('title="kept for macOS · 9 GB"');
        expect(result.errors.text).toBe('');
    });

    test('unfolds what can wait into Soon and Can wait, and folds it back', async () => {
        // Given - the later needs unfolded
        const result = await component.render(windowAt('#/overview'), async (visitor) => {
            await visitor.click(button('and 4 later'));
            await visitor.see(content('Hide what can wait'));
        });

        // Then - each band holds its needs, the system update is a place and no verb
        expect(result.content.text).toMatch(
            /Soon[\s\S]*development-macos: 2 programs differ[\s\S]*Can wait[\s\S]*tmp-bench4: deleted tonight at 03:00/u,
        );
        expect(result.content.text).toContain('In System Settings › General › Software Update');
    });

    test('is calm when nothing needs the owner: the sleeping ghost, everyone in order, the last check', async () => {
        // Given - the calm fleet
        const result = await component.render(windowAt('#/overview?calm=1', 'calm'), async (visitor) => {
            await visitor.see(content('All 9 in order'));
        });

        // Then - no needs band, the last check said, every check passing
        expect(result.content.text).not.toContain('Needs you ·');
        expect(result.content.text).toContain('Last check 2 min ago');
        expect(result.content.text).toMatch(/Checks61\/ 61 passEvery check passes/u);
    });

    test('a need is met through its confirmation, then its dot becomes a check before its row folds', async () => {
        // Given - Restart pressed on the machine that stopped answering, and the confirmation answered yes
        const { ask, asked } = asking({ kind: 'yes' });
        const result = await component.render(
            windowAt('#/overview', 'drawn', ask),
            async (visitor) => {
                await visitor.click(button('Restart…'));
                await visitor.see(content('Needs you · 2'));
            },
        );

        // Then - the act was asked with fleet's words and command line, and the met need shows as gone
        expect(asked.map((act) => [act.title, act.command])).toStrictEqual([
            ['Restart tmp-desktop1-build?', { line: 'spwn restart tmp-desktop1-build' }],
        ]);
        expect(result.html.text).toContain('class="row need gone"');
    });

    test('a cancelled confirmation runs nothing', async () => {
        // Given - Sign in pressed and the confirmation cancelled
        const { ask, asked } = asking(undefined);
        const result = await component.render(
            windowAt('#/overview', 'drawn', ask),
            async (visitor) => {
                await visitor.click(button('Sign in…'));
                await visitor.see(content('Needs you · 3'));
            },
        );

        // Then - it was asked once, and the need still waits
        expect(asked.map((act) => act.command)).toStrictEqual([
            { line: 'spwn accounts sign-in github --on development-linux' },
        ]);
        expect(result.content.text).toContain('signed out of GitHub');
    });

    test('a tile opens its page, a device its machine, a job its Machinefile', async () => {
        // Given - the Checks tile pressed, then back, then the Mac mini, then back, then a job
        const result = await component.render(windowAt('#/overview'), async (visitor) => {
            await visitor.click(button('/ 43 pass', { exact: false }));
            await visitor.see(heading('Health'));
            await visitor.click(button('Back'));
            await visitor.click(link('Mac mini: 19 GB free'));
            await visitor.click(button('Back'));
            await visitor.click(link("Software developer's computer, Linux"));
        });

        // Then - the address is the Machinefile's
        expect(globalThis.location.hash).toBe('#/library/webdev');
        expect(result.errors.text).toBe('');
    });

    test('unserved: the tiles and the jobs draw nothing the engine does not serve, never the fixture figures', async () => {
        // Given - the Command post on a source that serves no checks, no rules, no journal and no proof
        const result = await component.render(windowAt('#/overview', 'unserved'), async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - each tile is a dash with an empty bar, and no job is offered but Other…
        const text = result.content.text;
        expect(text).toMatch(/Checks—[\s\S]*—Rules—[\s\S]*—/u);
        expect(text).not.toMatch(/\/ 43 pass|\/ 6 on|Last night/u);
        expect(text).not.toContain('Software developer');
        expect(text).toContain('Other…');
        expect(result.html.text).not.toContain('class="hi"');
    });
});

describe('health', () => {
    pinnedToUtc();

    test('heads with the fleet line and draws the matrix by the counting rule, failing checks first', async () => {
        // Given - Health on the demo's fleet
        const result = await component.render(windowAt('#/overview/health'), async (visitor) => {
            await visitor.see(heading('Health'));
        });

        // Then - the head, the device groups, a failing cell and a can't-check ring said in their names
        expect(result.content.text).toContain(
            "4 checks fail on 4 machines · 3 machines can't be checked · checked 2 min ago",
        );
        expect(result.html.text).toMatch(
            /colspan="5">Mac mini<[\s\S]*colspan="2">MacBook Pro<[\s\S]*colspan="2">Mac mini \(old\)</u,
        );
        expect(result.html.text).toContain(
            'aria-label="Programs at their declared version fails on development-macos"',
        );
        expect(result.html.text).toContain(
            'title="Programs at their declared version: can\'t check tmp-desktop1-build"',
        );
        expect(result.html.text).toContain('title="development-macos · macOS virtual machine"');
        expect(result.content.text.indexOf('Programs at their declared version')).toBeLessThan(
            result.content.text.indexOf('macOS updates'),
        );
    });

    test('a failing cell opens the machine’s Machinefile tab, a failing check the machines it fails on', async () => {
        // Given - a failing cell pressed, back, then a failing check's name
        const result = await component.render(windowAt('#/overview/health'), async (visitor) => {
            await visitor.click(button('Programs at their declared version fails on development-macos'));
            await visitor.click(button('Back'));
            await visitor.click(button('Programs at their declared version'));
        });

        // Then - the machines filtered by that check
        expect(globalThis.location.hash).toBe('#/machines?check=programs');
        expect(result.errors.text).toBe('');
    });

    test('unserved: draws a dash, never the fixture figures', async () => {
        // Given - Health on a source that serves no checks
        const result = await component.render(windowAt('#/overview/health', 'unserved'), async (visitor) => {
            await visitor.see(heading('Health'));
        });

        // Then - no line, no matrix
        expect(result.content.text).not.toMatch(/checks? fail|passes/u);
        expect(result.html.text).not.toContain('class="tbl mtx"');
    });
});

describe('rules', () => {
    pinnedToUtc();

    test('says each rule, its last run, its kind and its switch, and the upkeep time', async () => {
        // Given - Rules on the demo's fleet
        const result = await component.render(windowAt('#/overview/rules'), async (visitor) => {
            await visitor.see(heading('Rules'));
        });

        // Then - the head, a run with its retries, a rule never run, a rule off
        const text = result.content.text;
        expect(text).toContain('5 of 6 on · Nightly upkeep runs at 03:00 · Change…');
        expect(text).toContain('Last ran 03:12 on 6 machines · 1 retried');
        expect(text).toContain('Last ran 09:12 on 1 spawn');
        expect(text).toMatch(/never receives an account from the vault\.Has not run yetBlocks/u);
        expect(text).toMatch(/freed every Sunday\.OffTakes action/u);
        expect(result.html.text).toContain('aria-checked="false"');
    });

    test('a switch asks its rule turned off before anything changes, and a last run opens the journal', async () => {
        // Given - the first rule's switch pressed and cancelled, then its last run
        const { ask, asked } = asking(undefined);
        const result = await component.render(
            windowAt('#/overview/rules', 'drawn', ask),
            async (visitor) => {
                await visitor.click(field('A machine that differs from its Machinefile raises a need.'));
                await visitor.click(button('Last ran 03:31 on 9 machines'));
            },
        );

        // Then - the act said and its command line formed by fleet, then the journal filtered to the rule
        expect(asked.map((act) => [act.title, act.command])).toStrictEqual([
            ['Turn off this rule?', { line: 'spwn rules disable 1' }],
        ]);
        expect(globalThis.location.hash).toBe('#/journal?rule=0');
        expect(result.errors.text).toBe('');
    });
});
