import { Effect, writes } from '../../../../plugin.ts';
import type { Step } from '../../../../plugin.ts';

// value: the effect of the editor git opens, which takes `vi` alone: the steps its set runs, and the steps that take it
// back.
export function editor(set: readonly Step[], ...undo: readonly Step[]): Effect {
    return new Effect({
        name: 'git-editor',
        set: (value) => {
            if (value !== 'vi') {
                throw new Error('it is `vi`');
            }
            return set;
        },
        summary: 'The editor git opens.',
        undo,
    });
}

// value: a step that changes the global file of git, and says so.
export function global(does: string, ...run: readonly string[]): Step {
    return writes(does, run, '.gitconfig');
}

export const setEditor = global('open vi', 'git', 'config', '--global', 'core.editor', 'vi');
export const unsetEditor = global(
    'open the default',
    'git',
    'config',
    '--global',
    '--unset-all',
    'core.editor',
);
export const unsetPager = global(
    'page with the default',
    'git',
    'config',
    '--global',
    '--unset-all',
    'core.pager',
);

// value: a manifest whose one setting has the effect `git-editor`, taking `vi`.
export const editorManifest =
    "kind: plugin\nsummary: 'The editor git opens.'\nsettings:\n    - name: git-editor\n      summary: 'The editor.'\n      values: [vi]\n      effect: true\n";

// value: the two systems of the proofs and the words that name each ground a case lays, as a finding names them.
export const places = [
    'ubuntu-24.04',
    'ubuntu-24.04, on the ground git/identified',
    'ubuntu-24.04, on the ground git/included',
    'ubuntu-24.04, on the ground git/signed',
    'macos',
    'macos, on the ground git/identified',
    'macos, on the ground git/included',
    'macos, on the ground git/signed',
] as const;
