import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { endedWithin, homed, unmade } from '../__setup__/homes.ts';
import { digestOf, doesOf, openedOver, outcome, said, started } from './__setup__/fleet.ts';

afterAll(async () => {
    await unmade();
});

describe('refused', () => {
    // invariant: an installer that refuses is read by the person who asked, in text, under `--json` and in the journal,
    // in the words it wrote; once they did what it says, the next plan and its install succeed.
    test('the refusal of an installer reaches the command line, and the next plan and install succeed once its cause is moved', async () => {
        // Given - an Ubuntu whose home holds a folder of its owner where Oh My Zsh goes, and a git that clones
        const { engine, place, state } = await openedOver('linux');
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
        const guest: unknown = JSON.parse(readFileSync(state, 'utf8'));
        writeFileSync(state, JSON.stringify(Object.assign({}, guest, { home })));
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
        await engine.stdin.end();
        const ended = await endedWithin(engine);

        // Then - each form says the path and what to do, and nothing is left to install
        const words = `ohmyzsh: ${home}/.oh-my-zsh is there without oh-my-zsh.sh: move it aside, then plan again`;
        expect([made, text.exit, json.exit, ended]).toStrictEqual([[true, true], 1, 1, 0]);
        expect(text.stderr).toContain(`: exit 1: ${words}`);
        expect(JSON.parse(json.stdout)).toMatchObject({
            error: { cause: `exit 1: ${words}`, code: 'plugins.step-failed' },
        });
        expect(journal.stdout).toContain(words);
        expect([outcome(planned), outcome(installed), outcome(left)]).toStrictEqual([
            [0, ''],
            [0, ''],
            [0, ''],
        ]);
        expect(doesOf(left.stdout)).toStrictEqual([]);
        expect([
            readFileSync(join(home, '.oh-my-zsh/oh-my-zsh.sh'), 'utf8'),
            readFileSync(join(home, 'aside/mine'), 'utf8'),
        ]).toStrictEqual(['cloned\n', 'owner']);
    }, 240_000);
});
