import { join } from 'node:path';

import { named, recorded, released, root } from './released.ts';

const commit = named('record');
if (commit !== undefined) {
    const sums = JSON.stringify(released(commit), undefined, 4);
    await Bun.write(join(root, recorded), `${sums}\n`);
}
