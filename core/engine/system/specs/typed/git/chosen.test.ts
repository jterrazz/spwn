import { chosen, errNoGit } from '../../../composition.ts';
import { ownGit } from '../../../contract/chosen.ts';
import { context } from '../../__setup__/plan.ts';
import { lines, Recorded, thrown } from '../../__setup__/runner.adapter.ts';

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
