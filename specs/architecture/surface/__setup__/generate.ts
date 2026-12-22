import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { apis, emit, marked, root } from './emit.ts';
import { generatedManual } from './manual.ts';
import { markModule } from './mark.ts';

// invariant: every file is made before one is written, so a surface that cannot be emitted, or a page whose proofs
// did not hold, leaves them all as they were. The mark and the pages are made from the surfaces just emitted.
const surfaces = Object.fromEntries(apis.map((api) => [`${api.folder}/api.txt`, emit(api)]));
const surface = surfaces[`${marked.folder}/api.txt`];
if (surface === undefined) {
    throw new Error(`${marked.folder}: no surface is emitted for the API the mark is of`);
}
const made = {
    ...surfaces,
    [marked.file]: markModule(surface),
    ...Object.fromEntries(generatedManual(surfaces).map(({ path, text }) => [path, text])),
};
for (const [path, text] of Object.entries(made)) {
    writeFileSync(join(root, path), text);
}
