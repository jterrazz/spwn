import { defineProgram } from '../../define.ts';
import { listen, quote, said, uint16, unproven } from '../../program.ts';
import type { Respond } from '../../program.ts';

// value: the first port of the dynamic range, and the ports of it Ubuntu's `/etc/services` names.

const dynamic = 49_152;
const named = new Set([57_000, 60_177, 60_179]);

const ask: Respond = (state, words) => {
    const host = words.host ?? '';
    const port = words.port ?? '';
    if (host.endsWith('.invalid')) {
        return [
            said({
                exit: 1,
                stderr: `nc: getaddrinfo for host ${quote(host)} port ${port}: Name or service not known\n`,
            }),
            state,
        ];
    }
    const number = uint16(port);
    if (
        host !== '127.0.0.1' ||
        number === undefined ||
        number < dynamic ||
        named.has(number) ||
        String(number) !== port ||
        state.loopback(number) === undefined
    ) {
        return [unproven, state];
    }
    return [said({ stderr: `Connection to ${host} ${port} port [tcp/*] succeeded!\n` }), state];
};

// value: OpenBSD's `nc -z -w 5 <host> <port>`, Ubuntu's, the ask of a check that is a host and a port, as far as a case
// has said what it answers: a port of the machine's own loopback a process listens on is said reached on stderr, exit
// 0, with the name the system's table of services gives the port, `*` for one of the dynamic range from 49152 that
// Ubuntu's table leaves unnamed; a host of the reserved `.invalid` domain, which no resolver resolves, is said
// unresolved, exit 1. A port nobody listens on exits 1 and prints nothing, which the case grammar cannot say, a port
// the table names is said by a name the state does not hold, and any other host needs a network it does not hold
// either: all three are unproven. It reads nothing of a machine.

export const program = defineProgram({
    claims: [{ respond: ask, shape: '-z -w 5 <host> <port>' }],
    program: 'nc',
    serves: { listening: listen },
});
