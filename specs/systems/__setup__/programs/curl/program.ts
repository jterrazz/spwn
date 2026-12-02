import { defineModel } from '../../define.ts';
import { listen, said, uint16, unproven } from '../../program.ts';
import type { Process, Respond } from '../../program.ts';

function parsed(address: string): undefined | URL {
    try {
        return new URL(address);
    } catch {
        return undefined;
    }
}

function answered(status: number): ReturnType<typeof said> {
    if (status >= 200 && status < 300) {
        return said({});
    }
    if (status >= 400 && status < 600) {
        return said({
            exit: 22,
            stderr: `curl: (22) The requested URL returned error: ${status}\n`,
        });
    }
    return unproven;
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
        return [unproven, state];
    }
    return [answered(state.loopback(port)?.http ?? 0), state];
};

// invariant: a listener a case starts answers every request over HTTP with its `STATUS`, which it is given.

const listening: Process = (state, env) => ('STATUS' in env ? listen(state, env) : [state, false]);

export const program = defineModel({
    claims: [{ respond: ask, shape: '-fsS -o /dev/null --max-time 5 -- <url>' }],
    description:
        '`curl -fsS -o /dev/null --max-time 5 -- <url>`: a loopback port over HTTP, silent for 2xx and exit 22 from 400; a host of `.invalid` unresolved, exit 6; anything else is unproven.',
    program: 'curl',
    serves: { listening },
});
