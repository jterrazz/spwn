import { specification } from '@jterrazz/test';
import { afterAll } from 'vitest';

/**
 * The desktop as a visitor meets it: the proof build, which draws the demo with no engine behind it, built
 * once by the script that runs the stories (`test:stories`, `measure`) and served for a real browser. A story
 * opens it on a page and in a variant by the words of a launch, `?page=` and `?variant=`.
 */
export const { cleanup, website } = await specification.website({
    server: {
        command: 'pnpm exec vite preview --mode proof --strictPort --host 127.0.0.1 --port $PORT',
        ready: '/graphite.html',
    },
});

afterAll(cleanup);
