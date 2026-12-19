import * as engine from '../../composition.ts';

const exported = Object.keys(engine);
const read = typeof engine.home === 'function' ? (engine.home() ?? null) : null;
process.stdout.write(`${JSON.stringify({ exported, home: read })}\n`);
