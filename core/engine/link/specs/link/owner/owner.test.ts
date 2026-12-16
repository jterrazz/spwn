import { background } from '../../../../../kernel/confirmation/context.ts';
import { overSSH } from '../../../composition.ts';

const run = async (exit: number, output: string) => {
    const connect = overSSH('Spwn', async () => await Promise.resolve({ exit, output }));
    return await connect(background(), 'studio.local');
};

async function singleMark(): Promise<void> {
    const mark = `sha256:${'1'.repeat(64)}`;
    const good = await run(0, `${mark}\n`);
    const failed = await run(1, `${mark}\n`);
    const noise = await run(0, `${mark}\nprivate diagnostic\n`);
    expect([good, failed, noise]).toStrictEqual([mark, '', '']);
}

describe('owner', () => {
    test('the remote output must be a single mark and SSH must succeed', singleMark);
});
