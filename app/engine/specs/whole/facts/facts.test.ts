import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    answers,
    endedWithin,
    following,
    homed,
    opened,
    placed,
    soon,
    unmade,
} from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, guests, ownTart } from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

type Message = { readonly came: number; readonly text: string };

// value: a watch of facts on a connection of its own, each line it is handed with the time it came at.
async function watched(place: Place, want: readonly string[]) {
    const messages: Message[] = [];
    const decoder = new TextDecoder();
    let rest = '';
    const socket = await Bun.connect({
        socket: {
            data: (_socket, bytes) => {
                const lines = `${rest}${decoder.decode(bytes, { stream: true })}`.split('\n');
                rest = lines.pop() ?? '';
                const came = Date.now();
                messages.push(...lines.map((text) => ({ came, text })));
            },
        },
        unix: place.socket,
    });
    socket.write(`${JSON.stringify({ call: 'facts.watch', input: { want } })}\n`);
    return { left: () => socket.end(), messages };
}

function count(text: string, word: string): number {
    return text.split(word).length - 1;
}

describe('facts', () => {
    // invariant: whoever watches facts hears what an act changed, whoever asked the act. The fleet, the ports and the
    // needs are watched on one connection, a need is cleared from a terminal, and the connection is handed one message
    // more, which holds the needs without it and neither of the others.
    test('a need cleared from the command line reaches an open watch in one message that holds the needs alone', async () => {
        // Given - a running machine whose disk cannot be read, which is a need, and a watch of three facts
        const place = placed();
        const runs = join(homed(), 'tart-runs');
        ownTart(place, guests(runs));
        const base = join(place.machines, 'vms', 'base');
        mkdirSync(base, { mode: 0o700, recursive: true });
        writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
        const engine = opened(place.home, {
            PATH: '/usr/bin:/bin',
            SPWN_MACHINES_HYPERVISOR: 'tart',
        });
        const opening = await soon(async () => await answers(place.socket));
        await call(place, '{"call":"machines.create","input":{"name":"dev","image":"base"}}');
        await call(place, '{"call":"machines.start","input":{"name":"dev"}}');
        const watch = await watched(
            place,
            ['machines.list', 'ports.list', 'needs.list'].map((name) =>
                JSON.stringify({ call: name }),
            ),
        );
        const told = (): string => watch.messages.map(({ text }) => text).join('\n');
        const id = (): string => /"id":"(?<id>[^"]+)","from"/u.exec(told())?.groups?.id ?? '';
        const first = await soon(
            () => told().includes('"name":"dev","state":"running"') && id() !== '',
        );
        await Bun.sleep(500);
        const before = watch.messages.length;

        // When - the need is cleared from the command line
        const clearing = following(place.home, ['needs', 'clear', id()]);
        const heard = await soon(() => watch.messages.length > before);
        await Bun.sleep(500);
        const after = watch.messages.slice(before);
        await clearing.interrupt();
        watch.left();
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - one message came, with the needs alone, within five seconds of the read that no longer finds it
        const { came, text } = after[0] ?? { came: 0, text: '' };
        const at = Number(/"at":(?<at>\d+),/u.exec(text)?.groups?.at);
        expect([opening, first, heard, after.length, ended]).toStrictEqual([
            true,
            true,
            true,
            1,
            0,
        ]);
        expect([
            count(text, '"rev":'),
            text.includes('"key":"needs.list '),
            text.includes('"needs":[]'),
            text.includes('"stale":false'),
            came - at < 5000,
        ]).toStrictEqual([1, true, true, true, true]);
    }, 60_000);
});
