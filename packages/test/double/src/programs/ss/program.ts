import { defineModel } from '../../define.ts';
import { listen, refused, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

// value: the two addresses of a listener as `ss` writes them: every interface is `*`, an IPv6 address stands in brackets,
// and the peer is any address of the same family.
function ends(address: string): { readonly local: string; readonly peer: string } {
    if (address === '::') {
        return { local: '*', peer: '*' };
    }
    return address.includes(':')
        ? { local: `[${address}]`, peer: '[::]' }
        : { local: address, peer: '0.0.0.0' };
}

function widest(words: readonly string[]): number {
    return Math.max(...words.map((word) => word.length));
}

const listeners: Respond = (state) => {
    if (state.hardware.kernel !== 'Linux') {
        return [refused, state];
    }
    const rows = state
        .listeners()
        .map(({ address, port }) => ({ ...ends(address), port: `${port}` }));
    const local = widest(rows.map((row) => row.local));
    const ports = widest(rows.map((row) => row.port));
    const peer = widest(rows.map((row) => row.peer));
    const lines = rows.map(
        (row) =>
            `LISTEN 0      4096   ${row.local.padStart(local)}:${row.port.padEnd(ports)} ${row.peer.padStart(peer)}:*\n`,
    );
    return [said({ stdout: lines.join('') }), state];
};

export const program = defineModel({
    scenarios: [{ respond: listeners, shape: '-Hltn' }],
    description:
        '`ss -Hltn`, on Ubuntu, the TCP sockets of the machine that listen, one line each and no head: its state, its two queues, the address and port it listens at, an IPv6 address in brackets, `*` for every interface, and the peer it waits for, any port of its family. Each address is pushed right to the widest one and each port left, as Ubuntu wrote them on 2026-12-23. The queues are constants the state does not hold. The real order of several listeners changes from one machine to the next, so a case starts one. A case starts a listener by `listening`. A kernel that is not Linux is refused. It reads nothing of a machine.',
    program: 'ss',
    serves: { listening: listen },
});
