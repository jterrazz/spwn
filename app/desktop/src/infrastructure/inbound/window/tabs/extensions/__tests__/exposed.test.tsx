import { button, component, content, heading, testId } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import type { Shell } from '../../../../../../application/gateway/shell.ts';
import { module as accounts } from '../../accounts/tab.tsx';
import { module as awake } from '../../awake/tab.tsx';
import { module as network } from '../../network/tab.tsx';
import { module as passwords } from '../../passwords/tab.tsx';
import { module as servers } from '../../servers/tab.tsx';
import { module as storage } from '../../storage/tab.tsx';
import { module as usage } from '../../usage/tab.tsx';
import { fixture, silent, unread } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

const SAID = 'the disk of the machine could not be read';

// value: a read answered once with a value, kept or not, at an instant.
function answered<T>(value: T, at = 0, kept = false): Follow<T> {
    return (told) => {
        told({ at, kept, kind: 'read', value });
        return () => undefined;
    };
}

// value: the fleet as the engine serves it, with one of its reads answered as the engine answers it.
function engine(over: Partial<Fleet>): Fleet {
    return { ...fixture('unserved'), ...over };
}

// value: the app macOS does not open at login, writing what its switch is asked.
function closedAtLogin(asked: boolean[]): Shell {
    return {
        allow: () => undefined,
        app: 'Spwn',
        drawn: () => undefined,
        keep: () => undefined,
        kept: () => undefined,
        login: async (next) => {
            asked.push(next);
            return await Promise.resolve({ login: 'granted', state: 'switched' });
        },
        permissions: async () =>
            await Promise.resolve({
                login: 'denied',
                notifications: 'granted',
                'touch-id': 'granted',
            }),
        system: 'macos',
    };
}

// value: a server that does not stay up, as an engine that serves its check alone says it.
const dropping = {
    answersIn: UNSERVED,
    checked: Date.parse('2026-12-13T09:59:00Z'),
    health: 'its check answers',
    keeps: {
        says: 'It started, then stopped again by itself. Next try at 14:05.',
        tone: 'warn' as const,
    },
    server: true,
    uptime: UNSERVED,
};

describe('exposed', () => {
    test("the Storage tab draws what the machine's disk holds, part by part, and what is free", async () => {
        // Given - development-linux on the fixture
        const got = heard();
        const { Tab } = storage;

        // When - the tab is drawn
        const result = await component.render(
            drawn(<Tab machine="development-linux" />, fixture(), got),
            async (visitor) => {
                await visitor.see(heading('What its disk holds'));
            },
        );

        // Then - the demo's legend, and its total
        expect(result.content.text).toMatch(
            /120\sGB in all[\s\S]*Its system\s*14\sGB[\s\S]*Programs\s*22\sGB[\s\S]*Its data\s*28\sGB[\s\S]*Caches\s*7\sGB[\s\S]*Free\s*49\sGB/u,
        );
        expect(result.html.text).toContain('class="share big"');
        expect(result.content.text).not.toContain('is not read yet');
    });

    test('a body whose read has not answered draws bones; one the engine refused says its sentence; one kept says as of when', async () => {
        // Given - the Storage tab over three engines: silent, refusing, and one whose read is kept from ten minutes before
        const { Tab } = storage;
        const kept = {
            free: 50,
            parts: [{ name: 'Caches', size: 3 }],
            rest: { name: 'Everything else', size: 67 },
            total: 120,
        };
        const at = -600_000;

        // When - each is drawn
        const waiting = await component.render(
            drawn(
                <Tab machine="development-linux" />,
                engine({ storage: () => silent() }),
                heard(),
            ),
            async () => {
                await Promise.resolve();
            },
        );
        const refused = await component.render(
            drawn(
                <Tab machine="development-linux" />,
                engine({ storage: () => unread(SAID) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(content(SAID));
            },
        );
        const stale = await component.render(
            drawn(
                <Tab machine="development-linux" />,
                engine({ storage: () => answered(kept, at, true) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(heading('What its disk holds'));
            },
        );

        // Then - bones and no figure; the sentence beside a red dot; the figures under their stamp
        expect(waiting.html.text).toContain('aria-busy="true"');
        expect(waiting.content.text).not.toContain('GB');
        expect(refused.html.text).toMatch(
            /data-tone="bad"[\s\S]*the disk of the machine could not be read/u,
        );
        expect(refused.html.text).not.toContain('aria-busy');
        expect(stale.content.text).toMatch(/as of[\s\S]*Everything else\s*67\sGB/u);
    });

    test('ports omits columns with no program or description', async () => {
        // Given - the fixture, then an engine that serves the ports alone
        const { Tab } = network;
        const served = {
            ports: [{ port: 5173, program: UNSERVED, reach: 'the tailnet', what: UNSERVED }],
            signIn: UNSERVED,
        };

        // When - each is drawn
        const demo = await component.render(
            drawn(<Tab machine="development-linux" />, fixture(), heard()),
            async (visitor) => {
                await visitor.see(heading('What listens'));
            },
        );
        const real = await component.render(
            drawn(
                <Tab machine="development-linux" />,
                engine({ network: () => answered(served) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(heading('What listens'));
            },
        );

        // Then - the demo's rows and its sign-in line; the port and its audience alone
        expect(demo.content.text).toMatch(
            /Sign-in\s*Key only · its key is pinned[\s\S]*22\s*sshd\s*Sign-in\s*Its host only\s*5173\s*node\s*Dev server\s*The tailnet/u,
        );
        expect(demo.content.text).toMatch(/ssh development-linux\.spwn\s*Copy/u);
        expect(real.html.text).toMatch(/<td class="mono n1">5173<\/td><td>The tailnet<\/td>/u);
        expect(real.content.text).not.toContain('sshd');
    });

    test('the Accounts tab says each sign-in, and offers to sign in where it is signed out, through Ask', async () => {
        // Given - development-linux, signed out of GitHub
        const got = heard();
        const { Tab } = accounts;

        // When - Sign in… is pressed
        const result = await component.render(
            drawn(<Tab machine="development-linux" />, fixture(), got),
            async (visitor) => {
                await visitor.see(heading('Sign-ins'));
                await visitor.click(button('Sign in…'));
            },
        );

        // Then - both rows, and one act asked
        expect(result.content.text).toMatch(
            /GitHub\s*Signed out since yesterday[\s\S]*npm\s*Signed in, from the vault/u,
        );
        expect(got.asked.map((one) => one.call)).toStrictEqual([
            {
                inputs: { account: 'github', on: 'development-linux' },
                name: 'accounts.sign-in',
                windowService: 'GitHub',
            },
        ]);
    });

    test('the Passwords tab draws each secret by its name, what it is for and what became of its copy, and never anything else of it', async () => {
        // Given - the fixture, then an engine whose secret carries, against the model, a value
        const { Tab } = passwords;
        const leaking = [
            {
                held: 'ready on the machine',
                kind: 'token',
                name: 'deploy-token',
                purpose: UNSERVED,
                value: 'hunter2',
            },
        ];

        // When - each is drawn
        const demo = await component.render(
            drawn(<Tab machine="development-linux" />, fixture(), heard()),
            async (visitor) => {
                await visitor.see(heading('Vault entries'));
            },
        );
        const real = await component.render(
            drawn(
                <Tab machine="development-linux" />,
                engine({ passwords: () => answered(leaking) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(heading('Vault entries'));
            },
        );

        // Then - the demo's three rows; the engine's name, kind and what it read of the copy, and no value in the page
        expect(demo.content.text).toMatch(
            /GitHub token\s*for Accounts\s*npm token\s*for Accounts\s*Tailscale key\s*to join the tailnet/u,
        );
        expect(real.content.text).toMatch(/deploy-token\s*token · ready on the machine/u);
        expect(real.html.text).not.toContain('hunter2');
        expect(real.content.text).toContain(
            'An approved machine is given these at each start, in memory only.',
        );
    });

    test('the Servers tab says its three figures; on the engine the unmeasured two are a dash', async () => {
        // Given - the web server on the fixture, then a machine of this device on an engine that serves its check alone
        const { Tab } = servers;

        // When - each is drawn
        const demo = await component.render(
            drawn(<Tab machine="web-server" />, fixture(), heard()),
            async (visitor) => {
                await visitor.see(content('Uptime'));
            },
        );
        const real = await component.render(
            drawn(
                <Tab machine="development-linux" />,
                engine({ servers: () => answered(dropping) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(content('Uptime'));
            },
        );

        // Then - the demo's figures; the engine's dashes and its check's word
        expect(demo.content.text).toMatch(
            /Uptime\s*99\.98\s*%\s*over 30 days\s*Answers in\s*12\s*ms\s*Last check\s*\d\d:\d\d\s*Checked every minute/u,
        );
        expect(real.content.text).toMatch(
            /Uptime\s*—\s*Answers in\s*—\s*Last check\s*\d\d:59\s*Its check answers\s*Kept running\s*It started, then stopped again by itself\. Next try at 14:05\./u,
        );
    });

    test('where Spwn does not open at login, the Servers tab of a machine of this device says so with the switch, and that of another device does not', async () => {
        // Given - a server of this device and one of another, in an app macOS does not open at login
        const { Tab } = servers;
        const asked: boolean[] = [];
        const shell = closedAtLogin(asked);

        // When - the tab is drawn, and its switch pressed
        const said: boolean[] = [];
        await component.render(
            drawn(
                <Tab machine="development-linux" />,
                engine({ servers: () => answered(dropping) }),
                {
                    ...heard(),
                    shell,
                },
            ),
            async (visitor) => {
                await visitor.see(
                    content(
                        'Servers come back only while Spwn is open, and it does not open by itself.',
                    ),
                );
                said.push(true);
                // testId: a switch has the role `switch`, which the visitor does not name
                await visitor.click(testId('open-at-login'));
                await visitor.see(
                    content('Servers come back after this Mac restarts, once you log in.'),
                );
                said.push(true);
            },
        );

        const away = await component.render(
            drawn(<Tab machine="web-server" />, fixture(), { ...heard(), shell }),
            async (visitor) => {
                await visitor.see(content('Spwn starts it again when it stops by itself.'));
            },
        );

        // Then - macOS was asked once to open Spwn at login, and the other device's server offers no switch
        expect([asked, said]).toStrictEqual([[true], [true, true]]);
        expect(away.content.text).not.toContain('Open at login');
    });

    test('on the engine, Keep awake says until when from its read, how the device is powered, and never "Awake now" unread', async () => {
        // Given - an engine that keeps the device awake until 18:00, then one that serves nothing of it
        const { Tab } = awake;
        const kept = { kept: { at: '18:00', kind: 'until' as const }, power: 'Plugged in, 80%' };

        // When - each is drawn
        const real = await component.render(
            drawn(<Tab machine="mac-mini" />, engine({ awake: () => answered(kept) }), heard()),
            async (visitor) => {
                await visitor.see(heading('Keep awake'));
            },
        );
        const none = await component.render(
            drawn(<Tab machine="mac-mini" />, engine({}), heard()),
            async (visitor) => {
                await visitor.see(heading('Keep awake'));
            },
        );

        // Then - the figure and the power; then a dash
        expect(real.content.text).toMatch(/Until 18:00\s*Plugged in, 80%/u);
        expect(none.content.text).not.toContain('Awake now');
        expect(none.content.text).not.toContain('Now');
        expect(none.html.text).toContain('class="fig none"');
    });

    test('on the engine, Usage draws its series, a sample never read as a gap', async () => {
        // Given - an engine that serves three samples, the second never read
        const { Tab } = usage;
        const series = { bars: [12, 12, 40], gaps: [1], max: 100 };

        // When - the tab is drawn
        const result = await component.render(
            drawn(
                <Tab machine="development-linux" />,
                engine({ usage: () => answered(series) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(heading('CPU'));
            },
        );

        // Then - two charts, each with one gap
        expect(result.html.text.match(/class="gap"/gu)?.length).toBe(2);
        expect(result.html.text.match(/role="img"/gu)?.length).toBe(2);
    });
});
