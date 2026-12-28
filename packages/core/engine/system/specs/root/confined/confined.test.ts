import { context } from '../../../__tests__/environment/plan.ts';
import { confined, createSystem, escalates, realKernel } from '../../../composition.ts';
import type { Ran } from '../../../contract/local.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/support/ending.ts';
import {
    onGuest,
    settled,
} from '../../../internal/infrastructure/local/__tests__/support/guest.ts';

// value: a proof of macOS's own sandbox, which only a Mac has: run on the marked macOS guest alone.
const onAMac = process.platform === 'darwin' ? onGuest : describe.skip;

afterEach(settled);

describe('confined', () => {
    test('a program reaches root by itself when its last name says so, by whatever path', () => {
        // Given - the programs that reach root by themselves, by name and by path, and programs that do not
        const names = [
            'sudo',
            '/usr/bin/sudo',
            'doas',
            'pkexec',
            '/bin/su',
            '/usr/bin/osascript',
            'sudoedit',
            'apt-get',
            '/usr/bin/sudo/',
        ];

        // When - each is judged
        const judged = names.map((name) => escalates(name));

        // Then - the five reach root by their last name, a path ending in a slash by the name before it, the others not
        expect(judged).toStrictEqual([true, true, true, true, true, true, false, false, true]);
    });

    test('a command confined runs its words under the sandbox of macOS, by its one path, with the profile before them', () => {
        // Given - the words of a script
        // When - they are confined
        const words = confined(['sh', '-c', 'echo confined']);

        // Then - the sandbox runs them with the profile that refuses the ways to root, to a dialog and out of it
        expect(words).toStrictEqual([
            '/usr/bin/sandbox-exec',
            '-p',
            '(version 1)\n(allow default)\n(deny process-exec* (regex #"/(sudo|doas|pkexec|su|osascript|launchctl|open)$"))\n(deny mach-lookup (global-name "com.apple.authd"))\n(deny appleevent-send)\n(deny lsopen)',
            'sh',
            '-c',
            'echo confined',
        ]);
    });
});

onAMac('confined on a Mac', () => {
    test('testAConfinedScriptCannotStartOsascriptNorSudo', async () => {
        // Given - the programs of a real Mac, and scripts that reach root, a dialog, or out of the sandbox
        const { programs } = createSystem(realKernel(ending));
        const run = async (script: string): Promise<Ran> => {
            const [program = '', ...args] = confined(['sh', '-c', script]);
            return await programs.run(context, { args, env: ['PATH=/usr/bin:/bin'], program });
        };
        const scripts = [
            "osascript -e 'return 1'",
            '/usr/bin/sudo -n true',
            'sh -c "osascript -e \'return 1\'"',
            'launchctl list',
            '/usr/bin/open',
        ];

        // When - a plain script and each of the others runs confined
        const plain = await run('echo confined');
        const refused = await Promise.all(scripts.map(async (script) => await run(script)));

        // Then - the plain one ran, and the kernel refused every other before it started
        expect([plain.exit, plain.output]).toStrictEqual([0, 'confined\n']);
        expect(
            refused.map((ran) => ran.exit !== 0 && ran.errors.includes('Operation not permitted')),
        ).toStrictEqual(scripts.map(() => true));
    });
});
