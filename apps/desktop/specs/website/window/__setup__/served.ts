import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { extname, join } from 'node:path';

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

/** The proof build on a port of its own, for a script that runs outside the stories. */
export async function served(): Promise<{ readonly origin: string; readonly server: Server }> {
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
