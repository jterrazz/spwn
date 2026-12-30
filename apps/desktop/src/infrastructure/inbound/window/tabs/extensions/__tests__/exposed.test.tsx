import { button, component, content, heading, testId } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import type { Shell } from '../../../../../../application/gateway/shell.ts';
import { module as accounts } from '../../accounts/tab.tsx';
import { module as awake } from '../../awake/tab.tsx';
import { module as network } from '../../network/tab.tsx';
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
    checked: Date.parse('2026-12-13T09:59:00Z'),
    health: 'its check answers',
    keeps: {
        says: 'It started, then stopped again by itself. Next try at 14:05.',
        tone: 'warn' as const,
    },
    server: true,
    tone: 'ok' as const,
};

// value: the accounts tab over an engine whose answer was read at an instant.
async function accountsAt(at: number) {
    const { Tab } = accounts;
    return await component.render(
        drawn(
            <Tab machine="domekitchen-linux" />,
            engine({ accounts: () => answered([], at) }),
            heard(),
        ),
        async () => {
            await Promise.resolve();
        },
    );
}

describe('exposed', () => {
    test("the Storage tab draws what the machine's disk holds, part by part, and what is free", async () => {
        // Given - domekitchen-linux on the fixture
        const got = heard();
        const { Tab } = storage;

        // When - the tab is drawn
        const result = await component.render(
            drawn(<Tab machine="domekitchen-linux" />, fixture(), got),
            async (visitor) => {
                await visitor.see(heading('What its disk holds'));
            },
        );

        // Then - its shares, and its total
        expect(result.content.text).toMatch(
            /120\sGB in all[\s\S]*Caches\s*7\sGB[\s\S]*Everything else\s*64\sGB[\s\S]*Free\s*49\sGB/u,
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
                <Tab machine="domekitchen-linux" />,
                engine({ storage: () => silent() }),
                heard(),
            ),
            async () => {
                await Promise.resolve();
            },
        );
        const refused = await component.render(
            drawn(
                <Tab machine="domekitchen-linux" />,
                engine({ storage: () => unread(SAID) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(content(SAID));
            },
        );
        const stale = await component.render(
            drawn(
                <Tab machine="domekitchen-linux" />,
                engine({ storage: () => answered(kept, at, true) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(heading('What its disk holds'));
            },
        );

        // Then - bones and no figure; the sentence beside a red dot; the figures over their stamp
        expect(waiting.html.text).toContain('aria-busy="true"');
        expect(waiting.content.text).not.toContain('GB');
        expect(refused.html.text).toMatch(
            /data-tone="bad"[\s\S]*the disk of the machine could not be read/u,
        );
        expect(refused.html.text).not.toContain('aria-busy');
        expect(stale.content.text).toMatch(/Everything else\s*67\sGB[\s\S]*as of/u);
    });

    test('ports omits columns with no program or description', async () => {
        // Given - a source that says what each port is for, then an engine that serves the ports alone
        const { Tab } = network;
        const served = {
            ports: [{ port: 5173, program: UNSERVED, reach: 'the tailnet', what: UNSERVED }],
            signIn: UNSERVED,
        };
        const whole = {
            ports: [{ port: 5173, program: 'node', reach: 'the tailnet', what: 'Dev server' }],
            signIn: 'Key only',
        };

        // When - each is drawn
        const full = await component.render(
            drawn(
                <Tab machine="domekitchen-linux" />,
                { ...fixture(), network: () => answered(whole) },
                heard(),
            ),
            async (visitor) => {
                await visitor.see(heading('What listens'));
            },
        );
        const real = await component.render(
            drawn(
                <Tab machine="domekitchen-linux" />,
                engine({ network: () => answered(served) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(heading('What listens'));
            },
        );

        // Then - every column and the sign-in line; the port and its audience alone
        expect(full.content.text).toMatch(
            /Sign-in\s*Key only[\s\S]*5173\s*node\s*Dev server\s*The tailnet/u,
        );
        expect(full.content.text).toMatch(/ssh domekitchen-linux\.spwn\s*Copy/u);
        expect(real.html.text).toMatch(/<td class="mono n1">5173<\/td><td>The tailnet<\/td>/u);
        expect(real.content.text).not.toContain('sshd');
    });

    test('the Accounts tab says each sign-in, and offers to sign in where it is signed out, through Ask', async () => {
        // Given - domekitchen-linux, signed out of GitHub
        const got = heard();
        const { Tab } = accounts;

        // When - Sign in… is pressed
        const result = await component.render(
            drawn(<Tab machine="domekitchen-linux" />, fixture(), got),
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
                inputs: { account: 'github', on: 'domekitchen-linux' },
                name: 'accounts.sign-in',
                windowService: 'GitHub',
            },
        ]);
    });

    test('the vault of a machine draws each secret by its name and what became of its copy, and never anything else of it', async () => {
        // Given - the fixture, then an engine whose secret carries, against the model, a value
        const { Tab } = accounts;
        const leaking = [
            {
                held: 'ready on the machine',
                kind: 'token',
                name: 'deploy-token',
                purpose: UNSERVED,
                value: 'hunter2',
            },
            {
                name: 'old-key',
                purpose: UNSERVED,
                unfinished:
                    'Its removal is not finished: run spwn vault remove old-key --yes again.',
            },
        ];

        // When - each is drawn
        const demo = await component.render(
            drawn(<Tab machine="domekitchen-linux" />, fixture(), heard()),
            async (visitor) => {
                await visitor.click(button('Vault approvals'));
                await visitor.see(heading('Vault entries'));
            },
        );
        const real = await component.render(
            drawn(
                <Tab machine="domekitchen-linux" />,
                engine({ passwords: () => answered(leaking) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.click(button('Vault approvals'));
                await visitor.see(heading('Vault entries'));
            },
        );

        // Then - the demo's three rows; the engine's name, kind and what it read of the copy, and no value in the page
        expect(demo.content.text).toMatch(
            /GitHub token\s*token\s*npm token\s*token\s*Tailscale key\s*key/u,
        );
        expect(real.content.text).toMatch(/deploy-token\s*token · ready on the machine/u);
        expect(real.content.text).toMatch(
            /old-key\s*Its removal is not finished: run spwn vault remove old-key --yes again\./u,
        );
        expect(real.html.text).not.toContain('hunter2');
        expect(real.content.text).toContain(
            'An approved machine is given these at each start, in memory only.',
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
                <Tab machine="domekitchen-linux" />,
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

    test('on the engine, Usage shows the peak load, memory limit and gaps of each series', async () => {
        // Given - an hour with no second reading of load and no first reading of memory
        const { Tab } = usage;
        const cpu = { bars: [12, 12, 40], gaps: [1], max: 100 };
        const memory = { bars: [0, 3, 5], gaps: [0], max: 8 };
        const charts: { gaps: boolean[]; label: null | string }[] = [];

        // When - the tab is drawn
        const result = await component.render(
            drawn(
                <Tab machine="domekitchen-linux" />,
                engine({ usage: (_, metric) => answered(metric === 'cpu' ? cpu : memory) }),
                heard(),
            ),
            async (visitor) => {
                await visitor.see(heading('Memory'));
                for (const graph of document.querySelectorAll('[role="img"]')) {
                    charts.push({
                        gaps: [...graph.children].map((bar) => bar.classList.contains('gap')),
                        label: graph.getAttribute('aria-label'),
                    });
                }
            },
        );

        // Then - each chart names the hour, reports its own values and leaves only its missing bar blank
        expect(charts).toStrictEqual([
            { gaps: [false, true, false], label: 'Load over 1 h' },
            { gaps: [true, false, false], label: 'Memory over 1 h' },
        ]);
        expect(result.content.text).toContain('Peak 40%');
        expect(result.content.text).toMatch(/max 8\sGB/u);
    });

    test('the accounts read before the tab was opened say as of when, and those read since say nothing', async () => {
        // Given - the engine answering with what it read a minute before, then with what it reads now
        const opened = Date.parse('2026-12-13T10:00:00Z');

        // When - each is drawn
        const [before, now] = [await accountsAt(opened - 60_000), await accountsAt(opened)];

        // Then - only the first is dated
        expect(before.content.text).toMatch(/as of .*\d\d:\d\d/u);
        expect(now.content.text).not.toContain('as of');
    });
});
