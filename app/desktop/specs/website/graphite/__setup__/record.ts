import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { builtAt, demoed, filed, measured, opened, started } from './measure.ts';
import type { Engine } from './measure.ts';
import type { State, States, Width } from './state.ts';

// invariant: the recorder of the references: `--states <file>` (once or more) names the states, `--demo <path>` the
// invariant: demo's `index.html` they are recorded from, a state of `source: 'built'` is recorded from the graphite
// invariant: build itself (built first, `.artifacts/desktop/graphite/`), and `--out <folder>` writes the records
// invariant: there instead of `reference/<lot>/`, for a dry run. Each record is the place and the size of every part
// invariant: the state lists, read by its reference selector, with what the frame says.
const { values } = parseArgs({
    allowPositionals: true,
    options: {
        demo: { type: 'string' },
        engines: { default: 'cr,wk', type: 'string' },
        out: { type: 'string' },
        states: { multiple: true, type: 'string' },
    },
});

const BUILT = new URL('../../../../../../.artifacts/desktop/graphite/', import.meta.url);

// value: the types the graphite build serves.
const TYPES: Readonly<Record<string, string>> = {
    '.css': 'text/css',
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
};

async function served(): Promise<{ readonly origin: string; readonly server: Server }> {
    const root = BUILT.pathname;
    const server = createServer((request, response) => {
        const path = new URL(request.url ?? '/', 'http://local').pathname;
        const file = join(root, path === '/' ? 'graphite.html' : path);
        if (!file.startsWith(root)) {
            response.writeHead(403).end();
            return;
        }
        try {
            const body = readFileSync(file);
            response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
            response.end(body);
        } catch {
            response.writeHead(404).end();
        }
    });
    await new Promise<void>((done) => {
        server.listen(0, '127.0.0.1', done);
    });
    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    return { origin: `http://127.0.0.1:${String(port)}`, server };
}

async function statesOf(files: readonly string[]): Promise<State[]> {
    const read = await Promise.all(
        files.map(async (file) => {
            const module = (await import(pathToFileURL(resolve(file)).href)) as States;
            return module.STATES;
        }),
    );
    return read.flat();
}

function target(state: State, engine: Engine, width: Width): string {
    if (values.out === undefined) {
        return filed(state, engine, width).pathname;
    }
    return join(resolve(values.out), state.lot, `${state.id}.${engine}.${String(width)}.json`);
}

const states = await statesOf(values.states ?? []);
if (states.length === 0) {
    throw new Error('--states names no state to record');
}
const demo = values.demo === undefined ? undefined : resolve(values.demo);
if (demo === undefined && states.some((state) => state.source !== 'built')) {
    throw new Error('--demo is the path of the demo index.html the states are recorded from');
}
const built = states.some((state) => state.source === 'built') ? await served() : undefined;
const engines = values.engines.split(',').filter((name): name is Engine => name === 'cr' || name === 'wk');
try {
    for (const engine of engines) {
        const browser = await started(engine);
        try {
            for (const state of states) {
                for (const width of state.widths) {
                    const { errors, page } = await opened(browser, width);
                    if (state.source === 'built') {
                        await builtAt(page, built?.origin ?? '', state);
                    } else {
                        await demoed(page, demo ?? '', state);
                    }
                    const record = await measured(page, state.parts, 'reference');
                    await page.context().close();
                    const file = target(state, engine, width);
                    mkdirSync(join(file, '..'), { recursive: true });
                    writeFileSync(file, `${JSON.stringify(record, null, 4)}\n`);
                    const rows = Object.keys(record.flat).length;
                    process.stdout.write(
                        `${file}: ${String(rows)} rows${errors.length > 0 ? `, errors: ${errors.join(' / ')}` : ''}\n`,
                    );
                }
            }
        } finally {
            await browser.close();
        }
    }
} finally {
    built?.server.close();
}
