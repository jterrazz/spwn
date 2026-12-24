import { defineModel } from '../../define.ts';
import { listen, refused, said } from '../../program.ts';
import type { Respond } from '../../program.ts';

const listeners: Respond = (state, words) => {
    if (state.hardware.kernel !== 'Darwin') {
        return [refused, state];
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
        const command = words.fields === '-Fnc' ? 'clistener\n' : '';
        return `p${400 + at}\n${command}f5\nn${address}:${listener.port}\n`;
    });
    return [said({ stdout: lines.join('') }), state];
};

export const program = defineModel({
    scenarios: [{ respond: listeners, shape: '-nP -iTCP -sTCP:LISTEN <fields:-Fn|-Fnc>' }],
    description:
        "`lsof -nP -iTCP -sTCP:LISTEN -Fn` and `-Fnc`, on the Mac, the TCP sockets that listen, in fields: a line of the process, its command (modeled as `listener`) when requested by `-Fnc`, a line of the descriptor, then a line of the name, the address and port it listens at, `*` for every interface and an IPv6 address in brackets; nothing, exiting 1, when nothing listens. Each listener is a process of its own, whose number and descriptor are constants the state does not hold, and which a case reads as any number. A real Mac attested the loopback of both families and the silence; `*` waits for one, since a real run opens nothing beyond the loopback of its guest. That a Mac lists the sockets of the machine's user alone is a HYPOTHESIS of 2026-11-30, which a real run by two users would settle. A case starts a listener by `listening`. A kernel that is not a Mac's is refused. It reads nothing of a machine.",
    program: 'lsof',
    serves: { listening: listen },
});
