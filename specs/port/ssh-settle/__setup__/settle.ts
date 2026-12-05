import { parseArgs } from 'node:util';

import { capabilities } from './capabilities.ts';
import { handshakes } from './handshakes.ts';
import type { Oracle } from './handshakes.ts';
import { agentCases, oracleLink } from './oracle.ts';
import { story } from './story.ts';

// value: the harness's one program, run as it is or built by `bun build --compile`: `capabilities`, `link` against
// the Go oracle's program, or `story` against a real sshd; it prints its evidence and exits with the count of the
// checks that failed.
const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
        door: { type: 'string' },
        'go-key': { type: 'string' },
        guest: { type: 'string' },
        host: { type: 'string' },
        'host-line': { type: 'string' },
        key: { type: 'string' },
        oracle: { type: 'string' },
        pin: { type: 'string' },
        port: { type: 'string' },
        'ts-key': { type: 'string' },
        user: { type: 'string' },
    },
});

const given = (name: keyof typeof values): string => {
    const value = values[name];
    if (value === undefined) {
        throw new Error(`--${name} is needed`);
    }
    return value;
};

const run = async (): Promise<string[]> => {
    switch (positionals[0]) {
        case 'capabilities': {
            return capabilities();
        }
        case 'link': {
            const oracle: Oracle = {
                door: Number(given('door')),
                goKey: given('go-key'),
                program: given('oracle'),
                tsKey: given('ts-key'),
            };
            return [
                ...(await handshakes(oracle)),
                '',
                ...(await oracleLink(oracle)),
                '',
                ...(await agentCases(oracle, given('guest'))),
            ];
        }
        case 'story': {
            const told = await story({
                host: given('host'),
                hostLine: (await Bun.file(given('host-line')).text()).trim(),
                key: given('key'),
                pin: given('pin'),
                port: Number(given('port')),
                user: given('user'),
            });
            return told.lines;
        }
        default: {
            throw new Error('usage: settle capabilities | link ... | story ...');
        }
    }
};

const lines = await run();
process.stdout.write(`${lines.join('\n')}\n`);
process.exit(lines.filter((line) => /(^|\s)FAIL\s/u.test(line)).length);
