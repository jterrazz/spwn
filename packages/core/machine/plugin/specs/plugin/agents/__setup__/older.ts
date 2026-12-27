import {
    existsSync,
    lstatSync,
    mkdirSync,
    readFileSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import type { Manifest } from '../../../../../../plugin/manifest.ts';
import {
    agentRemovals,
    agentSteps,
    homeOf,
    pathsOf,
} from '../../../../internal/application/agentry.ts';
import { isSaid, markLine } from '../../../../internal/domain/agented.ts';
import type { Given } from '../../../../internal/domain/agented.ts';
import { agents } from '../../../../internal/domain/agents.ts';
import { keeping } from '../../../../internal/domain/kept.ts';
import { owner, ran, shell, world } from '../../__setup__/shell.ts';

export const commit = '0123456789abcdef0123456789abcdef01234567';
export const shared = '.agents/skills/lore';
export const codexs = '.codex/skills/lore';
export const geminis = '.gemini/skills/lore';
export const claudes = '.claude/skills/lore';

const from = { path: 'skills/lore', ref: commit, repo: 'someone/lore' };
// value: the file of the plugin once it gives no skill.
export const bare: Manifest = { internal: false, summary: 'Lore.' };

const manifest: Manifest = {
    internal: false,
    skills: [{ ...from, name: 'lore', summary: 'Lore.' }],
    summary: 'Lore.',
};

// value: the sentences of a plan about an older copy, taken back or kept.
export const back = (command: string): string =>
    `@fleet/lore: take back the skill lore of ${command} from ~/.${command}/skills/lore, where Spwn placed it, unless a file there changed; a link of yours to it from elsewhere will lead nowhere`;
export const linked = (command: string, by: string): string =>
    `@fleet/lore: ~/.${command}/skills/lore stays, since ~/${by} leads to it: ${command} may list the skill lore twice; remove that folder yourself if you no longer want it`;
export const doubted = (by: string): string =>
    `@fleet/lore: ~/${codexs} stays, since Spwn cannot read ~/${by}, which may lead to it: codex may list the skill lore twice; remove that folder yourself if you no longer want it`;
export const unsure = (command: string): string =>
    `@fleet/lore: ~/.${command}/skills/lore stays, since it changed or Spwn cannot tell that it did not: ${command} may list the skill lore twice; remove that folder yourself if you no longer want it`;

// value: the mark of the skill `lore` as the plugin given placed it, at the commit given.
export function mark(plugin = owner.plugin, at = commit): string {
    return `${markLine({ ...from, ref: at }, { ...owner, plugin })}\n`;
}

// value: the sum of all a folder holds, as Spwn takes it.
function digestOf(folder: string): string {
    const taking = [...keeping, 'digest "$1"'].join('\n');
    return Bun.spawnSync(['/bin/sh', '-c', taking, 'sh', folder]).stdout.toString();
}

// value: the steps that take the plugin back from a home as it was read.
function removed(home: Parameters<typeof agentRemovals>[1]['home']): readonly Given[] {
    const { skills } = manifest;
    return agentRemovals(owner.plugin, { agents, home, skills }).map((step) => ({ step }));
}

// value: a home of this computer's own whose folders of the skill `lore` are written, linked and read by the real shell.
export function lair() {
    const { home } = world();
    const at = (path: string): string => join(home, path);
    const machine = shell(home, '/usr/bin:/bin');
    const planned = (given: readonly Given[]) => {
        const acts = given.filter((one) => !isSaid(one.step));
        return {
            acts,
            does: acts.map((one) => one.step.does()),
            run: (told: (word: string) => string = (word) => word): readonly number[] =>
                acts.map((one) => ran(home, one.step.run().map(told))),
            says: given.filter((one) => isSaid(one.step)).map((one) => one.step.does()),
        };
    };
    return {
        at,
        // value: the skill as Spwn places it: two files, one that runs, a link between them, and the mark, which says the sum
        // of them unless an older Spwn wrote it.
        copy: (place: string, marked = mark(), recorded = true): void => {
            mkdirSync(at(`${place}/scripts`), { recursive: true });
            writeFileSync(at(`${place}/SKILL.md`), '---\nname: lore\n---\nLore.\n');
            writeFileSync(at(`${place}/scripts/run.sh`), 'echo lore\n', { mode: 0o755 });
            symlinkSync('scripts/run.sh', at(`${place}/run`));
            const line = recorded ? `${marked.trimEnd()} ${digestOf(at(place))}` : marked;
            writeFileSync(at(`${place}/.spwn-skill`), line);
        },
        holds: (place: string): boolean => existsSync(at(`${place}/SKILL.md`)),
        link: (target: string, path: string): void => {
            mkdirSync(dirname(at(path)), { recursive: true });
            symlinkSync(target, at(path));
        },
        // value: what a plan of the agents given holds for the plugin: its steps, and the lines it only says.
        plan: async (
            commands: readonly string[] = ['codex', 'gemini', 'claude'],
            held?: Parameters<typeof agentSteps>[2]['held'],
            file: Manifest = manifest,
        ) => {
            const found = agents.filter((one) => commands.includes(one.command));
            const seen = await homeOf(background(), machine, pathsOf([file], found));
            return planned(
                agentSteps(owner, file, {
                    accounts: new Set(),
                    agents: found,
                    home: seen,
                    unserved: [],
                    ...(held === undefined ? {} : { held }),
                }),
            );
        },
        // value: what the plugin taken back holds, by what the home says alone.
        removal: async () => {
            const seen = await homeOf(background(), machine, pathsOf([{}], agents));
            return planned(removed(seen));
        },
        stands: (path: string): boolean =>
            lstatSync(at(path), { throwIfNoEntry: false }) !== undefined,
        text: (path: string): string => readFileSync(at(path), 'utf8'),
    };
}

export type Lair = ReturnType<typeof lair>;
