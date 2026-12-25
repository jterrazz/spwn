import { defineModel } from '../../define.ts';
import { listen, refused, said, uint16 } from '../../program.ts';
import type { Respond } from '../../program.ts';

function parsed(address: string): undefined | URL {
    try {
        return new URL(address);
    } catch {
        return undefined;
    }
}

// value: what `curl` says of a server that took the request and answered nothing in five seconds, the time it gave up at
// written as a real one is, a few milliseconds past the bound. No time passes here.
const unanswered = said({
    exit: 28,
    stderr: 'curl: (28) Operation timed out after 5002 milliseconds with 0 bytes received\n',
});

function answered(status: number): ReturnType<typeof said> {
    if (status === 0) {
        return unanswered;
    }
    if (status >= 200 && status < 300) {
        return said({});
    }
    if (status >= 400 && status < 600) {
        return said({
            exit: 22,
            stderr: `curl: (22) The requested URL returned error: ${status}\n`,
        });
    }
    return refused;
}

const ask: Respond = (state, words) => {
    const url = parsed(words.url ?? '') ?? new URL('unknown:');
    if (url.hostname.endsWith('.invalid')) {
        return [
            said({ exit: 6, stderr: `curl: (6) Could not resolve host: ${url.hostname}\n` }),
            state,
        ];
    }
    const port = uint16(url.port);
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || port === undefined) {
        return [refused, state];
    }
    const listener = state.loopback(port);
    return [listener === undefined ? refused : answered(listener.http), state];
};

export const program = defineModel({
    scenarios: [{ respond: ask, shape: '-fsS -o /dev/null --max-time 5 -- <url>' }],
    description:
        '`curl -fsS -o /dev/null --max-time 5 -- <url>`: a loopback port over HTTP, silent for 2xx and exit 22 from 400, exit 28 for one that never answers; a host of `.invalid` unresolved, exit 6; anything else is refused.',
    program: 'curl',
    serves: { listening: listen },
});
