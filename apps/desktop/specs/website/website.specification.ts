import { specification } from '@jterrazz/test';
import { afterAll } from 'vitest';

/**
 * The desktop as a visitor meets it: the proof build, which draws the window on the fixture with no engine behind it,
 * built once by the script that runs the stories (`test:stories`) and served for a real browser. A story opens
 * `proof.html` on a route, `#/overview`, with the words of its address (`proof.ts`).
 * `?native` opens the development entry on that fleet. A Tauri IPC stand-in records the first frame requested by the app.
 */
export const { cleanup, url } = await specification.website({
    server: {
        // invariant: parallel files serve the same read-only build on separate reserved ports.
        command:
            './node_modules/.bin/vite preview --mode proof --bypass-lock --strictPort --host 127.0.0.1 --port $PORT',
        ready: '/proof.html',
    },
});

// invariant: each file runs its own server. Read the address of that server before opening any browser.
export const website = new URL(url);

afterAll(cleanup);
