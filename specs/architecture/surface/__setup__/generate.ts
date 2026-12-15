import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { generatedDocuments } from './documents.ts';
import { apis, emit, marked, root } from './emit.ts';
import { markModule } from './mark.ts';

// invariant: both surfaces are emitted before either is written, so a face that cannot be emitted writes neither.
const emitted = apis.map((api) => ({
    path: join(root, api.folder, 'api.txt'),
    surface: emit(api),
}));
for (const one of emitted) {
    writeFileSync(one.path, one.surface);
}
// invariant: the mark is written from the surface just emitted, which declares it a text: one run settles both.
const surface = emitted.find((one) => one.path === join(root, marked.folder, 'api.txt'))?.surface;
if (surface === undefined) {
    throw new Error(`${marked.folder}: no surface is emitted for the API the mark is of`);
}
writeFileSync(join(root, marked.file), markModule(surface));
for (const one of generatedDocuments()) {
    writeFileSync(join(root, one.path), one.text);
}
