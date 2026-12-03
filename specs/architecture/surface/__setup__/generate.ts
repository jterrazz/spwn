import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { apis, emit, refused, root } from './emit.ts';

// invariant: both surfaces are emitted before either is written, and a surface that changed under the number it had
// is refused, so `make generate` never writes a break the number does not say.
const emitted = apis.map((api) => {
    const file = join(api.folder, 'api.txt');
    const path = join(root, file);
    const surface = emit(api);
    const committed = existsSync(path) ? readFileSync(path, 'utf8') : undefined;
    return { path, refusal: refused(committed, surface, file), surface };
});
const refusals = emitted.flatMap((one) => (one.refusal === undefined ? [] : [one.refusal]));
if (refusals.length > 0) {
    process.stderr.write(`${refusals.join('\n')}\n`);
    process.exitCode = 1;
} else {
    for (const one of emitted) {
        writeFileSync(one.path, one.surface);
    }
}
