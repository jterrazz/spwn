import { background } from '../../../../../kernel/confirmation/context.ts';
import { overSSH } from '../../../composition.ts';

const run = async (exit: number, output: string) => {
    const connect = overSSH('Spwn', async () => await Promise.resolve({ exit, output }));
    return await connect(background(), 'studio.local');
};
describe('owner', () => {
    test('the remote output must be a single mark and SSH must succeed', async () => {
        // Given - a successful answer, then the same mark with a failed exit and a diagnostic
        const mark = `sha256:${'1'.repeat(64)}`;
        // When - the three answers arrive
        const good = await run(0, `${mark}\n`);
        const failed = await run(1, `${mark}\n`);
        const noise = await run(0, `${mark}\nprivate diagnostic\n`);
        // Then - only the successful, exact answer crosses
        expect([good, failed, noise]).toStrictEqual([mark, '', '']);
    });
});
