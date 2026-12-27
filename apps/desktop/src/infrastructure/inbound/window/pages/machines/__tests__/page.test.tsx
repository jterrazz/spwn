import { button, component, content, field, heading, main, within } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test, vi } from 'vitest';

import type { Act, Ask } from '../../../../../../application/fleet/acts.ts';
import type { Answer, Fleet } from '../../../../../../application/fleet/gateway.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import { module } from '../page.tsx';

const NOW = Date.parse('2026-12-13T10:00:00Z');

function at(hash: string): void {
    globalThis.history.replaceState(null, '', hash);
}

function machines(ask?: Ask, variant: Variant = 'drawn', seen: string[] = []): ReactElement {
    return (
        <Overlaying seen={seen}>
            <Composed
                {...(ask === undefined ? {} : { ask })}
                clock={() => NOW}
                find={() => undefined}
                fleet={fixtureFleet({ timer: { after: () => () => undefined }, variant })}
                pages={[module]}
                tabs={[]}
            />
        </Overlaying>
    );
}

const cancelled: Ask = async () => {
    await Promise.resolve();
};

const yes: Ask = async () => {
    await Promise.resolve();
    const answer: Answer = { kind: 'yes' };
    return answer;
};

// value: a fleet whose acts end at once: every step's wait is a turn of the event loop.
const quickly = (): Fleet =>
    fixtureFleet({
        timer: {
            after: (_, then) => {
                const waiting = globalThis.setTimeout(then, 0);
                return () => {
                    globalThis.clearTimeout(waiting);
                };
            },
        },
    });

const quick = quickly();

describe('page', () => {
    test('says how many machines, draws one card per device, the heads over the first card alone', async () => {
        // Given - the Machines page on the demo's fleet
        at('#/machines');
        const result = await component.render(machines(), async (visitor) => {
            await visitor.see(heading('Machines'));
        });

        // Then - nine machines, three cards, the first card's heads seen and the others' kept for a screen reader
        expect(result.content.text).toContain('9 machines');
        expect(result.html.text.match(/class="blk grp(?: first)?"/gu)).toStrictEqual([
            'class="blk grp first"',
            'class="blk grp"',
            'class="blk grp"',
        ]);
        expect(
            result.html.text.match(/<th><span class="vh-only">Machine<\/span><\/th>/gu),
        ).toHaveLength(2);
        expect(result.html.text).toMatch(/<th>Machine<\/th>[\s\S]*<span class="l">Load<\/span>/u);
        expect(result.errors.text).toBe('');
    });

    test('the Checks column stands at one x on every card, the cards sharing one column grid', async () => {
        // Given - Machines at the desktop's width
        at('#/machines');
        let lefts: readonly number[] = [];
        await component
            .viewport({ height: 900, width: 1440 })
            .render(machines(), async (visitor) => {
                await visitor.see(heading('Machines'));
                lefts = [...document.querySelectorAll('.blk.grp td.hc')].map((cell) =>
                    Math.round(cell.getBoundingClientRect().left * 100),
                );
            });

        // Then - nine rows, one x
        expect(lefts).toHaveLength(9);
        expect(new Set(lefts).size).toBe(1);
    });

    test('a filter replaces the address with its value, and Clear takes every filter off', async () => {
        // Given - Machines, State set to Stopped, then cleared
        at('#/machines');
        await component.render(machines(), async (visitor) => {
            await visitor.select(field('State'), 'State: Stopped');
            await visitor.see(button('Clear'));
        });
        const filtered = globalThis.location.hash;
        await component.render(machines(), async (visitor) => {
            await visitor.click(button('Clear'));
            await visitor.gone(button('Clear'));
        });

        // Then - the filter was written to the address, then taken off it
        expect(filtered).toBe('#/machines?state=stopped');
        expect(globalThis.location.hash).toBe('#/machines');
    });

    test('a check from Health filters to the machines it fails on, said as a chip', async () => {
        // Given - Machines filtered on the programs check
        at('#/machines?check=programs');
        const result = await component.render(machines(), async (visitor) => {
            await visitor.see(button('Programs fails Remove this filter'));
        });

        // Then - the Mac mini's card holds domekitchen-macos alone
        expect(result.html.text).toContain('<span class="nm">domekitchen-macos</span>');
        expect(result.html.text).not.toContain('<span class="nm">domekitchen-linux</span>');
    });

    test('a filter nothing matches draws the empty state with its verb and command', async () => {
        // Given - a search nothing matches
        at('#/machines?q=nothing');
        const result = await component.render(machines(), async (visitor) => {
            await visitor.see(content('No machine matches these filters.'));
        });

        // Then - the command that lists the machines is shown
        expect(result.content.text).toContain('spwn-next machines list');
        expect(result.content.text).toContain('Clear the filters');
    });

    test("a device's box selects its machines, and the bar stops the running ones through the confirmation", async () => {
        // Given - the Mac mini's box checked, then Stop pressed
        at('#/machines');
        const asked: Act[] = [];
        const ask = vi.fn<Ask>(async (act) => {
            asked.push(act);
            await Promise.resolve();
        });
        const result = await component.render(machines(ask), async (visitor) => {
            await visitor.click(field('Select Mac mini and its machines'));
            await visitor.see(content('4 selected'));
            await visitor.click(button('Stop 2…'));
        });

        // Then - the stop names the two running machines (one does not answer), and its line is formed by the fleet's commands
        expect(result.content.text).toContain('Apply to 4…');
        expect(asked.map((act) => act.command)).toStrictEqual([
            {
                line: 'spwn-next machines stop domekitchen-linux && spwn-next machines stop domekitchen-macos',
            },
        ]);
    });

    test("a row's verb asks its act first, and nothing runs when the owner cancels", async () => {
        // Given - Stop pressed on domekitchen-linux, the confirmation cancelled
        at('#/machines');
        const ask = vi.fn<Ask>(cancelled);
        const result = await component.render(machines(ask), async (visitor) => {
            await visitor.hover(within(main(), button('domekitchen-linux')));
            await visitor.click(button('Stop domekitchen-linux'));
            await visitor.see(heading('Machines'));
        });

        // Then - the stop was asked once, and the machine still runs
        expect(ask).toHaveBeenCalledOnce();
        expect(ask.mock.calls[0]?.[0].title).toBe('Stop domekitchen-linux?');
        expect(result.html.text).not.toContain('Stopping domekitchen-linux');
    });

    test('the spawn sheet of the overlays opens from Spawn a computer, asking nothing', async () => {
        // Given - the Machines page, with an ask that would hear any act
        at('#/machines');
        const ask = vi.fn<Ask>(cancelled);
        const seen: string[] = [];
        await component.render(machines(ask, 'drawn', seen), async (visitor) => {
            // When - the owner presses Spawn a computer
            await visitor.click(button('Spawn a computer'));
        });

        // Then - the spawn sheet is opened and no act was asked
        expect(seen).toStrictEqual(['spawn']);
        expect(ask).not.toHaveBeenCalled();
    });

    test('a confirmed act runs and is said in the live region', async () => {
        // Given - Start pressed on tmp-bench9 and confirmed, on a fleet whose acts end at once
        at('#/machines');
        const result = await component.render(
            <Overlaying>
                <Composed
                    ask={yes}
                    clock={() => NOW}
                    find={() => undefined}
                    fleet={quick}
                    pages={[module]}
                    tabs={[]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.hover(within(main(), button('tmp-bench9')));
                await visitor.click(button('Start'));
                await visitor.see(content('Started tmp-bench9 in 0\u202Fs'));
            },
        );

        // Then - nothing was refused
        expect(result.html.text).not.toContain('role="alert"');
    });

    test('on the engine source, Load and Checks draw dashes, never fixture values', async () => {
        // Given - the fleet shaped as the engine answers it
        at('#/machines');
        const result = await component.render(machines(undefined, 'unserved'), async (visitor) => {
            await visitor.see(heading('Machines'));
        });

        // Then - every meter is unknown, no spark is drawn, no fraction is counted
        expect(result.html.text).toContain('title="Load, memory and disk: unknown"');
        expect(result.html.text).not.toContain('class="spark sm"');
        expect(result.html.text).not.toContain('class="hfrac"');
        expect(result.html.text).not.toContain('class="bm"');
    });

    test('says an overload in the row of its machine, and names its three meters', async () => {
        // Given - the only machine is the measuring Mac
        at('#/machines');
        const result = await component.render(machines(undefined, 'real'), async (visitor) => {
            await visitor.see(heading('Machines'));
        });

        // Then - the word is in the State cell, once, and each figure has its name and its value
        expect(result.html.text).toMatch(/<td class="stc">(?:(?!<\/td>).)*Overloaded/u);
        expect(result.content.text.match(/Overloaded/gu)).toHaveLength(1);
        expect(result.content.text.replaceAll(/\s+/gu, ' ')).toMatch(
            /Load Memory Disk .*113% 7\d% 56%/u,
        );
    });

    test('an act refused on an old list offers to try again, once the list was read again', async () => {
        // Given - a fleet that refuses the first stop on its old list
        at('#/machines');
        const ran: string[] = [];
        const fleet: Fleet = {
            ...quick,
            fresh: async () => {
                ran.push('read again');
                return await Promise.resolve(true);
            },
            run: async (call) => {
                ran.push(call.name);
                return await Promise.resolve(
                    ran.length === 1
                        ? { kind: 'refused', old: true, said: 'Refresh the machines first.' }
                        : { kind: 'done', said: 'Stopped it' },
                );
            },
        };
        const result = await component.render(
            <Overlaying seen={[]}>
                <Composed
                    ask={yes}
                    clock={() => NOW}
                    find={() => undefined}
                    fleet={fleet}
                    pages={[module]}
                    tabs={[]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.hover(within(main(), button('domekitchen-linux')));
                await visitor.click(button('Stop domekitchen-linux'));
                await visitor.see(content('Refresh the machines first.', { exact: false }));
                await visitor.click(button('Try again'));
                await visitor.see(content('Stopped it'));
            },
        );

        // Then - refused, read again, asked again, and the refusal is gone
        expect(ran).toStrictEqual(['machines.stop', 'read again', 'machines.stop']);
        expect(result.html.text).not.toContain('role="alert"');
    });

    test('a refusal keeps the machines that were selected, and the next question takes its line away', async () => {
        // Given - a fleet that refuses a stop, and a second question the owner leaves
        at('#/machines');
        const fleet: Fleet = {
            ...quickly(),
            run: async () =>
                await Promise.resolve({ kind: 'refused', said: 'One of them is in use.' }),
        };
        const kept: boolean[] = [];
        let asked = 0;
        const once: Ask = async (act) => {
            asked += 1;
            return asked === 1 ? await yes(act) : await cancelled(act);
        };
        const result = await component.render(
            <Overlaying seen={[]}>
                <Composed
                    ask={once}
                    clock={() => NOW}
                    find={() => undefined}
                    fleet={fleet}
                    pages={[module]}
                    tabs={[]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.click(field('Select Mac mini and its machines'));
                await visitor.click(button('Stop 2…'));
                await visitor.see(content('One of them is in use.', { exact: false }));
                kept.push(document.body.textContent.includes('4 selected'));
                await visitor.click(button('Stop 2…'));
                await visitor.gone(within(main(), content('One of them is in use.')));
            },
        );

        // Then - the same four are selected throughout, and no red line is left
        expect(kept).toStrictEqual([true]);
        expect(asked).toBe(2);
        expect(result.content.text).toContain('4 selected');
        expect(result.html.text).not.toContain('role="alert"');
    });
});
