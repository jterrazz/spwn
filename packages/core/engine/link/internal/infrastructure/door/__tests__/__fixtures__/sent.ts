import { existsSync, readFileSync } from 'node:fs';
import { connect } from 'node:net';

import { background } from '../../../../../../../kernel/confirmation/context.ts';
import { guest } from '../../guest.ts';
import { Held } from '../__setup__/held.ts';

// value: the most memory this program held, in kibibytes: Linux's own count of its pages, its usage of resources
// elsewhere.
function peak(): number {
    const status = existsSync('/proc/self/status') ? readFileSync('/proc/self/status', 'utf8') : '';
    const most = /^VmHWM:\s+(\d+) kB$/mu.exec(status)?.[1];
    return most === undefined ? process.resourceUsage().maxRSS : Number(most);
}

// value: that many bytes in parts of 256 KiB, each a buffer of its own, as a file of this Mac comes.
async function* parts(size: number): AsyncGenerator<Uint8Array> {
    for (let left = size; left > 0; left -= 256 * 1024) {
        yield await Promise.resolve(new Uint8Array(256 * 1024).fill(left % 251));
    }
}

// value: a program that sends, first thing it does, that many mebibytes to the guest on a port of this host, and
// writes, in one line, how many bytes came there and the memory it took over what it held before, in kibibytes.
const [port = '', fingerprint = '', size = ''] = process.argv.slice(2);
const shell = await guest(background(), connect(Number(port), '127.0.0.1'), new Held().key, {
    fingerprint,
    user: 'admin',
});
const before = peak();
const { output } = await shell.run(
    background(),
    ['cat'],
    parts(Number(size) * 1024 * 1024),
    1024,
);
shell.close();
process.stdout.write(`${new TextDecoder().decode(output).trim()} ${String(peak() - before)}`);
