import { existsSync, readFileSync } from 'node:fs';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { createSystem, realKernel } from '../../../../composition.ts';

// value: the most memory this program held, in kibibytes: Linux's own count of this program's pages, since its usage
// of resources keeps the most its parent held when it was started; that usage elsewhere.
function peak(): number {
    const status = existsSync('/proc/self/status') ? readFileSync('/proc/self/status', 'utf8') : '';
    const most = /^VmHWM:\s+(\d+) kB$/mu.exec(status)?.[1];
    return most === undefined ? process.resourceUsage().maxRSS : Number(most);
}

// invariant: a program that opens the system over the real kernel for the state folder and the home it is given, sums
// `from/big` under the root it is given, then takes it away as the file of that sum, and writes, as JSON, the sum and
// how much more memory it held at most once summed, and once taken away, than before, in kibibytes.
const [state = '', home = '', root = ''] = process.argv.slice(2);
const told = await createSystem(
    realKernel((code) => {
        throw new Error('the process was asked to end', { cause: code });
    }),
).opened(state, home);
if ('refused' in told) {
    throw new Error(told.refused);
}
const files = await told.local.files(root);
const before = peak();
const sum = await files.digest?.(background(), 'from/big', 1024 * 1024 * 1024);
const summed = peak() - before;
await files.remove(background(), 'from/big', { sum: sum ?? '', there: true });
process.stdout.write(JSON.stringify({ removed: peak() - before, sum, summed }));
