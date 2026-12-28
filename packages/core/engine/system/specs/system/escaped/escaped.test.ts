import { join } from 'node:path';

const measure = join(import.meta.dir, '..', '..', '..', '__tests__', 'environment', 'escaping.ts');

describe('escaped', () => {
    test('a child that leaves the group and holds the streams costs the engine no descriptor once the run answered', async () => {
        // Given - a process of its own, where only the engine runs, so no other test opens or closes a descriptor in it
        const counting = Bun.spawn([process.execPath, measure], { stderr: 'pipe', stdout: 'pipe' });

        // When - it makes one run, then twenty more such runs answer, and it counts its descriptors around them
        const [out, error, exit] = await Promise.all([
            new Response(counting.stdout).text(),
            new Response(counting.stderr).text(),
            counting.exited,
        ]);
        const [answered, before, after] = out.split(' ');

        // Then - each answered what was said, and the engine holds as many descriptors as before
        expect([exit, error, answered, after]).toStrictEqual([0, '', 'answered', before]);
    }, 60_000);
});
