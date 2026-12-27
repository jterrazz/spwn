import { button, component, content, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Network } from '../../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { EXPOSING } from '../../../../../outbound/engine/fleet/__tests__/exposing.ts';
import { networkOf } from '../../../../../outbound/engine/fleet/exposed.ts';
import { module as network } from '../../network/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

const PLACE = 'domekitchen-linux';
const ANYONE = 'Anyone on the internet can reach it';

function answered<T>(value: T): Follow<T> {
    return (told) => {
        told({ at: 0, kept: false, kind: 'read', value });
        return () => undefined;
    };
}

const engine = (over: Partial<Fleet>): Fleet => ({ ...fixture('unserved'), ...over });

// value: the Ports tab over what the engine serves, once its list of ports is drawn.
async function portsOf(value: Network, fleet = engine({ network: () => answered(value) })) {
    const { Tab } = network;
    return await component.render(
        drawn(<Tab machine={PLACE} />, fleet, heard()),
        async (visitor) => {
            await visitor.see(heading('What listens'));
        },
    );
}

const tunnel = {
    by: 'Cloudflare Tunnel',
    port: 3000,
    url: 'https://app.example.com/',
    wide: true,
};

describe('open', () => {
    test('a port open to the internet is the first line of the Ports tab, also when nothing listens', async () => {
        // Given - a machine whose port 3000 was declared public, and where nothing listens
        const value: Network = { open: [tunnel], ports: [], signIn: UNSERVED };

        // When - its ports are drawn
        const result = await portsOf(value);

        // Then - the sentence, in amber, before what listens, with where to close it and nothing said to be closed
        expect(result.content.text).toMatch(
            /Open to the internet\s*Anyone on the internet can reach it\s*Port 3000, opened by Cloudflare Tunnel outside Spwn\. Close it there\.[\s\S]*What listens\s*No other port listens on it\./u,
        );
        expect(result.html.text).toMatch(/data-tone="warn"[\s\S]*Anyone on the internet/u);
        expect(result.content.text).not.toContain('Nothing listens on it.');
        expect(result.html.text).toMatch(/<details>[\s\S]*https:\/\/app\.example\.com\//u);
    });

    test('a port shared with the internet stands there too, with its button; a private share stays among the shared', async () => {
        // Given - one port Spwn shares with anyone, and one with the tailnet alone
        const wide = { link: 'https://dev.example.ts.net/', port: 8080, reach: 'the internet' };
        const value: Network = {
            ports: [{ port: 22, program: UNSERVED, reach: 'this machine only', what: UNSERVED }],
            shares: [
                wide,
                { link: 'http://dev.example.ts.net:5173/', port: 5173, reach: 'the tailnet' },
            ],
            signIn: UNSERVED,
        };
        const got = heard();
        const { Tab } = network;
        const fleet = { ...fixture('real'), network: () => answered(value) };
        const alone = {
            ...fleet,
            network: () => answered({ ...value, shares: [wide] }),
        };

        // When - the tab is drawn, then the public one, alone, is no longer shared
        const result = await component.render(
            drawn(<Tab machine="This Mac" />, fleet, heard()),
            async (visitor) => {
                await visitor.see(content(ANYONE));
            },
        );
        await component.render(drawn(<Tab machine="This Mac" />, alone, got), async (visitor) => {
            await visitor.click(button('Stop sharing…'));
        });

        // Then - each stands once, and the press asked about the public one
        expect(result.content.text.match(/8080/gu)?.length).toBe(1);
        expect(result.content.text).toMatch(
            /Port 8080, shared by Spwn[\s\S]*Shared[\s\S]*5173[\s\S]*Open to the tailnet/u,
        );
        expect(result.content.text).toContain('No other port is open to other machines.');
        expect(got.asked.map((act) => act.call.inputs.port)).toStrictEqual(['8080']);
    });

    test('a port open on its network alone never says less than who may reach it', async () => {
        // Given - a port declared open through its own network
        const value: Network = {
            open: [{ by: 'its network', port: 8000, wide: false }],
            ports: [],
            signIn: UNSERVED,
        };

        // When - its ports are drawn
        const result = await portsOf(value);

        // Then - its network, and perhaps the internet
        expect(result.content.text).toMatch(
            /Open to other people\s*Anyone on its network can reach it, and maybe the internet\s*Port 8000, opened on its network outside Spwn\. Close it there\./u,
        );
    });

    test('an engine that says nothing of it draws no such section', async () => {
        // Given - an answer that names no declared port
        const result = await portsOf({ ports: [], signIn: UNSERVED });

        // Then - what listens alone
        expect(result.content.text).not.toContain('Open to');
        expect(result.content.text).toContain('Nothing listens on it.');
    });

    test('a public port whose closing failed is still said open, first, and never said closed', async () => {
        // Given - port 3000, which Spwn stopped sharing and the network still serves
        const value: Network = {
            open: [tunnel],
            owed: [{ port: 8443, reach: 'the internet' }],
            ports: [{ port: 8443, program: UNSERVED, reach: 'this machine only', what: UNSERVED }],
            signIn: UNSERVED,
        };

        // When - its ports are drawn
        const result = await portsOf(value);

        // Then - it is said open, in amber, and that Spwn is closing it, with no button that would do the same
        expect(result.content.text).toMatch(
            /Open to the internet[\s\S]*Still open to the internet\. Spwn keeps trying to close it\.\s*Port 8443\.[\s\S]*What listens\s*No other port listens on it\./u,
        );
        expect(result.html.text).toMatch(/data-tone="warn"[\s\S]*Still open to the internet/u);
        expect(result.content.text).not.toMatch(/Nothing listens|Stop sharing|local port/u);
    });

    test('a private port whose closing failed stays among the shared', async () => {
        // Given - port 8080, still served to the tailnet
        const value: Network = {
            owed: [{ port: 8080, reach: 'the tailnet' }],
            ports: [],
            signIn: UNSERVED,
        };

        // When - its ports are drawn
        const result = await portsOf(value);

        // Then - under Shared, and nothing is said of the internet
        expect(result.content.text).toMatch(
            /Shared[\s\S]*8080\s*Still open to the tailnet\s*Spwn keeps trying to close it\./u,
        );
        expect(result.content.text).not.toContain('internet');
    });

    test('every list of ports.list that says a port is open has each of its ports drawn', async () => {
        // Given - an answer with every field of the contract: the reader's own spec holds it to them
        const ports = [...JSON.stringify(EXPOSING).matchAll(/"port":(?<port>\d+)/gu)].map(
            (one) => one.groups?.port ?? '',
        );

        // When - it is drawn
        const result = await portsOf(networkOf(EXPOSING) ?? { ports: [], signIn: UNSERVED });

        // Then - each of them is on the page
        expect(ports).toHaveLength(6);
        expect(ports.filter((one) => !result.content.text.includes(one))).toStrictEqual([]);
    });
});
