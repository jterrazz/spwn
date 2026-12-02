import { defineProgram } from '../../define.ts';
import { listen, said, unproven } from '../../program.ts';
import type { Respond } from '../../program.ts';

const listeners: Respond = (state) => {
    if (state.hardware.kernel !== 'Darwin') {
        return [unproven, state];
    }
    const listening = state.listeners();
    if (listening.length === 0) {
        return [said({ exit: 1 }), state];
    }
    const lines = listening.map((listener, at) => {
        let { address } = listener;
        if (address === '0.0.0.0' || address === '::') {
            address = '*';
        } else if (address.includes(':')) {
            address = `[${address}]`;
        }
        return `p${400 + at}\nf5\nn${address}:${listener.port}\n`;
    });
    return [said({ stdout: lines.join('') }), state];
};

// value: `lsof -nP -iTCP -sTCP:LISTEN -Fn`, on the Mac, the TCP sockets that listen, in fields: a line of the process,
// a line of the descriptor, then a line of the name, the address and port it listens at, `*` for every interface and
// an IPv6 address in brackets; nothing, exiting 1, when nothing listens, which no case says, since a case says the
// words of every refusal. Each listener is a process of its own, whose number and descriptor are constants the state
// does not hold. That a Mac prints those lines, exits 1 silent, and lists the sockets of the machine's user alone, is a
// HYPOTHESIS of 2026-11-30, settled by the first real run with `SYSTEM=macos`. A case starts a listener by
// `listening`. A kernel that is not a Mac's is unproven. It reads nothing of a machine.

export const program = defineProgram({
    claims: [{ respond: listeners, shape: '-nP -iTCP -sTCP:LISTEN -Fn' }],
    program: 'lsof',
    serves: { listening: listen },
});
