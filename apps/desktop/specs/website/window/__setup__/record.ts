import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { basename, extname, join, resolve as resolved } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { Browser } from 'playwright';
import { createViteServer } from 'vitest/node';

import { builtAt, demoed, filed, measured, opened, readReference, started } from './measure.ts';
import type { Engine } from './measure.ts';
import { withLayout } from './reference.ts';
import type { State, States, Width } from './state.ts';

// invariant: the recorder of the references: `--states <file>` (once or more) names the states of a lot by its file,
// invariant: `__setup__/states/<lot>.ts`, `--demo <path>` the demo's `index.html` they are recorded from, a state of
// invariant: `source: 'built'` is recorded from the new window itself (the proof build, made first), and `--out
// invariant: <folder>` writes the records there instead of `reference/<lot>/`, for a dry run. The states are read
// invariant: through vite, as the measure reads them, so that every lot's file is read by the one glob. Each record is the place and the size of every part
// invariant: the state lists, read by its reference selector, with what the frame says.
// value: pnpm hands the words after its own `--` on with that `--`, which would end the options here.
const { values } = parseArgs({
    args: process.argv.slice(2).filter((word) => word !== '--'),
    options: {
        demo: { type: 'string' },
        engines: { default: 'cr,wk', type: 'string' },
        out: { type: 'string' },
        states: { multiple: true, type: 'string' },
    },
});

const BUILT = new URL('../../../../../../.artifacts/desktop/proof/', import.meta.url);

// value: the types the proof build serves.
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
        const file = join(root, path === '/' ? 'proof.html' : path);
        if (!file.startsWith(root)) {
            response.writeHead(403).end();
            return;
        }
        try {
            const body = readFileSync(file);
            response.writeHead(200, {
                'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
            });
            response.end(body);
        } catch {
            response.writeHead(404).end();
        }
    });
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    return { origin: `http://127.0.0.1:${String(port)}`, server };
}

function listing(module: unknown): module is States {
    return (
        typeof module === 'object' &&
        module !== null &&
        Array.isArray(Reflect.get(module, 'STATES'))
    );
}

async function statesOf(files: readonly string[]): Promise<State[]> {
    const lots = new Set(files.map((file) => basename(file, '.ts')));
    const server = await createViteServer({
        appType: 'custom',
        configFile: false,
        logLevel: 'silent',
        server: { middlewareMode: true },
    });
    try {
        const module: unknown = await server.ssrLoadModule(
            fileURLToPath(new URL('states.ts', import.meta.url)),
        );
        return listing(module) ? module.STATES.filter((state) => lots.has(state.lot)) : [];
    } finally {
        await server.close();
    }
}

function target(state: State, engine: Engine, width: Width): string {
    return values.out === undefined
        ? filed(state, engine, width).pathname
        : join(resolved(values.out), state.lot, `${state.id}.${engine}.${String(width)}.json`);
}

const states = await statesOf(values.states ?? []);
if (states.length === 0) {
    throw new Error('--states names no state to record');
}
const demo = values.demo === undefined ? undefined : resolved(values.demo);
if (demo === undefined && states.some((state) => state.source !== 'built')) {
    throw new Error('--demo is the path of the demo index.html the states are recorded from');
}
const built = states.some((state) => state.source === 'built') ? await served() : undefined;
const engines = values.engines
    .split(',')
    .filter((name): name is Engine => name === 'cr' || name === 'wk');

async function recordedIn(
    browser: Browser,
    asked: { readonly engine: Engine; readonly state: State; readonly width: Width },
): Promise<void> {
    const { engine, state, width } = asked;
    const { errors, page } = await opened(browser, width);
    await (state.source === 'built'
        ? builtAt(page, built?.origin ?? '', state)
        : demoed(page, demo ?? '', state));
    const record = await measured(page, state.parts, 'reference', state.over);
    await page.context().close();
    const file = target(state, engine, width);
    mkdirSync(join(file, '..'), { recursive: true });
    const next =
        values.out === undefined && existsSync(file)
            ? withLayout(readReference(file), record, process.platform)
            : record;
    writeFileSync(file, `${JSON.stringify(next, null, 4)}\n`);
    const said = errors.length > 0 ? `, errors: ${errors.join(' / ')}` : '';
    process.stdout.write(`${file}: ${String(Object.keys(record.flat).length)} rows${said}\n`);
}

async function recordedBy(engine: Engine): Promise<void> {
    const browser = await started(engine);
    try {
        for (const state of states) {
            for (const width of state.widths) {
                await recordedIn(browser, { engine, state, width });
            }
        }
    } finally {
        await browser.close();
    }
}

try {
    for (const engine of engines) {
        await recordedBy(engine);
    }
} finally {
    built?.server.close();
}
