import { from } from '../../../../../kernel/failure/mode.ts';
import { context, fresh } from '../../../__tests__/files/disk.ts';
import { kernels, open } from '../../../__tests__/files/kernels.ts';
import { integration, marked } from '../files.specification.ts';

describe('tighten', () => {
    test.each(kernels(marked))(
        'a file there is closed to everyone but the owner at 0600, a folder at 0700, and a link, a name not there and the way through a link are refused and change nothing (%s)',
        async (kernelName) => {
            // Given - a folder at 0777 with files at 0666 and 0644, a link to a loose file, and a link to the folder
            const result = await integration.call(async (machines) => {
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.folder('ssh');
                await disk.ground.chmod(disk.at('ssh'), 0o777);
                await disk.lay('ssh/known_hosts', 'hosts\n', 0o666);
                await disk.lay('ssh/config', 'Host *\n', 0o644);
                await disk.lay('loose', 'loose\n', 0o666);
                await disk.ground.symlink(disk.at('loose'), disk.at('ssh/included'));
                await disk.ground.symlink(disk.at('ssh'), disk.at('through'));
                await disk.lay('pair', 'pair\n', 0o644);
                await disk.ground.link(disk.at('pair'), disk.at('twice'));

                // When - each is tightened, then a file of two names and the loose file by a name of another case
                const said = [];
                for (const name of [
                    'ssh',
                    'ssh/known_hosts',
                    'ssh/config',
                    'ssh/included',
                    'gone',
                    'through/config',
                    'twice',
                    'Loose',
                ]) {
                    try {
                        await files.tighten(context, name);
                        said.push('');
                    } catch (error) {
                        said.push(from(error).mode.code);
                    }
                }
                const modes = [];
                for (const name of ['ssh', 'ssh/known_hosts', 'ssh/config', 'loose', 'pair']) {
                    modes.push(await disk.modeOf(name));
                }
                return [said, modes];
            });

            // Then - 0700 and 0600; the link, the name not there, the way through, two names and another case refused
            expect(result.value).toStrictEqual([
                [
                    '',
                    '',
                    '',
                    'system.link',
                    'system.no-file',
                    'system.link',
                    'system.two-names',
                    'system.no-file',
                ],
                [0o700, 0o600, 0o600, 0o666, 0o644],
            ]);
        },
    );

    test.each(kernels(marked))(
        'a mode is only lowered: a bit the owner lacks is never given, and the right to run a file is taken (%s)',
        async (kernelName) => {
            // Given - a file at 0400, a file at 0750, a folder at 0500 and a folder at 0751
            const result = await integration.call(async (machines) => {
                const [files, disk] = await fresh(await open(kernelName, machines));
                await disk.lay('read-only', 'kept\n', 0o400);
                await disk.lay('runs', 'ran\n', 0o750);
                await disk.folder('shut');
                await disk.ground.chmod(disk.at('shut'), 0o500);
                await disk.folder('open');
                await disk.ground.chmod(disk.at('open'), 0o751);

                // When - each is tightened
                const modes = [];
                for (const name of ['read-only', 'runs', 'shut', 'open']) {
                    await files.tighten(context, name);
                    modes.push(await disk.modeOf(name));
                }
                return modes;
            });

            // Then - 0400 kept, 0750 lowered to 0600, 0500 kept, 0751 lowered to 0700
            expect(result.value).toStrictEqual([0o400, 0o600, 0o500, 0o700]);
        },
    );
});
