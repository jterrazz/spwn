import { join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../../kernel/secret/value.ts';
import { createSystem, realKernel } from '../../../../../system/composition.ts';
import { keychainFile } from '../../../../../vault/composition.ts';

const [act = '', home = '', path = ''] = process.argv.slice(2);
const kernel = realKernel((code) => {
    throw new Error('the process was asked to end', { cause: code });
});
const told = await createSystem(kernel).opened(join(home, '.local/state/spwn-next'), home);

try {
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    const keys = keychainFile(told.local.keychain, path);
    if (act === 'keep') {
        await keys.keep(background(), 'vault.a', hold('a', new TextEncoder().encode('kept')));
        process.stdout.write('kept');
    } else {
        const value = await keys.open(background(), 'vault.a');
        process.stdout.write(new TextDecoder().decode(value.reveal()));
    }
} catch (error) {
    process.stdout.write(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
}
