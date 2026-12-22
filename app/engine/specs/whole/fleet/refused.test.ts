import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import { dataOf, digestOf, doesOf, openedOver, outcome, said, started } from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

// value: the line a guest's `sh` opens with, so the installer of Oh My Zsh alone runs for real, in the home given.
function installerIn(home: string): string {
    return `case "$2" in *'/.oh-my-zsh"'*) HOME='${home}' PATH='${home}/bin:/usr/bin:/bin' exec /bin/sh "$@" ;; esac\n`;
}

// value: what each action of the journal keeps of what a manager or a script wrote, in their order.
function outputsOf(stdout: string): readonly unknown[] {
    const lines = dataOf(stdout, 'lines');
    return (Array.isArray(lines) ? lines : []).map((line: unknown): unknown =>
        typeof line === 'object' && line !== null ? Reflect.get(line, 'output') : undefined,
    );
}

describe('refused', () => {
    // invariant: an installer that refuses is read by the person who asked, in text, under `--json` and in the journal,
    // in the words it wrote; once they did what it says, the next plan and its install succeed.
    test('the refusal of an installer reaches the command line, and the next plan and install succeed once its cause is moved', async () => {
        // Given - an Ubuntu whose home holds a folder of its owner where Oh My Zsh goes, and a git that clones
        const { engine, place } = await openedOver('linux');
        const made = await started(place);
        const home = homed();
        mkdirSync(join(home, 'bin'));
        mkdirSync(join(home, '.oh-my-zsh'));
        writeFileSync(join(home, '.oh-my-zsh/mine'), 'owner');
        writeFileSync(
            join(home, 'bin/git'),
            '#!/bin/sh\nmkdir "$HOME/.oh-my-zsh" && echo cloned > "$HOME/.oh-my-zsh/oh-my-zsh.sh"\n',
            { mode: 0o755 },
        );
        const shell = join(place.machines, 'programs/sh');
        writeFileSync(shell, `${installerIn(home)}${readFileSync(shell, 'utf8')}`);
        const name = '@spwn/ohmyzsh';
        const install = ['plugins', 'install', name, '--on', 'dev', '--confirm', name];
        const plan = ['plugins', 'plan', name, '--on', 'dev', '--json'];

        // When - it is installed twice, the folder is moved aside, then it is planned and installed by that plan
        const text = said(place, install);
        const json = said(place, [...install, '--json']);
        const journal = said(place, ['journal', 'show', '--json']);
        renameSync(join(home, '.oh-my-zsh'), join(home, 'aside'));
        const planned = said(place, plan);
        const installed = said(place, [...install, '--seen', digestOf(planned.stdout)]);
        const left = said(place, plan);
        const [does = ''] = doesOf(planned.stdout);
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - the first run began @spwn/zsh and the second left its lines to write; each form says the path and what to do, the journal what apt unpacked first, and nothing is left to install
        const words = `ohmyzsh: ${home}/.oh-my-zsh is there without oh-my-zsh.sh: move it aside, then plan again`;
        const when =
            'a command failed during planning or installation. Check the machine for partial changes';
        const repair =
            'check the failed command and its permissions on the machine, fix the reported problem and review the plan again before retrying';
        const subject = `${name}: ${does.replace(/:\n[^]*$/u, '')}`;
        expect([made, ended, text, json]).toStrictEqual([
            [true, true],
            0,
            {
                exit: 1,
                stderr: `${when}: ${subject}: exit 1: ${words}\n  repair: ${repair}\n`,
                stdout: '',
            },
            {
                exit: 1,
                stderr: '',
                stdout: `${JSON.stringify({ error: { code: 'plugins.step-failed', type: 'failed', subject: `${subject}; not tried: @spwn/zsh`, when, repair, cause: `exit 1: ${words}` } })}\n`,
            },
        ]);
        const unpacked = 'Unpacking git (1.0) ...\n\nUnpacking zsh (1.0) ...';
        expect(outputsOf(journal.stdout)).toStrictEqual([
            undefined,
            `${unpacked}\n\n${words}`,
            words,
        ]);
        expect([planned, installed, left].map((one) => outcome(one))).toStrictEqual([
            [0, ''],
            [0, ''],
            [0, ''],
        ]);
        expect([
            doesOf(left.stdout),
            readFileSync(join(home, '.oh-my-zsh/oh-my-zsh.sh'), 'utf8'),
            readFileSync(join(home, 'aside/mine'), 'utf8'),
        ]).toStrictEqual([[], 'cloned\n', 'owner']);
    }, 240_000);
});
