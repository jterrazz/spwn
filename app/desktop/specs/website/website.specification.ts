import { specification } from '@jterrazz/test';
import { afterAll } from 'vitest';

/**
 * The desktop as a visitor meets it: the proof build, which draws the window on the fixture with no engine behind it,
 * built once by the script that runs the stories (`test:stories`) and served for a real browser. A story opens
 * `proof.html` on a route, `#/overview`, with the words of its address (`proof.ts`).
 */
export const { cleanup, website } = await specification.website({
    server: {
        command: 'pnpm exec vite preview --mode proof --strictPort --host 127.0.0.1 --port $PORT',
        ready: '/proof.html',
    },
});

afterAll(cleanup);
