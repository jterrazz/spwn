import { writeFileSync } from 'node:fs';

import { fileOf, manifestOf, ported } from './written.ts';

for (const name of ported) {
    writeFileSync(fileOf(name), await manifestOf(name));
}
