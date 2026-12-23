import { describe, expect, test } from 'vitest';

import type { Device, Machine } from '../../../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../../../application/fleet/read.ts';
import { NB } from '../../../../../../application/fleet/said.ts';
import { fleetOf, NOW, once } from '../../../pages/machine/__tests__/fixture.tsx';
import { stateOf } from '../../../pages/machine/machine.ts';
import { roomOf as cardOf } from '../../../pages/overview/post.ts';
import type { Body } from '../body.ts';
import { roomOf } from '../levelled.ts';

const [MAC] = once(fleetOf().devices);

function mac(memories: readonly Machine['memory'][], more: Partial<Device> = {}): Device {
    const one = Array.isArray(MAC?.machines) ? (MAC.machines as readonly Machine[])[0] : undefined;
    if (MAC === undefined || one === undefined) {
        throw new Error('the fixture holds a Mac and a machine');
    }
    const machines = memories.map((memory, at) => ({
        ...one,
        id: `m${String(at)}`,
        memory,
        name: `m${String(at)}`,
        power: 'running' as const,
    }));
    return { ...MAC, kept: UNSERVED, machines, memory: 64, reach: 'ok', ...more };
}

function bodyOf(device: Device): Body | undefined {
    const seat = { device, kind: 'device' } as const;
    return roomOf({
        cpu: undefined,
        extensions: [],
        memory: undefined,
        needs: [],
        now: NOW,
        operations: [],
        seat,
        state: stateOf(seat, undefined),
    });
}

// value: what the Mac's own page and its card on the Command post say of the same Mac: the sum, whether it is more than
// value: the Mac has, and the parts of the bar.
function bothOf(device: Device) {
    const body = bodyOf(device);
    const card = cardOf(device, []);
    const room = body?.kind === 'room' ? body : undefined;
    const sum = room?.sum;
    return [
        {
            over: room?.over,
            parts: (room?.segments ?? []).map((one) => one.width / 100),
            said: sum === undefined ? undefined : `${sum.figure}${NB}${sum.unit}`,
        },
        { over: card.over, parts: card.segments.map((one) => one.share), said: card.given },
    ];
}

describe('levelled', () => {
    test('says the same sum as the Command post, and none while a machine is unread or nothing runs', () => {
        // Given - every machine read, a size that is no round number, one unread, both unread, none, and too much given
        const pages = [[8, 16], [7.8125], [8, UNSERVED], [UNSERVED, UNSERVED], [], [48, 32]].map(
            (memories) => bothOf(mac(memories)),
        );
        const said = pages.map(([page]) => page);

        // Then - both pages agree on each, an unread machine is never counted as 0, and too much given is said
        expect(pages.map(([, card]) => card)).toStrictEqual(said);
        expect(said).toStrictEqual([
            { over: undefined, parts: [0.125, 0.25], said: `24${NB}GB given of 64${NB}GB` },
            { over: undefined, parts: [0.1220703125], said: `7.8${NB}GB given of 64${NB}GB` },
            { over: undefined, parts: [0.125], said: undefined },
            { over: undefined, parts: [], said: undefined },
            { over: undefined, parts: [], said: undefined },
            { over: true, parts: [0.6, 0.4], said: `80${NB}GB given of 64${NB}GB` },
        ]);
    });

    test('has a dash for what is not read, and no card for a Mac where nothing runs', () => {
        // Given - a Mac whose one machine is unread, one with none, and one whose machines are not listed yet
        const bodies = [
            mac([UNSERVED]),
            mac([]),
            mac([], { machines: UNSERVED }),
            mac([], { memory: UNSERVED }),
        ].map(bodyOf);

        // Then - unknown is said unknown, and nothing given is not
        expect(bodies).toStrictEqual([
            { kind: 'figure' },
            undefined,
            { kind: 'figure' },
            undefined,
        ]);
    });

    test('says what is free, rounded the same way, where the Mac says what macOS keeps', () => {
        // Given - 12 GB kept for macOS, and a machine given 7.8125
        const body = bodyOf(mac([7.8125], { kept: 12 }));

        // Then - free, in the words of the sum
        expect(body).toMatchObject({ sum: { figure: '44.2', unit: `GB free of 64${NB}GB` } });
    });
});
