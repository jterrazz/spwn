import { button, component, content, dialog, focused, heading, link } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test, vi } from 'vitest';

import type { Route } from '../../../../../application/routes/route.ts';
import { usePage } from '../context.tsx';
import type { PageModule } from '../modules.ts';
import { Shell } from '../shell.tsx';
import { Space } from '../space.tsx';
import type { ShellView } from '../view.ts';
import { FLEET, SHOWN } from './shown.ts';

function Named({ route }: { readonly route: Route }): ReactElement {
    return <h1>{route.page}</h1>;
}

function Filtering({ route }: { readonly route: Route }): ReactElement {
    const { announce, filter } = usePage();
    return (
        <>
            <h1>{route.page}</h1>
            <button
                onClick={() => {
                    filter({ page: 'machines', query: { state: 'running' } });
                }}
                type="button"
            >
                Running only
            </button>
            <button
                onClick={() => {
                    announce('Stopped domekitchen-linux in 2 s');
                }}
                type="button"
            >
                Stop
            </button>
        </>
    );
}

const PAGES: readonly PageModule[] = [
    { Page: Named, routes: ['overview', 'machine'] },
    { Page: Filtering, routes: ['machines'] },
];

// value: the visitor presses one key name in braces, so a chord holds its modifier down around the key.
function chord(modifier: string, key: string): string {
    return `${modifier}>}${key}{/${modifier}`;
}

function at(hash: string): void {
    globalThis.history.replaceState(null, '', hash);
}

function shell(find: () => void = () => undefined, view: ShellView = SHOWN): ReactElement {
    return <Shell clock={() => 0} find={find} fleet={FLEET} pages={PAGES} tabs={[]} view={view} />;
}

describe('shell', () => {
    test('draws the pages with the needs badge, each device with its machines, and marks the open page', async () => {
        // Given - the window on the Command post
        at('#/overview');
        const result = await component.render(shell(), async (visitor) => {
            await visitor.see(heading('overview'));
        });

        // Then - the open row is marked, the badge counts the needs of now, each device says where it is
        expect(result.html.text.match(/aria-current="page"|aria-label="3 needs"/gu)).toStrictEqual([
            'aria-current="page"',
            'aria-label="3 needs"',
        ]);
        expect(result.content.text).toMatch(/Mac mini Local[\s\S]*MacBook Pro Remote/u);
        expect(result.html.text).toContain('<span class="vh-only">Away since Dec 10</span>');
        expect(result.html.text).toContain(
            'aria-label="Engine ready · 1.0.0-beta.5 · 3 needs you"',
        );
        expect(result.errors.text).toBe('');
    });

    test('a row opens its page and focuses its title, and Back and Forward walk the pages opened', async () => {
        // Given - the window on the Command post, Machines opened, then Back, then Forward
        at('#/overview');
        const result = await component.render(shell(), async (visitor) => {
            await visitor.click(button('Machines'));
            await visitor.see(focused(heading('machines')));
            await visitor.click(button('Back'));
            await visitor.see(heading('overview'));
            await visitor.click(button('Forward'));
            await visitor.see(heading('machines'));
        });

        // Then - the address is the page's, and nothing was said wrong
        expect(globalThis.location.hash).toBe('#/machines');
        expect(result.errors.text).toBe('');
    });

    test('a control reached as soon as its page is drawn keeps the focus, so the key pressed next is its own', async () => {
        // Given - Machines opened, and its Stop reached in the very drawing that brought it
        at('#/overview');
        const reached = new MutationObserver(() => {
            const stop = [...document.querySelectorAll('button')].find(
                (one) => one.textContent === 'Stop',
            );
            if (stop !== undefined) {
                reached.disconnect();
                stop.focus();
            }
        });
        const result = await component.render(shell(), async (visitor) => {
            await visitor.see(heading('overview'));
            reached.observe(document.body, { childList: true, subtree: true });
            await visitor.click(button('Machines'));
            await visitor.see(heading('machines'));
            await visitor.press('Enter');
            await visitor.see(content('Stopped domekitchen-linux in 2 s'));
        });

        // Then - the title did not take the key from it
        expect(result.errors.text).toBe('');
    });

    test('a filter replaces the address and fills no Back, and what a page says reaches the live region', async () => {
        // Given - Machines opened from the Command post, filtered, then a stop said
        at('#/overview');
        const result = await component.render(shell(), async (visitor) => {
            await visitor.click(button('Machines'));
            await visitor.click(button('Running only'));
            await visitor.click(button('Stop'));
            await visitor.see(content('Stopped domekitchen-linux in 2 s'));
        });

        // Then - the filter is in the address, and Back holds only the Command post
        expect(globalThis.location.hash).toBe('#/machines?state=running');
        expect(result.html.text).not.toMatch(/aria-label="Back"[^>]*disabled/u);
    });

    test('folds a device to its count, and unfolds it', async () => {
        // Given - the Mac mini folded
        at('#/overview');
        const result = await component.render(shell(), async (visitor) => {
            await visitor.click(button('Hide the machines of Mac mini'));
            await visitor.gone(button('tmp-bench9'));
        });

        // Then - its machines are gone and its head counts them
        expect(result.html.text).toContain('<span class="t3 small">4</span>');
        expect(result.html.text).toContain('aria-label="Show the machines of Mac mini"');
    });

    test('the spaces Agent and OS are closed to a press and say they come later, by their keys', async () => {
        // Given - the window on the Command post
        at('#/overview');
        const result = await component.render(shell(), async (visitor) => {
            await visitor.see(heading('overview'));
        });

        // Then - Machine is the space shown, the two others say soon, each names its key
        expect(result.html.text).toContain('aria-checked="true" data-sp="machine"');
        expect(result.html.text).toContain('aria-disabled="true" aria-label="Agent, soon"');
        expect(result.html.text).toContain('title="Agent · soon (⌘2)"');
        expect(result.html.text).toContain('title="OS · soon (⌘3)"');
    });

    test('says in one line why a space that comes later opens nothing', async () => {
        // Given - the note of Agent open
        const result = await component.render(
            <Space note="agent" press={() => undefined} />,
            async (visitor) => {
                await visitor.see(content('Agents come after the beta.'));
            },
        );

        // Then - the note is a status a reader hears
        expect(result.html.text).toContain(
            '<div class="spop" role="status">Agents come after the beta.</div>',
        );
    });

    test('⌘K and the Find button call the opener they are handed', async () => {
        // Given - the window, ⌘K pressed, then Find pressed
        at('#/overview');
        const find = vi.fn<() => void>();
        await component.render(shell(find), async (visitor) => {
            await visitor.see(heading('overview'));
            await visitor.press(chord('Meta', 'k'));
            await visitor.click(button('Find or do (⌘K)'));
        });

        // Then - the opener was called twice
        expect(find).toHaveBeenCalledTimes(2);
    });

    test('a route no page draws says there is no such place, and leads to the Command post', async () => {
        // Given - the Journal, which no page of this window draws
        at('#/journal');
        const result = await component.render(shell(), async (visitor) => {
            await visitor.see(content('Go to the Command post'));
        });

        // Then - the breadcrumb still names the place, and the way back is the Command post
        expect(result.html.text).toContain('<b>Journal</b>');
        expect(result.html.text).toContain(
            'No such place. <a href="#/overview">Go to the Command post</a>',
        );
    });

    test('shows a running operation as a chip on other pages, never on its own machine', async () => {
        // Given - a stop running on domekitchen-linux, seen from the Command post, then from its machine
        const running: ShellView = {
            ...SHOWN,
            running: [{ label: 'Stopping domekitchen-linux…', target: 'domekitchen-linux' }],
        };
        at('#/overview');
        const elsewhere = await component.render(shell(undefined, running), async (visitor) => {
            await visitor.see(button('Stopping domekitchen-linux…'));
        });
        at('#/machine/domekitchen-linux/overview');
        const there = await component.render(shell(undefined, running), async (visitor) => {
            await visitor.see(heading('machine'));
        });

        // Then - the chip is on the Command post alone
        expect(elsewhere.html.text).toContain('class="opchip"');
        expect(there.html.text).not.toContain('class="opchip"');
    });

    test('the chip of an act on an image leads to the images', async () => {
        // Given - an image that updates, named like a machine
        const label = 'Updating domekitchen-linux…';
        at('#/overview');
        await component.render(
            shell(undefined, { ...SHOWN, running: [{ image: true, label, target: '' }] }),
            async (visitor) => {
                // When - its chip is pressed
                await visitor.click(button(label));
            },
        );

        // Then - no machine is opened
        expect(globalThis.location.hash).toBe('#/library/images');
    });

    test('draws a spawn in flight as its line of steps under its name', async () => {
        // Given - domekitchen-linux spawning, at its second step
        const spawning: ShellView = {
            ...SHOWN,
            devices: SHOWN.devices.map((device) => ({
                ...device,
                machines: device.machines.map((each) =>
                    each.id === 'domekitchen-linux'
                        ? {
                              ...each,
                              spawning: {
                                  at: 1,
                                  done: 'Spawned',
                                  label: 'Spawning domekitchen-linux…',
                                  running: 0.5,
                                  steps: [
                                      { name: 'The system image', usually: 900 },
                                      { name: 'Boot', usually: 2000 },
                                      { name: 'Its agent', usually: 2400 },
                                      { name: 'Its checks', usually: 2200 },
                                  ],
                              },
                              tone: 'busy',
                          }
                        : each,
                ),
            })),
        };
        at('#/overview');
        const result = await component.render(shell(undefined, spawning), async (visitor) => {
            await visitor.see(heading('overview'));
        });

        // Then - one thin line of four steps sits in its row
        expect(result.html.text).toContain(
            '<span class="nbl"><div aria-label="Spawning domekitchen-linux…"',
        );
        expect(result.html.text).toContain('class="segs thin"');
    });

    test('opens Overview for a tab the machine lacks, replacing the address', async () => {
        // Given - an address on a tab no module gives web-server
        at('#/machine/web-server/backups');
        await component.render(shell(), async (visitor) => {
            await visitor.see(content('Overview'));
        });

        // Then - the address is its Overview
        expect(globalThis.location.hash).toBe('#/machine/web-server/overview');
    });

    test('walks the frame by Tab in the order it is drawn, from the skip link on', async () => {
        // Given - the Command post, whose title holds the focus and closes the page, then four Tabs
        at('#/overview');
        await component.render(shell(), async (visitor) => {
            await visitor.see(focused(heading('overview')));
            await visitor.press('Tab');
            await visitor.see(focused(link('Skip to content')));
            await visitor.press('Tab');
            await visitor.press('Tab');
            await visitor.press('Tab');
            await visitor.see(focused(button('Machines')));
        });

        // Then - the space, then the Command post, then Machines took the focus after the skip link
        expect(globalThis.location.hash).toBe('#/overview');
    });

    test('on a phone, the menu opens the sidebar as a dialog that holds the focus, and Escape gives it back', async () => {
        // Given - a phone on Machines, the menu opened, Tab walked back past the first stop, then Escape
        at('#/machines');
        const result = await component
            .viewport({ height: 844, width: 390 })
            .render(shell(), async (visitor) => {
                await visitor.click(button('Open the menu'));
                await visitor.see(dialog('Sidebar'));
                await visitor.see(focused(button('Machines')));
                await visitor.press(chord('Shift', '{Tab}'));
                await visitor.press(chord('Shift', '{Tab}'));
                await visitor.press(chord('Shift', '{Tab}'));
                await visitor.see(focused(button('Settings')));
                await visitor.press('Escape');
                await visitor.gone(dialog('Sidebar'));
                await visitor.see(focused(button('Open the menu')));
            });

        // Then - nothing was said wrong on the way
        expect(result.errors.text).toBe('');
    });

    test('the edge is keyboard operable and restores the chosen width', async () => {
        // Given - a desktop window
        at('#/overview');
        let folded: null | string = null;
        const result = await component.render(shell(), async (visitor) => {
            await visitor.see(heading('overview'));
            const handle = document.querySelector<HTMLElement>(
                '[role="separator"][aria-controls="nav"]',
            );
            if (!handle) {
                throw new Error('No keyboard resize handle');
            }
            handle.focus();
            await visitor.press('ArrowRight');
            await visitor.press('Enter');
            folded = handle.getAttribute('aria-valuenow');
            await visitor.press('Enter');
        });
        // Then - the larger width survives collapsing
        expect(folded).toBe('0');
        expect(result.html.text).toContain('aria-valuenow="272"');
    });

    test('keeps a served extension address even without a dedicated module', async () => {
        // Given - a tab from an installed extension
        at('#/machine/web-server/reports');
        await component.render(
            shell(undefined, { ...SHOWN, extensions: { reports: 'Reports' } }),
            async (visitor) => {
                await visitor.see(heading('machine'));
            },
        );
        // Then - dispatch reaches the generic view
        expect(globalThis.location.hash).toBe('#/machine/web-server/reports');
    });
});
