import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { World } from '../../core/core.js';
import { listen } from './engine.js';

// value: the engine as a program: the folder it holds, then the file that says what the released Spwn holds here.
const [folder, described] = process.argv.slice(2);
if (folder === undefined) {
    console.error('usage: engine <folder> [world.json]');
    process.exit(2);
}
const read =
    described === undefined ? {} : (JSON.parse(readFileSync(described, 'utf8')) as Partial<World>);
const world: World = {
    labels: read.labels ?? [],
    machines: read.machines ?? {},
    room: { folder: path.resolve(folder), home: path.resolve(folder, 'home') },
};
const engine = listen(folder, world);
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
        engine.stop();
        process.exit(0);
    });
}
