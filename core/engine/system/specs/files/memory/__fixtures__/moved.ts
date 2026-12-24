import { background } from '../../../../../../kernel/confirmation/context.ts';
import { createSystem, realKernel } from '../../../../composition.ts';
import { peak } from './peak.ts';

// invariant: a program that opens the system over the real kernel for the state folder and the home it is given,
// moves `from` to `to` under the root it is given, and writes, as JSON, the most memory it held, in kibibytes.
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
await files.move(background(), 'from', 'to');
process.stdout.write(JSON.stringify({ peak: peak() }));
