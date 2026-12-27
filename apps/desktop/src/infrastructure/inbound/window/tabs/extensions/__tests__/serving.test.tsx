import { component, content, heading } from '@jterrazz/test';
import { flushSync } from 'react-dom';
import { describe, expect, test } from 'vitest';

import type { Serving } from '../../../../../../application/fleet/exposed.ts';
import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Device } from '../../../../../../application/fleet/model.ts';
import { servedOf, UNSERVED } from '../../../../../../application/fleet/read.ts';
import type { Read, Served } from '../../../../../../application/fleet/read.ts';
import { module } from '../../servers/tab.tsx';
import { fixture } from './demo.ts';
import { drawn, heard } from './drawn.tsx';

// value: the Servers tab over what the engine serves, once `title` is drawn.
async function draw(value: Serving, title: string) {
    const { Tab } = module;
    const fleet: Fleet = {
        ...fixture('unserved'),
        servers: () => (told) => {
            told({ at: 0, kept: false, kind: 'read', value });
            return () => undefined;
        },
    };
    return await component.render(
        drawn(<Tab machine="domekitchen-linux" />, fleet, heard()),
        async (visitor) => {
            await visitor.see(heading(title));
        },
    );
}

type Tell<T> = (read: Read<T>) => void;

const answer = <T,>(value: T, at = 0): Read<T> => ({ at, kept: false, kind: 'read', value });

// value: the hour of the page these tabs are drawn in.
const NOW = Date.parse('2026-12-13T10:00:00Z');

// value: a machine whose own row changes with `turn`, and whose server is told by `serve`, with each time it was asked.
function moving(first: Serving) {
    const base = fixture('unserved');
    let devices: readonly Device[] = [];
    base.devices((read) => {
        devices = read.kind === 'read' ? read.value : devices;
    })();
    const rows = new Set<Tell<readonly Device[]>>();
    const servers = new Set<Tell<Served<Serving>>>();
    const asked: boolean[] = [];
    const powered = (power: string) =>
        answer(
            devices.map((device) => ({
                ...device,
                machines: (servedOf(device.machines) ?? []).map((one) => ({ ...one, power })),
            })),
        );
    let last = first;
    let [row, server] = [powered('running'), answer<Served<Serving>>(first)];
    const fleet: Fleet = {
        ...base,
        devices: (told) => {
            rows.add(told);
            told(row);
            return () => {
                rows.delete(told);
            };
        },
        servers: () => (told, again) => {
            asked.push(again === true);
            servers.add(told);
            told(server);
            return () => {
                servers.delete(told);
            };
        },
    };
    return {
        asked,
        fleet,
        serve: (value: Serving): void => {
            last = value;
            server = answer<Served<Serving>>(value, NOW);
            for (const told of servers) {
                told(server);
            }
        },
        // value: what was read stays, kept, as while it is read again or once the engine is gone; with a retry once it is late.
        silence: (retry?: () => void): void => {
            const late =
                retry === undefined ? {} : { refresh: { kind: 'waiting', retry } as const };
            server = { at: NOW, kept: true, kind: 'read', value: last, ...late };
            for (const told of servers) {
                told(server);
            }
        },
        turn: (power: string): void => {
            row = powered(power);
            for (const told of rows) {
                told(row);
            }
        },
    };
}

// value: a server that runs, kept running, then the same one stopped.
const RUNS: Serving = {
    checked: Date.parse('2026-12-13T09:59:00Z'),
    health: 'its check answers',
    keeps: { says: 'Spwn starts it again when it stops by itself.', tone: 'ok' },
    runs: true,
    server: true,
    tone: 'ok',
};
const STOPS: Serving = {
    ...RUNS,
    health: 'it does not answer',
    keeps: { says: 'It is stopped. Spwn starts it within a minute.', tone: 'warn' },
    runs: false,
    tone: 'warn',
};

describe('serving', () => {
    test('the Servers tab follows the row of the machine, and reads its server again once for each change', async () => {
        // Given - a server that runs, kept running
        const { asked, fleet, serve, turn } = moving(RUNS);
        const { Tab } = module;
        const drew: string[] = [];
        const kept = (): void => {
            drew.push(document.querySelector('.xtab')?.innerHTML ?? '');
        };

        // When - its machine stops, its server is read, then its machine comes back
        await component.render(
            drawn(<Tab machine="domekitchen-linux" />, fleet, heard()),
            async (visitor) => {
                await visitor.see(content('Spwn starts it again when it stops by itself.'));
                turn('stopped');
                await visitor.see(content('It is stopped. Spwn is reading what comes next.'));
                kept();
                serve(STOPS);
                await visitor.see(content('It is stopped. Spwn starts it within a minute.'));
                turn('running');
                await visitor.see(content('It is running again.'));
                kept();
            },
        );

        // Then - nothing read before is drawn as if it still held, and no read but one for each change
        const [stopped, back] = drew;
        expect(stopped).toContain('Not checked since it stopped');
        expect(back).toContain('Not checked since it came back');
        expect(drew.join('')).not.toMatch(/data-tone="(?:ok|warn)"|Checked at/u);
        expect(asked).toStrictEqual([false, true, true]);
    });

    test('a server read before the row of its machine changes is drawn as it was read, never said to run again', async () => {
        // Given - a server that runs, its machine running
        const { fleet, serve, turn } = moving(RUNS);
        const { Tab } = module;
        const drew: string[] = [];
        const kept = (): void => {
            drew.push(document.querySelector('.xtab')?.textContent ?? '');
        };

        // When - its machine stops: its server says so first, and the row of the machine after it
        await component.render(
            drawn(<Tab machine="domekitchen-linux" />, fleet, heard()),
            async (visitor) => {
                await visitor.see(content('Spwn starts it again when it stops by itself.'));
                flushSync(() => {
                    serve(STOPS);
                });
                kept();
                flushSync(() => {
                    turn('stopped');
                });
                kept();
            },
        );

        // Then - the same words before the row and after it
        const [before, after] = drew;
        expect(before).toContain('It is stopped. Spwn starts it within a minute.');
        expect(before).toContain('It does not answer');
        expect(drew.join('')).not.toMatch(/running again|Not checked since/u);
        expect(after).toBe(before);
    });

    test('once a stop was read, the age of what is drawn is said again when the engine falls silent', async () => {
        // Given - a server read again since its machine stopped
        const { fleet, serve, silence, turn } = moving(RUNS);
        const { Tab } = module;
        const drew: string[] = [];
        const kept = (): void => {
            drew.push(document.querySelector('.xtab .aged')?.textContent ?? '');
        };

        // When - the engine keeps its answer while it is read, answers it, then falls silent
        await component.render(
            drawn(<Tab machine="domekitchen-linux" />, fleet, heard()),
            async (visitor) => {
                await visitor.see(content('Spwn starts it again when it stops by itself.'));
                flushSync(() => {
                    turn('stopped');
                });
                flushSync(() => {
                    silence();
                });
                kept();
                flushSync(() => {
                    serve(STOPS);
                });
                kept();
                flushSync(() => {
                    silence();
                });
                kept();
            },
        );

        // Then - no age while it is read again nor once it is, and its age from then on
        expect(drew.map((one) => one.startsWith('as of '))).toStrictEqual([false, false, true]);
    });

    test('the age of what is drawn is said while it is read again, once that read is late', async () => {
        // Given - a server that runs, kept running
        const { fleet, silence, turn } = moving(RUNS);
        const { Tab } = module;
        const drew: string[] = [];
        const kept = (): void => {
            drew.push(document.querySelector('.xtab .aged')?.textContent ?? '');
        };

        // When - its machine stops and its server is read again, then that read takes too long
        await component.render(
            drawn(<Tab machine="domekitchen-linux" />, fleet, heard()),
            async (visitor) => {
                await visitor.see(content('Spwn starts it again when it stops by itself.'));
                flushSync(() => {
                    turn('stopped');
                });
                flushSync(() => {
                    silence();
                });
                kept();
                flushSync(() => {
                    silence(() => undefined);
                });
                kept();
            },
        );

        // Then - no age while the read is on time, and its age once it is late
        expect(drew.map((one) => one.startsWith('as of '))).toStrictEqual([false, true]);
    });

    test.each([
        ['read as it opens', false],
        ['kept, then read', true],
    ])(
        'a Servers tab opened as its server stops, %s, never says that it is running again',
        async (_, isKept) => {
            // Given - a server just read stopped, before the row of its machine says so
            const { fleet, serve, silence, turn } = moving(STOPS);
            const { Tab } = module;
            if (isKept) {
                silence();
            }
            const drew: string[] = [];
            const kept = (): void => {
                drew.push(document.querySelector('.xtab')?.textContent ?? '');
            };

            // When - the tab opens, its server is read, then the row says it too
            await component.render(
                drawn(<Tab machine="domekitchen-linux" />, fleet, heard()),
                async (visitor) => {
                    await visitor.see(heading('Server'));
                    flushSync(() => {
                        serve(STOPS);
                    });
                    kept();
                    flushSync(() => {
                        turn('stopped');
                    });
                    kept();
                },
            );

            // Then - it is stopped, before the row and after it
            expect(drew.join('')).not.toMatch(/running again|Not checked since/u);
            expect(drew[0]).toContain('It is stopped. Spwn starts it within a minute.');
        },
    );

    test('the Servers tab says what is kept running and what the check answered, and no figure nobody measures', async () => {
        // Given - a server whose check does not answer, then one with no check
        const kept: Serving = {
            checked: Date.parse('2026-12-13T09:59:00Z'),
            health: 'it does not answer',
            keeps: { says: 'Spwn starts it again when it stops by itself.', tone: 'ok' },
            server: true,
            tone: 'warn',
        };
        // When - each is drawn
        const [silent, unset] = [
            await draw(kept, 'Server'),
            await draw(
                { ...kept, health: 'no check is set', keeps: UNSERVED, tone: 'off' },
                'Server',
            ),
        ];

        // Then - one card of plain lines, the hour only where a check was asked
        expect(silent.content.text).toMatch(
            /Server\s*Spwn starts it again when it stops by itself\.\s*It does not answer\s*Checked at \d\d:59/u,
        );
        expect(silent.html.text).toMatch(/data-tone="warn"[\s\S]*It does not answer/u);
        expect(unset.content.text).toContain('No check is set');
        expect(unset.content.text).not.toContain('Checked at');
        expect(`${silent.content.text}${unset.content.text}`).not.toMatch(/Uptime|Answers in|—/u);
    });
});
