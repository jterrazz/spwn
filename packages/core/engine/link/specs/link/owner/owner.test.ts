import { background } from '../../../../../kernel/confirmation/context.ts';
import { overSSH } from '../../../composition.ts';

const run = async (exit: number, output: string) => {
    const connect = overSSH('Spwn', async () => await Promise.resolve({ exit, output }));
    return await connect(background(), 'mini.local');
};

async function singleMark(): Promise<void> {
    // Given - a known build mark returned over a remote process
    const mark = `sha256:${'1'.repeat(64)}`;

    // When - compare a clean answer with an error and an extra diagnostic
    const good = await run(0, `${mark}\n`);
    const failed = await run(1, `${mark}\n`);
    const noise = await run(0, `${mark}\nprivate diagnostic\n`);

    // Then - only a successful command with a single complete mark identifies the build
    expect([good, failed, noise]).toStrictEqual([mark, '', '']);
}

describe('owner', () => {
    test('the remote output must be a single mark and SSH must succeed', singleMark);
});
