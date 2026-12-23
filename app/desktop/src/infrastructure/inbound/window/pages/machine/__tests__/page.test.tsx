import { button, component, content, disabled, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Act, Ask } from '../../../../../../application/fleet/acts.ts';
import type { Answer, Fleet } from '../../../../../../application/fleet/gateway.ts';
import { isUnserved } from '../../../../../../application/fleet/read.ts';
import { hm } from '../../../../../../application/fleet/said.ts';
import { Overlaying } from '../../../overlays/__tests__/given.tsx';
import { Composed } from '../../../shell/composed.tsx';
import type { TabModule } from '../../../shell/modules.ts';
import { levelled } from '../../../tabs/extensions/__tests__/levelled.ts';
import { module as file } from '../../../tabs/machinefile/tab.tsx';
import { module } from '../page.tsx';
import { delayed, fleetOf, NOW, once, STAND_INS } from './fixture.tsx';

function at(hash: string): void {
    globalThis.history.replaceState(null, '', hash);
}

function machine(tabs: readonly TabModule[] = [], fleet = fleetOf()) {
    return (
        <Composed
            clock={() => NOW}
            find={() => undefined}
            fleet={fleet}
            pages={[module]}
            tabs={tabs}
        />
    );
}

const header = (): HTMLButtonElement | null =>
    document.querySelector<HTMLButtonElement>('.mh .acts .btn');

const focusedTab = (): null | string =>
    document.activeElement instanceof HTMLElement
        ? (document.activeElement.dataset.tab ?? null)
        : null;

const box = (): HTMLInputElement | null =>
    document.querySelector<HTMLInputElement>('input[type=checkbox]');

// value: the stand-in clock reads the list at this instant.
const OLD = `Machines last read at ${hm(Date.parse('2026-12-13T10:00:00Z'))}. The list could not be refreshed: the host is unplugged.`;

describe('page', () => {
    test('on an older Spwn, says once under its needs what it does not give, and why a verb is held', async () => {
        // Given - the page of the Mac on an engine that does not know the activity call
        at('#/machine/mac-mini/overview');
        const result = await component.render(machine([], fleetOf('unserved')), async (visitor) => {
            await visitor.see(disabled(button('Free space…')));
        });

        // Then - the needs come first, then the one sentence
        const text = result.content.text.replaceAll(/\s+/gu, ' ');
        expect(text).toMatch(
            /Its disk is 86% full.*This Spwn cannot do this yet\..*This Spwn is older: it does not give CPU or memory\. Install the latest Spwn to see them\./u,
        );
        expect(text.match(/Spwn is older/gu)).toHaveLength(1);
    });

    test('draws its header, its tabs, the needs here, its widgets and its history', async () => {
        // Given - development-linux, no other lot's tab registered: a served extension with a page has the generic tab
        at('#/machine/development-linux/overview');
        const result = await component.render(machine(), async (visitor) => {
            await visitor.see(heading('development-linux'));
            await visitor.see(content('Signed out of GitHub'));
        });

        // Then - its facts, Overview and a tab per served extension with a page, its widgets, its last lines
        expect(result.content.text).toMatch(
            /Software developer's computer[\s\S]*on Mac mini[\s\S]*up 3/u,
        );
        expect(
            [...result.html.text.matchAll(/data-tab="(?<id>[^"]+)"/gu)]
                .map((one) => String(one.groups?.id))
                .toSorted((a, b) => a.localeCompare(b)),
        ).toStrictEqual(['network', 'overview', 'servers', 'storage', 'usage']);
        expect(
            result.html.text.match(/aria-label="(?:CPU|Memory|Disk|Accounts|Last backup)"/gu),
        ).toStrictEqual([
            'aria-label="CPU"',
            'aria-label="Memory"',
            'aria-label="Disk"',
            'aria-label="Accounts"',
        ]);
        expect(result.content.text).toMatch(
            /Its history[\s\S]*Since last night[\s\S]*Opened a terminal/u,
        );
        expect(result.errors.text).toBe('');
    });

    test.each([
        ['mac-mini', 'Mac mini', 'warn'],
        ['web-server', 'web-server', 'ok'],
    ])('the dot of the title of %s is the one of its row in Machines', async (id, name, tone) => {
        // Given - a place of the demo's fleet
        at(`#/machine/${id}/overview`);

        // When - its page is drawn
        const result = await component.render(machine(), async (visitor) => {
            await visitor.see(heading(name));
        });

        // Then - amber when it asks for someone, green when it does not
        expect(/<h1[\s\S]*?data-tone="(?<tone>[a-z]+)"/u.exec(result.html.text)?.groups?.tone).toBe(
            tone,
        );
    });

    test('moves between its tabs with the arrow keys, the focus kept on the tab', async () => {
        // Given - the Mac mini with every tab later lots register, its Overview tab focused
        at('#/machine/mac-mini/overview');
        const seen: (null | string)[] = [];
        await component.render(machine(STAND_INS), async (visitor) => {
            await visitor.see(heading('Mac mini'));
            document.querySelector<HTMLElement>('[data-tab="overview"]')?.focus();

            // When - the owner presses the right arrow twice, then the left arrow
            await visitor.press('ArrowRight');
            await visitor.see(content('the tab of mac-mini'));
            seen.push(focusedTab(), globalThis.location.hash);
            await visitor.press('ArrowRight');
            seen.push(focusedTab());
            await visitor.press('ArrowLeft');
            seen.push(focusedTab(), globalThis.location.hash);
        });

        // Then - each arrow opened the next tab in place and kept the keyboard on it
        expect(seen).toStrictEqual([
            'machinefile',
            '#/machine/mac-mini/machinefile',
            'machines',
            'machinefile',
            '#/machine/mac-mini/machinefile',
        ]);
    });

    test('opens a tab pressed, with the count of its failing checks', async () => {
        // Given - development-linux with the stand-in tabs
        at('#/machine/development-linux/overview');
        const result = await component.render(machine(STAND_INS, levelled()), async (visitor) => {
            await visitor.see(heading('development-linux'));
            document.querySelector<HTMLElement>('[data-tab="storage"]')?.click();
            await visitor.see(content('the tab of development-linux'));
        });

        // Then - the address is the tab's, the Machinefile counts one problem, the unset tab says so
        expect(globalThis.location.hash).toBe('#/machine/development-linux/storage');
        expect(result.html.text).toContain('aria-label="1 problem"');
        expect(result.html.text).toContain('title="Not set on this machine"');
    });

    test('draws an unreachable device with no terminal and its figures unmeasured', async () => {
        // Given - the old Mac mini
        at('#/machine/mac-mini-old/overview');
        const result = await component.render(machine(), async (visitor) => {
            await visitor.see(heading('Mac mini (old)'));
            await visitor.gone(button('Open terminal'));
        });

        // Then - since when, its last reading, and a history that claims nothing
        expect(result.content.text).toContain('Away since Dec 10');
        expect(result.content.text).toContain('Not readable while Mac mini (old) is away.');
        expect(result.content.text).not.toContain('Nothing yet.');
        expect(result.content.text).toContain('Last checked Dec 10, 10:00');
    });

    test('keeps what is known of a place from before its Mac went away', async () => {
        // Given - the old Mac mini, with lines this Mac kept of it
        at('#/machine/mac-mini-old/overview');
        const drawn = fleetOf();
        const journal = once(drawn.journal);
        const fleet: Fleet = {
            ...drawn,
            journal: (heard) => {
                heard({
                    at: NOW,
                    kept: false,
                    kind: 'read',
                    value: isUnserved(journal)
                        ? journal
                        : journal.map((one) => ({ ...one, where: 'mac-mini-old' })),
                });
                return () => undefined;
            },
        };
        const result = await component.render(machine([], fleet), async (visitor) => {
            await visitor.see(heading('Mac mini (old)'));
        });

        // Then - the sentence first, its lines under it
        expect(result.content.text).toMatch(
            /Not readable while Mac mini \(old\) is away\.[\s\S]*Since last night[\s\S]*Opened a terminal/u,
        );
    });

    test('asks every act and opens its menu through the openers, which say they are not built yet', async () => {
        // Given - development-linux
        at('#/machine/development-linux/overview');
        const result = await component.render(machine(), async (visitor) => {
            // When - the owner presses Sign in, then the menu
            await visitor.click(button('Sign in…'));
            await visitor.see(
                content('Sign development-linux in to GitHub? The confirmation is unavailable.'),
            );
            await visitor.click(button('More actions for development-linux'));
            await visitor.see(content('The menu is unavailable.'));
        });

        // Then - nothing ran, and nothing was said wrong
        expect(result.errors.text).toBe('');
    });

    test('closes a verb the stopped machine cannot take, and says a deleted machine is gone', async () => {
        // Given - the stopped bench, then a machine that does not exist
        at('#/machine/tmp-bench4/overview');
        await component.render(machine(), async (visitor) => {
            await visitor.see(disabled(button('Open terminal')));
            await visitor.see(button('Start'));
        });
        at('#/machine/tmp-bench3/overview');
        const gone = await component.render(machine(), async (visitor) => {
            await visitor.see(heading('This machine is gone'));
        });

        // Then - the gone page says where its lines stay
        expect(gone.content.text).toContain('It was deleted. Its journal lines stay.');
        expect(gone.content.text).toContain('spwn-next journal');
    });

    test("the header's Apply says the programs it changes, read from the machine's Machinefile", async () => {
        // Given - development-macos, whose Node is behind and whose xcodes is missing, and an Ask that keeps the act
        at('#/machine/development-macos/overview');
        const asked = Promise.withResolvers<Act>();
        const none: Answer | undefined = undefined;
        const ask: Ask = async (act) => {
            asked.resolve(act);
            await Promise.resolve();
            return none;
        };
        const acts: Act[] = [];
        await component.render(
            <Composed
                ask={ask}
                clock={() => NOW}
                find={() => undefined}
                fleet={fleetOf()}
                pages={[module]}
                tabs={[]}
            />,
            async (visitor) => {
                // When - the owner presses the header's Apply
                await visitor.see(button('Apply 2 changes…'));
                header()?.click();
                acts.push(await asked.promise);
            },
        );

        // Then - the confirmation lists each change and the program installed by hand, never the bare sentence
        expect(acts.map((act) => [act.verb, act.body])).toStrictEqual([
            [
                'Apply 2 changes',
                'Node is updated to 24.11.1; xcodes 1.6 is installed. ripgrep, installed by hand, stays.',
            ],
        ]);
    });

    test('a list that keeps failing says its age, leaves the pages open and is asked again on Try again', async () => {
        // Given - a guest page over a fleet once read, whose list alone then fails
        globalThis.history.replaceState(null, '', '#/machine/m1/machinefile');
        const { answer, engine, fleet, refuse } = delayed();
        const inert: boolean[] = [];
        const watches: number[] = [];
        const result = await component.render(
            <Overlaying>
                <Composed
                    clock={() => 0}
                    find={() => undefined}
                    fleet={fleet}
                    pages={[module]}
                    tabs={[file]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.see(content('Keep apps'));
                refuse();
                await visitor.see(button('Try again'));
                await visitor.see(content(OLD));
                inert.push(box()?.closest('[inert]') !== null);
                await visitor.click(button('Try again'));
                watches.push(engine.of('machines.watch').length);
                answer();
                await visitor.gone(button('Try again'));
                await visitor.gone(content('Refreshing machines…'));
                inert.push(box()?.closest('[inert]') !== null);
            },
        );

        // Then - the page never closed, and the one press asked the list once more
        expect(inert).toStrictEqual([false, false]);
        expect(watches).toStrictEqual([2]);
        expect(result.content.text).not.toContain('Machines last read');
        expect(result.errors.text).toBe('');
    });

    test('a page that names no guest stays open while the machines are refreshed', async () => {
        // Given - the page of this device over a fleet read once, then hidden and shown
        globalThis.history.replaceState(null, '', '#/machine/this-mac');
        const { fleet, show } = delayed();
        const closed: boolean[] = [];
        const result = await component.render(
            <Composed
                clock={() => 0}
                find={() => undefined}
                fleet={fleet}
                pages={[module]}
                tabs={STAND_INS}
            />,
            async (visitor) => {
                await visitor.see(heading('Mac mini'));
                show(false);
                show(true);
                await visitor.see(content('Refreshing machines…'));
                closed.push(document.querySelector('main [inert]') !== null);
            },
        );

        // Then - the refresh is said and nothing is closed
        expect(closed).toStrictEqual([false]);
        expect(result.errors.text).toBe('');
    });

    test('the Keep choice survives a delayed fleet refresh and limits the removal review', async () => {
        // Given - the mounted Machinefile tab and a two-group plan
        globalThis.history.replaceState(null, '', '#/machine/m1/machinefile');
        const { answer, engine, fleet, show } = delayed();
        const states: boolean[][] = [];
        const capture = (choice: HTMLInputElement | null): void => {
            states.push([
                choice === box(),
                choice?.checked === true,
                choice?.closest('[inert]') !== null,
            ]);
        };
        const result = await component.render(
            <Overlaying>
                <Composed
                    clock={() => 0}
                    find={() => undefined}
                    fleet={fleet}
                    pages={[module]}
                    tabs={[file]}
                />
            </Overlaying>,
            async (visitor) => {
                await visitor.see(content('Keep apps'));
                const choice = box();
                choice?.click();
                show(false);
                show(true);
                await visitor.see(content('Refreshing machines…'));

                capture(choice);
                answer();
                await visitor.gone(content('Refreshing machines…'));
                capture(choice);
                await visitor.click(button('Include removals…'));
            },
        );
        // Then - the checked box stays mounted and disabled only until the new list arrives
        expect(states).toStrictEqual([
            [true, true, true],
            [true, true, false],
        ]);
        expect(engine.of('machinefile.apply').map((one) => one.input)).toStrictEqual([
            { machine: 'm1', only: 'settings', remove: 'true' },
        ]);
        expect(result.errors.text).toBe('');
    });
});
