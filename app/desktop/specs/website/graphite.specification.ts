import { specification } from '@jterrazz/test';
import { afterAll } from 'vitest';

/**
 * The new window as a visitor meets it: the graphite build, which draws `graphite.html` on the fixture, built once by
 * the script that runs its stories (`test:graphite`, `test:stories`) into its own folder, and served for a real
 * browser.
 */
export const { cleanup, website } = await specification.website({
    server: {
        command:
            'pnpm exec vite preview --mode graphite --strictPort --host 127.0.0.1 --port $PORT',
        ready: '/graphite.html',
    },
});

afterAll(cleanup);
