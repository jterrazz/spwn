import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { onBase } from '../../../__setup__/branch.ts';
import { generatedDocuments } from './documents.ts';
import { apis, emit, refused, root } from './emit.ts';

// invariant: both surfaces are emitted before either is written, and a surface that changed from the base branch's
// under the number the base gave it is refused, whatever the file of the tree holds, so `make generate` never writes a
// break the number does not say.
const emitted = apis.map((api) => {
    const file = join(api.folder, 'api.txt');
    const surface = emit(api);
    return { path: join(root, file), refusal: refused(onBase(file), surface, file), surface };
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
for (const one of generatedDocuments()) {
    writeFileSync(join(root, one.path), one.text);
}
