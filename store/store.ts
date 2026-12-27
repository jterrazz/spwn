import type { Effect } from '@spwn/core/plugin';

import { effect as authorizedKey } from './machines/plugins/authorized-key/effect.ts';
import { effect as dock } from './machines/plugins/dock/effect.ts';
import { effect as firewall } from './machines/plugins/firewall/effect.ts';
import { effect as gitIdentity } from './machines/plugins/git-identity/effect.ts';
import { effect as gitSigning } from './machines/plugins/git-signing/effect.ts';
import { effect as neverSleeps } from './machines/plugins/never-sleeps/effect.ts';
import { effect as restartAfterPowerCut } from './machines/plugins/restart-after-power-cut/effect.ts';
import named from './titles.yaml' with { type: 'text' };

// value: the human names of what the store carries, as `titles.yaml` writes them, which the Library reads.
export const titles: string = named;

// invariant: this file is the only place that names a plugin of the store in code. A plugin is its manifest; a
// setting of one that needs more than a manifest has an effect in the folder of the plugin, and its line here. The
// effect is gone when its folder and its line are, and nothing else of the repository changes.
export const effects: readonly Effect[] = [
    authorizedKey(),
    dock(),
    firewall(),
    gitIdentity(),
    gitSigning(),
    neverSleeps(),
    restartAfterPowerCut(),
];

// value: the folders of a kind the program carries, as the store writes them: nothing else of its folder is carried,
// neither its zone file, nor its README, nor its specs.
// Each is held in the folder of its domain, which no address says: a file is `<kind>/<name>` wherever it is carried.
export const domains: ReadonlyMap<string, string> = new Map([
    ['agents', 'agents'],
    ['images', 'machines'],
    ['machinefiles', 'machines'],
    ['packs', 'machines'],
    ['plugins', 'machines'],
    ['teams', 'agents'],
    ['templates', 'machines'],
]);

// value: a step hidden as an embedded folder hides it: a name that opens with a dot or an underscore.
function hidden(step: string): boolean {
    return step.startsWith('.') || step.startsWith('_');
}

// invariant: a file the program carries is named by a clean path from the store, `/` between its steps: no empty step,
// no `.`, no `..`, no root, no backslash and no NUL, so no spelling of it leaves the store or reaches a file by two
// names; it is in a folder of a kind, below it, and no step of it is hidden. A sentence refuses any other path and never
// repeats it. The path is the name the door of files reads, which refuses a link on the way and never leaves its root.
export function carried(path: string): string {
    const steps = path.split('/');
    const unclean =
        path.includes('\\') ||
        path.includes('\0') ||
        steps.some((step) => step === '' || step === '.' || step === '..');
    if (unclean) {
        throw new Error('it is no clean path inside the store');
    }
    const [kind = ''] = steps;
    if (!domains.has(kind) || steps.length < 2 || steps.some(hidden)) {
        throw new Error('it is no file the store carries');
    }
    return path;
}
