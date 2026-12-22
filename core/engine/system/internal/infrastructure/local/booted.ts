import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Kernel } from '../../../contract/kernel.ts';
import type { Runner } from '../../../contract/local.ts';

// value: where Linux says which start of the computer this is, and what macOS answers it by: a word drawn at random at
// each start, which a clock set again never changes, where the time of the start moves with it.
const linuxStart = '/proc/sys/kernel/random/boot_id';
const macStart = { args: ['-n', 'kern.bootsessionuuid'], program: '/usr/sbin/sysctl' };

const written = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/u;

type Read = Pick<Kernel, 'boot' | 'named'>;

// value: what the file of Linux says, none on a system that has no such file.
async function onLinux(kernel: Read): Promise<string | undefined> {
    const { boot } = kernel;
    const opened = await boot.openFile(linuxStart);
    if ('errno' in opened) {
        const why = kernel.named(opened.errno);
        if (why === 'ENOENT') {
            return undefined;
        }
        throw new Error(`${linuxStart}: ${why}`);
    }
    try {
        const read = await boot.read(opened.value, 64);
        if ('errno' in read) {
            throw new Error(`${linuxStart}: ${kernel.named(read.errno)}`);
        }
        return new TextDecoder().decode(read.value);
    } finally {
        await boot.close(opened.value);
    }
}

async function onMac(programs: Runner): Promise<string> {
    const { output } = await programs.run(background(), macStart);
    return output;
}

// value: the start of the computer this process runs in, as one word of 32 digits that no other start has.
// invariant: a start that cannot be read is refused, never taken for another one.
export async function booted(kernel: Read, programs: Runner): Promise<string> {
    const said = (await onLinux(kernel)) ?? (await onMac(programs));
    const start = said.trim().toLowerCase();
    if (!written.test(start)) {
        throw new Error('the system did not say which start of the computer this is');
    }
    return start.replaceAll('-', '');
}
