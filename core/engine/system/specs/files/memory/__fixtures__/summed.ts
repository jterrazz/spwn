import { background } from '../../../../../../kernel/confirmation/context.ts';
import { createSystem, realKernel } from '../../../../composition.ts';
import { peak } from './peak.ts';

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
