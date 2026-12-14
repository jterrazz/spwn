import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { generatedDocuments } from './documents.ts';
import { apis, emit, root } from './emit.ts';

// invariant: both surfaces are emitted before either is written, so a face that cannot be emitted writes neither.
const emitted = apis.map((api) => ({
    path: join(root, api.folder, 'api.txt'),
    surface: emit(api),
}));
for (const one of emitted) {
    writeFileSync(one.path, one.surface);
}
for (const one of generatedDocuments()) {
    writeFileSync(join(root, one.path), one.text);
}
