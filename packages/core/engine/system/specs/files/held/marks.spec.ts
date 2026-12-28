import { held, homed, trusted } from '../../../__tests__/files/held/held.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { integration, marked } from '../files.specification.ts';

describe('marks', () => {
    test.each(kernels(marked))(
        '%s: a mark written over a longer one left in the lock, a refusal of several hundred bytes, leaves nothing of it behind (PREVIEW-FIX)',
        async (kernelName) => {
            const result = await integration.call(async (machines) => {
                // Given - a lock that holds a refusal of some 360 bytes, as a refused engine leaves it
                const ground = await open(kernelName, machines);
                const { home, state } = await homed(ground);
                await trusted(ground, state, home);
                const left = `{"pid":41,"refused":{"code":"memory.other-shape","when":"${'w'.repeat(300)}"}}\n`;
                await ground.write(`${state}/engine.lock`, left, 0o600);
                const folder = await held(ground, state);
                if (typeof folder === 'string') {
                    throw new TypeError(folder);
                }

                // When - the next engine takes it and marks it with its pid
                const writer = await folder.lock('engine.lock');
                const marking = 'release' in writer ? await writer.mark('4242') : 'not taken';
                if ('release' in writer) {
                    await writer.release();
                }
                await folder.close();
                const read = new TextDecoder().decode(await ground.read(`${state}/engine.lock`));
                return [left.length > 64, marking, read.trim(), read.replaceAll('\n', '').length];
            });

            // Then - the lock reads as the pid alone, every byte of the refusal written over
            expect(result.value).toStrictEqual([true, undefined, '4242', 4]);
        },
    );
});
