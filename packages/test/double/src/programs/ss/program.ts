import { defineModel } from '../../define.ts';
import { listen, refused, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

const listeners: Respond = (state) => {
    if (state.hardware.kernel !== 'Linux') {
        return [refused, state];
    }
    const lines = state.listeners().map((listener) => {
        const six = listener.address.includes(':');
        const local = six
            ? `[${listener.address}]:${listener.port}`
            : `${listener.address}:${listener.port}`;
        return `LISTEN 0      4096   ${local.padEnd(27)} ${six ? '[::]:*' : '0.0.0.0:*'}\n`;
    });
    return [said({ stdout: lines.join('') }), state];
};

export const program = defineModel({
    scenarios: [{ respond: listeners, shape: '-Hltn' }],
    description:
        '`ss -Hltn`, on Ubuntu, the TCP sockets of the machine that listen, one line each and no head: its state, its two queues, the address and port it listens at, an IPv6 address in brackets, and the peer it waits for, any port of its family. The queues are constants the state does not hold, and the padding of the columns is a HYPOTHESIS of 2026-11-30, settled by the first real run that starts a listener: a reader splits a line on its blanks. A case starts a listener by `listening`. A kernel that is not Linux is refused. It reads nothing of a machine.',
    program: 'ss',
    serves: { listening: listen },
});
