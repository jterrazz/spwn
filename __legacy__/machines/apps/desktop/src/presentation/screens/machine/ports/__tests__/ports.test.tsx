import type { PortsPort } from '@jterrazz/station-api';
import { button, component, content, file, region, within } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import {
    heightOf,
    heldPageOver,
    pageOver,
    panelHeight,
    settled,
} from '../../../../../composition/__tests__/page-over';
import { composeReplay } from '../../../../../composition/compose';
import { keyTyped } from '../../../../../domain/machines/machines';
import { recordingsOf } from '../../../../../infrastructure/outbound/engine-replay/recordings';
import { EngineProvider } from '../../../../dependencies/dependencies';
import { GestureConfirm } from '../../../../kit/gestures';
import { Screen } from '../../../../ui/index';
import { MacPortRow } from '../ports';

const recordingFor = await recordingsOf('mini-workspace', 'one-mac', 'stories', 'two-macs');

function portsOver(world: string, machine: string) {
    return pageOver(recordingFor(world), {
        machine: keyTyped(machine),
        page: 'machine',
        tab: 'Ports',
    });
}

const EXPOSED: PortsPort = {
    Answer: '',
    Binds: ['0.0.0.0'],
    Declared: null,
    Device: false,
    Machine: { Name: 'macbook-pro', On: '' },
    PID: 4100,
    Port: 5000,
    Process: 'python3',
    Reach: 2,
    Verified: null,
};

function macPortOver(port: PortsPort) {
    const dependencies = composeReplay({ recording: recordingFor('stories') });
    return (
        <EngineProvider dependencies={dependencies}>
            <Screen>
                <MacPortRow mac="macbook-pro" port={port} target={undefined} />
            </Screen>
            <GestureConfirm />
        </EngineProvider>
    );
}

describe('ports', () => {
    test('the page never gets shorter at its first answer, and grows by the rows the answer adds', async () => {
        // Given - macbook-pro's Ports over stories, its listing held unread
        const route = { machine: keyTyped('macbook-pro'), page: 'machine', tab: 'Ports' } as const;
        const { held, stage, ui } = heldPageOver(recordingFor('stories'), route, 'ports.list');
        const listening = 'What listens on this Mac';
        let heights: number[] = [];
        await component.render(ui, async (visitor) => {
            await settled(stage);
            const before = [heightOf('main'), panelHeight(listening)];

            // When - ports.list answers
            held.release();
            await visitor.see(region(listening));
            await settled(stage);
            heights = [...before, heightOf('main'), panelHeight(listening)];
        });

        // Then - the main region is no shorter, and grows by what its listening panel grows past its one bone, no more
        const [mainBefore = 0, panelBefore = 0, mainAfter = 0, panelAfter = 0] = heights;
        expect(panelBefore).toBeGreaterThan(0);
        expect(mainAfter).toBeGreaterThanOrEqual(mainBefore);
        expect(mainAfter - mainBefore).toBe(panelAfter - panelBefore);
    });

    test("a workspace's shares carry their addresses, and a QR code on demand", async () => {
        // Given - linux-1's Ports over two-macs, two of its ports shared
        const result = await component.render(portsOver('two-macs', 'linux-1'), async (visitor) => {
            await visitor.see(within(region('Shared'), content(':5173')));

            // When - the QR code of its first address is asked for
            await visitor.click(within(region('Port 5173'), button('QR code')));

            // Then - the code is drawn, and the share's own gesture stays offered
            await visitor.see(button('Hide QR code'));
            await visitor.see(within(region('Port 5173'), button('Stop sharing')));
        });
        await expect(result.tree).toMatch(file('./__expected__/two-macs-linux-1.aria.yaml'));
    });

    test.each([1100, 1440])(
        "a share's state mark sits by its port at %i px, clear of the switch of who reaches it",
        async (width) => {
            // Given - linux-1's Ports over two-macs, port 5173 shared and running
            const rects: DOMRect[] = [];
            await component
                .viewport({ height: 900, width })
                .render(portsOver('two-macs', 'linux-1'), async (visitor) => {
                    // When - its row is drawn
                    await visitor.see(within(region('Port 5173'), button('Stop sharing')));
                    const row = document.querySelector('section[aria-label="Port 5173"]');
                    const parts = [
                        row?.querySelector('[role="img"]'),
                        row?.querySelector('[role="group"][aria-label^="Who reaches"]'),
                        [...(row?.querySelectorAll('span') ?? [])].find(
                            (one) => one.textContent === ':5173',
                        ),
                        [...(row?.querySelectorAll('span') ?? [])].find(
                            (one) => one.textContent === 'Vite',
                        ),
                    ];
                    rects.push(
                        ...parts.map((part) => part?.getBoundingClientRect() ?? new DOMRect()),
                    );
                });

            // Then - the mark lies between the port and the name, and nowhere over the switch
            const [
                mark = new DOMRect(),
                reach = new DOMRect(),
                port = new DOMRect(),
                name = new DOMRect(),
            ] = rects;
            expect(mark.width).toBeGreaterThan(0);
            expect(reach.width).toBeGreaterThan(0);
            const apart =
                mark.right <= reach.left ||
                mark.left >= reach.right ||
                mark.bottom <= reach.top ||
                mark.top >= reach.bottom;
            expect(apart).toBe(true);
            expect(mark.left).toBeGreaterThanOrEqual(port.right);
            expect(mark.right).toBeLessThanOrEqual(name.left);
        },
    );

    test("a workspace's listeners that are not shared are listed apart, each with its Share", async () => {
        // Given - linux-1's Ports over stories, 3000 and 5173 shared, 4321 and 9229 listening
        const result = await component.render(portsOver('stories', 'linux-1'), async (visitor) => {
            // When - the listing and the drift have been read
            await visitor.see(region('Listening, not shared'));
            await visitor.see(region('Differs from its file'));
        });

        // Then - the shares, the listeners not shared, and 3000 shared public where its file asks private
        expect(result.content.text).not.toContain('What listens on');
        await expect(result.tree).toMatch(file('./__expected__/stories-linux-1.aria.yaml'));
    });

    test("a workspace whose ports are all shared draws no listener panel, and the engine's verdict heads it", async () => {
        // Given - linux-1's Ports over mini-workspace, both of its listeners shared
        const result = await component.render(
            portsOver('mini-workspace', 'linux-1'),
            async (visitor) => {
                // When - the listing has been read
                await visitor.see(region('Shared'));
            },
        );

        // Then - the listing's verdict and its line, and no panel of listeners
        expect(result.content.text).toContain('2 ports listen.');
        expect(result.content.text).toContain('2 are shared.');
        expect(result.content.text).not.toContain('Listening, not shared');
    });

    test("a far Mac lists its own listeners, its machines' ports left to their tabs", async () => {
        // Given - mac-mini's Ports over stories
        const result = await component.render(portsOver('stories', 'mac-mini'), async (visitor) => {
            // When - the listing has been read
            await visitor.see(content('screensharingd'));
        });

        // Then - port 5900 alone, its reach the engine's
        await expect(result.tree).toMatch(file('./__expected__/stories-mac-mini.aria.yaml'));
    });

    test('a Mac where nothing listens says the listing is empty', async () => {
        // Given - This Mac's Ports over one-mac
        const result = await component.render(
            portsOver('one-mac', 'macbook-pro'),
            async (visitor) => {
                // Then - the empty listing is said, not drawn as zero rows
                await visitor.see(content('Nothing listed on macbook-pro.'));
            },
        );
        expect(result.errors.text).toBe('');
    });

    test('a port reached outside Tailscale is declared public, and the engine says it is done', async () => {
        // Given - a port of this Mac on every interface, which no declaration names
        const result = await component.render(macPortOver(EXPOSED), async (visitor) => {
            await visitor.see(content('python3'));

            // When - Declare it public is clicked
            await visitor.click(button('Declare :5000 public'));

            // Then - it asks nothing, and the engine's answer settles the gesture done on its row
            await visitor.see(content('done'));
        });
        expect(result.errors.text).toBe('');
    });

    test("a VM Overview's calm share keeps no empty state column, so its address has the room", async () => {
        // Given - linux-1's Overview over stories, its port 3000 shared and running
        let gap = -1;
        const result = await component.render(
            pageOver(recordingFor('stories'), {
                machine: keyTyped('linux-1'),
                page: 'machine',
                tab: 'Overview',
            }),
            async (visitor) => {
                // When - its Ports panel is drawn
                await visitor.see(region('Port 3000'));
                const row = document.querySelector('section[aria-label="Port 3000"]');
                const text = row?.querySelector('span[title*="://"]')?.closest('div');
                const stop = [...(row?.querySelectorAll('button') ?? [])].find(
                    (one) => one.textContent === 'Stop sharing',
                );
                gap =
                    (stop?.getBoundingClientRect().left ?? 0) -
                    (text?.getBoundingClientRect().right ?? 0);
            },
        );

        // Then - the address column runs up to the gesture, no state column between them
        expect(gap).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThan(40);
        expect(result.errors.text).toBe('');
    });

    test('a port a declaration already names offers no declare', async () => {
        // Given - the same port, declared public by the LAN
        const declared = { ...EXPOSED, Declared: { machine: '', port: 5000, via: 'lan' } };
        const result = await component.render(macPortOver(declared), async (visitor) => {
            await visitor.see(content('python3'));

            // Then - no gesture is drawn on its row
            await visitor.gone(button('Declare :5000 public'));
        });
        expect(result.errors.text).toBe('');
    });
});
