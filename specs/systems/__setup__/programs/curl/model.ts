import { listen, said, uint16, unproven } from '../../program.ts';
import type { Model, Process, Respond } from '../../program.ts';

function parsed(address: string): undefined | URL {
    try {
        return new URL(address);
    } catch {
        return undefined;
    }
}

const ask: Respond = (state, words) => {
    const url = parsed(words.url ?? '');
    if (url === undefined) {
        return [unproven, state];
    }
    const host = url.hostname;
    if (host.endsWith('.invalid')) {
        return [said({ exit: 6, stderr: `curl: (6) Could not resolve host: ${host}\n` }), state];
    }
    const port = uint16(url.port);
    if (url.protocol !== 'http:' || host !== '127.0.0.1' || port === undefined) {
        return [unproven, state];
    }
    const status = state.loopback(port)?.http ?? 0;
    if (status >= 200 && status < 300) {
        return [said({}), state];
    }
    if (status >= 400 && status < 600) {
        return [
            said({ exit: 22, stderr: `curl: (22) The requested URL returned error: ${status}\n` }),
            state,
        ];
    }
    return [unproven, state];
};

// invariant: a process a case starts listens until the case ends, and answers every request over HTTP with its
// `STATUS`, its body one byte: `- listening: { ADDRESS: 127.0.0.1, PORT: <port>, STATUS: <status> }`.
const listening: Process = (state, env) => ('STATUS' in env ? listen(state, env) : [state, false]);

// value: `curl -fsS -o /dev/null --max-time 5 -- <url>`, the ask of a check that is a URL, as far as a case has said
// what it answers: over HTTP to a port of the machine's own loopback a process listens on, nothing printed and exit 0
// for a status of 2xx, and from 400 the failure `-f` makes of it, exit 22; a host of the reserved `.invalid` domain,
// which no resolver resolves, exit 6. A port nobody listens on is said with the time the refusal took, which no case can
// say byte for byte, a process that speaks no HTTP or answers 1xx or 3xx is no case yet, and any other host needs a
// network the state does not hold: all are unproven. It reads nothing of a machine.
export function model(): Model {
    return {
        claims: [{ answer: ask, shape: '-fsS -o /dev/null --max-time 5 -- <url>' }],
        program: 'curl',
        serves: { listening },
    };
}
