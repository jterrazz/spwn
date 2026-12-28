import { context } from '../../../__tests__/environment/plan.ts';
import { lines, Recorded, thrown } from '../../../__tests__/environment/runner.adapter.ts';
import { chosen, errNoGit } from '../../../composition.ts';
import { ownGit } from '../../../contract/chosen.ts';

const brewed = '/opt/homebrew/bin/git';
const said = (output: string) => () => ({ errors: '', exit: 0, output });

// value: a computer whose shell answers which git it takes, and which holds the three gits.
function computer(answer: string): Recorded {
    return new Recorded({
        '/bin/sh': said(answer),
        '/usr/bin/git': said('system'),
        [brewed]: said('homebrew'),
        git: said('path'),
        ls: said('listed'),
    });
}

const asked = { args: ['--version'], env: ['HOME=/home', 'PATH=/usr/bin'], program: 'git' };

describe('chosen', () => {
    test.each([
        ['the system’s with the developer tools', '/usr/bin/git\n\n', 'system', '/usr/bin/git'],
        ['Homebrew’s without them', `${brewed}\n\n`, 'homebrew', brewed],
    ])('testAMacRuns %s', async (_name, answer, output, program) => {
        // Given - a Mac whose shell says which git it takes
        const runner = computer(answer);

        // When - git is run
        const ran = await chosen(runner, 'darwin').run(context, asked);

        // Then - that one ran by its path, once the words every script of Spwn chooses by were asked on its path alone
        expect(ran.output).toBe(output);
        const [first, second, ...more] = runner.asked();
        expect(first?.args?.[1]?.startsWith(ownGit.join('\n'))).toBe(true);
        expect(first?.env).toStrictEqual(['PATH=/usr/bin']);
        expect(second).toStrictEqual({ ...asked, program });
        expect(more).toStrictEqual([]);
    });

    test('testAMacWithTheStandInAloneRunsNoGit', async () => {
        // Given - a Mac without the developer tools nor Homebrew's Git
        const runner = computer('\n1\n');

        // When - git is run
        const error = await thrown(async () => await chosen(runner, 'darwin').run(context, asked));

        // Then - it is said, and no git ran
        expect(error).toBe(errNoGit);
        expect(runner.asked().map((one) => one.program)).toStrictEqual(['/bin/sh']);
    });

    // invariant: a page in sight reads git each half minute, and the choice alone was six programs each time.
    test('the choice of git is asked once while its git and the developer tools stand, and again once they are gone', async () => {
        // Given - a Mac with the developer tools, and the marks of what stands on it
        const tools = '/Library/Developer/CommandLineTools';
        const stands: Record<string, string | undefined> = {
            '/usr/bin/git': 'one',
            [tools]: 'one',
        };
        const runner = computer(`/usr/bin/git\n\n${tools}\n`);
        const runs = chosen(runner, 'darwin', async (path) => await Promise.resolve(stands[path]));
        const programs = () => runner.asked().map((one) => one.program);

        // When - git is run twice, the tools are taken away, and it is run again
        await runs.run(context, asked);
        await runs.run(context, asked);
        const before = programs();
        stands[tools] = undefined;
        await runs.run(context, asked);

        // Then - it was chosen once for the first two, and once more after
        expect(before).toStrictEqual(['/bin/sh', '/usr/bin/git', '/usr/bin/git']);
        expect(programs().slice(3)).toStrictEqual(['/bin/sh', '/usr/bin/git']);
    });

    test('testAnotherProgramAndAnotherSystemRunAsAsked', async () => {
        // Given - a Mac and a Linux
        const [mac, linux] = [computer('\n1\n'), computer('\n1\n')];

        // When - the Mac runs another program, and the Linux runs git
        await chosen(mac, 'darwin').run(context, { program: 'ls' });
        await chosen(linux, 'linux').run(context, asked);

        // Then - each ran alone
        expect(lines(mac.asked())).toStrictEqual(['ls']);
        expect(lines(linux.asked())).toStrictEqual(['git --version']);
    });
});
