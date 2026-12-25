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

// value: an engine of its own that holds one running machine, dev, whose disk cannot be read.
async function running() {
    const place = placed();
    const runs = join(homed(), 'tart-runs');
    ownTart(place, guests(runs));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { mode: 0o700, recursive: true });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    const engine = opened(place.home, { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' });
    const opening = await soon(async () => await answers(place.socket));
    await call(place, '{"call":"machines.create","input":{"name":"dev","image":"base"}}');
    await call(place, '{"call":"machines.start","input":{"name":"dev"}}');
    const left = async () => {
        await engine.stdin.end();
        return await endedWithin(engine);
    };
    return { left, opening, place };
}

// value: the reads a message holds, by their names.
function reads(text: string): readonly string[] {
    return [...text.matchAll(/"key":"(?<read>[a-z.]+) /gu)].map((one) => one.groups?.read ?? '');
}

describe('facts', () => {
    // invariant: whoever watches facts hears what an act changed, whoever asked the act. The fleet, the ports and the
    // needs are watched on one connection, a need is cleared from a terminal, and the connection is handed one message
    // more, which holds the needs without it and neither of the others.
    test('a need cleared from the command line reaches an open watch in one message that holds the needs alone', async () => {
        // Given - a running machine whose disk cannot be read, which is a need, and a watch of three facts
        const { left, opening, place } = await running();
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
        const ended = await left();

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

    test('an act of the command line reaches an open watch with the one read it changed', async () => {
        // Given - a running machine, and a watch of three reads, one of which the hour of the upkeep is in
        const { left, place } = await running();
        const wanted = ['extensions.list', 'permissions.list', 'upkeep.show'];
        const watch = await watched(
            place,
            wanted.map((name) => JSON.stringify({ call: name })),
        );
        const first = await soon(
            () => new Set(watch.messages.flatMap(({ text }) => reads(text))).size === 3,
        );
        await Bun.sleep(500);
        const before = watch.messages.length;

        // When - that hour is moved from the command line
        const setting = following(place.home, ['upkeep', 'set', '--at', '04:00']);
        const since = (): readonly string[] => watch.messages.slice(before).map(({ text }) => text);
        const heard = await soon(() => since().some((text) => text.includes('04:00')));
        await Bun.sleep(500);
        const told = new Set(since().flatMap(reads));
        await setting.interrupt();
        watch.left();
        await left();

        // Then - the upkeep came, and no other read
        expect([first, heard, [...told]]).toStrictEqual([true, true, ['upkeep.show']]);
    }, 60_000);
});
