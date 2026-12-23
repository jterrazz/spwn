import { button, component, content, disabled, heading, link } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { NB } from '../../../../../../application/fleet/said.ts';
import { working } from '../../../../../../application/gateway/work.ts';
import { windowVisibility } from '../../../../../outbound/shell/visibility.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { fixture, hosted, NOW } from '../../journal/__tests__/hosted.tsx';
import { inOrder } from '../command.tsx';
import { module } from '../page.tsx';
import { asking, flat, postGiven, windowAt } from './drawn.tsx';

async function unmeasured() {
    const result = await component.render(windowAt('#/overview', 'unserved'), async (visitor) => {
        await visitor.see(heading('Command post'));
    });

    const text = flat(result.content.text);
    expect(text).toContain(
        'This Spwn is older: it does not give check results, rules or free memory. Install the latest Spwn to see them.',
    );
    expect(result.html.text).not.toContain('class="sbar"');
    expect(text).not.toMatch(
        /unavailable|No reading of|\/ 43 pass|\/ 6 on|Last night|Software developer/u,
    );
    expect(text).toContain('Open the Library');
    expect([text.includes('Other…'), result.html.text.includes('class="hi"')]).toStrictEqual([
        false,
        false,
    ]);
}

// value: the tones of the dots beside the names of the devices, in the order they are drawn.
const dotsOf = (html: string): string[] =>
    [...html.matchAll(/<div class="hd"><b.*?data-tone="(?<tone>\w+)"/gu)].map(
        (one) => one.groups?.tone ?? '',
    );

describe('command', () => {
    test('an act this Spwn has no call for is held, and its row says why', async () => {
        // Given - the needs of a Spwn that cannot free space
        const result = await component.render(
            windowAt('#/overview', 'unserved'),
            async (visitor) => {
                await visitor.see(disabled(button('Free space…')));
            },
        );

        // Then - the reason is written once, and what it can do stays open
        expect(result.content.text.match(/This Spwn cannot do this yet\./gu)).toHaveLength(1);
        expect(result.html.text).toMatch(/<button class="btn sm" type="button">Restart…/u);
    });

    test('pauses Command post motion while the native window is covered', async () => {
        // Given - the mounted page, still visible to the document during occlusion
        const reports = new Set<(shown: boolean) => void>();
        const work = working(() => undefined);
        const visibility = await windowVisibility(document, work, async (report) => {
            reports.add(report);
            return await Promise.resolve(() => {
                reports.delete(report);
            });
        });
        const states: string[] = [];
        const result = await component.render(windowAt('#/overview'), async (visitor) => {
            await visitor.see(heading('Command post'));
            const eye = document.querySelector('.ghost .gb');
            for (const shown of [true, false, true]) {
                for (const report of reports) {
                    report(shown);
                }
                if (eye !== null) {
                    states.push(globalThis.getComputedStyle(eye).animationPlayState);
                }
            }
        });
        visibility.close();

        // Then - the live SVG rule is paused and restored by native visibility alone
        expect(states).toStrictEqual(['running', 'paused', 'running']);
        expect(result.html.text).not.toContain('<canvas');
        expect(result.errors.text).toBe('');
    });

    test.each(['missing', 'other', 'kept'])(
        'a %s check list cannot describe this Mac as unconfigured',
        async (kind) => {
            // Given - the empty checks belong to a different machine or a previous answer
            const base = fixture('real');
            const result = await component.render(
                <Overlaying seen={[]}>
                    {hosted(module, '#/overview', {
                        fleet: {
                            ...base,
                            health: (receive) => {
                                receive({
                                    kind: 'read',
                                    at: NOW,
                                    kept: kind === 'kept',
                                    value:
                                        kind === 'missing'
                                            ? []
                                            : [
                                                  {
                                                      device: 'This Mac',
                                                      machine:
                                                          kind === 'other' ? 'another' : 'This Mac',
                                                      checks: [],
                                                      machinefile: '',
                                                  },
                                              ],
                                });
                                return () => undefined;
                            },
                        },
                    })}
                </Overlaying>,
            );
            // Then - no assertion about what is installed, checked or ready
            expect(result.content.text).not.toMatch(
                /follows no Machinefile|Nothing is checked yet|Start with a Machinefile|in order/u,
            );
        },
    );

    test('says the needs of now and folds the rest, then the two tiles by the counting rule', async () => {
        // Given - the Command post on the demo's fleet
        const result = await component.render(windowAt('#/overview'), async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - three needs of now in their order, four later, the tiles' figures and lines
        const text = flat(result.content.text);
        expect(text).toMatch(
            /Needs you · 3 tmp-desktop1-build: stopped answering[\s\S]*development-linux: signed out of GitHub[\s\S]*Mac mini: its disk is 86% full/u,
        );
        expect(text).toContain('4 later');
        expect(text).toContain(
            "Checks 39/ 43 pass 4 checks fail on 4 machines · 3 machines can't be checked Rules 5/ 6 on Last night 5 actions, 1 retried",
        );
        expect(result.errors.text).toBe('');
    });

    test('the spawn sheet of the overlays opens from Other…, on no Machinefile asked', async () => {
        // Given - the Command post on the demo's fleet
        const seen: string[] = [];
        await component.render(
            windowAt('#/overview', 'drawn', undefined, seen),
            async (visitor) => {
                // When - the owner presses Other… under Spawn a computer
                await visitor.click(button('Other…'));
            },
        );

        // Then - the spawn sheet is opened, its Machinefile and device left to the sheet
        expect(seen).toStrictEqual(['spawn']);
    });

    test('draws the room on each device, an unreachable one as one line since its last day, and the proven jobs', async () => {
        // Given - the Command post on the demo's fleet
        const result = await component.render(windowAt('#/overview'), async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - each device's free memory, the space kept for macOS, the five jobs and Other…
        const text = flat(result.content.text);
        expect(text).toContain(
            'Devices Mac mini 19 GB memory free Load 28% Memory 78% 140 GB free 4 MacBook Pro 21 GB memory free Load 14% Memory 34% 325 GB free 1 Mac mini (old) Away since Dec 10',
        );
        expect(text).toContain(
            'Software developer Customer support Data analyst Bookkeeper Video editor Other…',
        );
        expect(result.html.text).toContain('aria-label="Mac mini (old): Away since Dec 10"');
        expect(result.html.text).toContain(`title="kept for macOS · 9${NB}GB"`);
        // Then - a Mac with a need of now, or a check that fails, has the amber dot of its page
        expect(dotsOf(result.html.text)).toStrictEqual(['warn', 'warn', 'off']);
    });

    test('a Mac that asks for nothing keeps its green dot', async () => {
        // Given - the Command post of a calm fleet
        const result = await component.render(windowAt('#/overview', 'calm'), async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - no Mac is amber
        expect(new Set(dotsOf(result.html.text))).toStrictEqual(new Set(['ok']));
    });

    test('the button of the Devices section opens the page of that name', async () => {
        // Given - the Command post on the demo's fleet
        const result = await component.render(windowAt('#/overview'), async (visitor) => {
            await visitor.click(button('See devices'));
            await visitor.see(content('Go to the Command post'));
        });

        // Then - the address of Devices, which this window of one page holds no page for
        expect(globalThis.location.hash).toBe('#/devices');
        expect(result.content.text).toContain('No such place.');
    });

    test('unfolds what can wait into Soon and Can wait, a place where the owner fixes it standing for a verb', async () => {
        // Given - the later needs unfolded
        const result = await component.render(windowAt('#/overview'), async (visitor) => {
            await visitor.click(button('4 later'));
            await visitor.see(content('Hide what can wait'));
        });

        // Then - each band holds its needs, the system update is a place and no verb
        expect(flat(result.content.text)).toMatch(
            /Soon[\s\S]*development-macos: 2 programs differ[\s\S]*In System Settings › General › Software Update[\s\S]*Can wait[\s\S]*tmp-bench4: deleted tonight at 03:00/u,
        );
    });

    test('is calm when nothing needs the owner: the sleeping ghost, everyone in order, the last check', async () => {
        // Given - the calm fleet
        const result = await component.render(
            windowAt('#/overview?calm=1', 'calm'),
            async (visitor) => {
                await visitor.see(content('All 9 in order'));
            },
        );

        // Then - no needs band, the last check said, every check passing
        const text = flat(result.content.text);
        expect(text).not.toContain('Needs you ·');
        expect(text).toContain(
            'All 9 in order Last check 2 min ago Checks 61/ 61 pass Every check passes',
        );
    });

    test('a need is met through its confirmation, then its dot becomes a check before its row folds', async () => {
        // Given - Restart pressed on the machine that stopped answering, the confirmation answered yes
        const { ask, asked } = asking({ kind: 'yes' });
        const result = await component.render(
            windowAt('#/overview', 'drawn', ask),
            async (visitor) => {
                await visitor.click(button('Restart…'));
                await visitor.see(content('Needs you · 2'));
                await visitor.see(content('tmp-desktop1-build: stopped answering'));
                await visitor.gone(content('tmp-desktop1-build: stopped answering'));
            },
        );

        // Then - the act was asked with fleet's words and command line, and the met need is gone
        expect(asked.map((act) => [act.title, act.command])).toStrictEqual([
            [
                'Restart tmp-desktop1-build?',
                { line: 'spwn-next machines restart tmp-desktop1-build' },
            ],
        ]);
        expect(flat(result.content.text)).not.toContain('stopped answering');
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
            { line: 'spwn-next accounts sign-in github --on development-linux' },
        ]);
        expect(flat(result.content.text)).toContain('signed out of GitHub');
    });

    test('a tile opens its page, a device its machine, a job its Machinefile', async () => {
        // Given - the Checks tile pressed, then back, then the Mac mini, then back, then a job
        const result = await component.render(windowAt('#/overview'), async (visitor) => {
            await visitor.click(button('/ 43 pass', { exact: false }));
            await visitor.see(heading('Health'));
            await visitor.click(button('Back'));
            await visitor.click(link('Mac mini: 19 GB memory free'));
            await visitor.click(button('Back'));
            await visitor.click(link("Software developer's computer, Linux"));
        });

        // Then - the address is the Machinefile's
        expect(globalThis.location.hash).toBe('#/library/webdev');
        expect(result.errors.text).toBe('');
    });

    test(
        'unserved: the tiles and the jobs draw nothing the engine does not serve, never the fixture figures',
        unmeasured,
    );

    test('the calm verdict counts in words: nothing yet, one machine, then all of them', () => {
        // Given - a fleet of none, of one and of three
        const counts = [0, 1, 3];

        // Then - each reads as a sentence, never "all 1"
        expect(counts.map((all) => inOrder(all))).toStrictEqual([
            'Nothing to check yet',
            'Your machine is in order',
            'All 3 in order',
        ]);
    });

    test('a Mac without checks gets three real starts, its state and its journal', async () => {
        // Given - the unconfigured Mac, including its project Machinefiles
        const seen: string[] = [];
        const result = await component.render(
            windowAt('#/overview', 'real', undefined, seen),
            async (visitor) => {
                await visitor.see(heading('Command post'));
            },
        );
        // Then - three jobs, a readable load, the last refusal and no claim of health
        expect(result.html.text.match(/class="starter"/gu)).toHaveLength(3);
        expect(result.content.text).toMatch(/Developer[\s\S]*Bookkeeper[\s\S]*Customer support/u);
        expect(result.content.text).toContain('Overloaded');
        expect(result.content.text).toContain('Could not create a machine');
        expect(result.content.text).not.toContain('in order');
    });

    test('a Mac without checks is told so once, with one way forward', async () => {
        // Given - the unconfigured Mac, with Machinefiles to start from
        const result = await component.render(windowAt('#/overview', 'real'), async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - the starts, with no second button to the Library
        expect(result.content.text).toContain('follows no Machinefile. Start with one:');
        expect(result.content.text).not.toContain('Browse Machinefiles');
    });

    test('holds back the verdict until the first read', async () => {
        // Given - no answer from devices
        const result = await component.render(
            windowAt('#/overview', 'pending'),
            async (visitor) => {
                await visitor.see(heading('Command post'));
            },
        );
        // Then - only the wait state
        expect(result.html.text).toContain('aria-label="Reading devices"');
        expect(result.content.text).not.toContain('Needs you');
        expect(result.content.text).not.toContain('Nothing is checked');
    });

    test.each([
        {
            read: {
                kind: 'unread',
                older: true,
                said: 'this Spwn is older and does not give checks',
            },
            says: 'This Spwn is older: it does not give check results. Install the latest Spwn to see them.',
            state: 'an engine that does not know the call',
        },
        {
            read: { kind: 'unread', said: 'the disk is locked' },
            says: 'Checks The disk is locked.',
            state: 'a read that failed',
        },
        {
            read: { kind: 'waiting' },
            says: 'Checks The checks are not read yet.',
            state: 'a read that has not come',
        },
    ] as const)('$state is said in its own words', async ({ read, says }) => {
        // Given - the demo's fleet, its checks alone answered so
        const page = postGiven({
            health: (heard) => {
                heard(read);
                return () => undefined;
            },
        });
        const result = await component.render(page, async (visitor) => {
            await visitor.see(heading('Command post'));
        });

        // Then - only the engine that does not know the call is called older
        const text = flat(result.content.text);
        expect(text).toContain(says);
        expect(text.includes('Spwn is older')).toBe('older' in read);
    });
});
