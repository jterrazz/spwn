import { ok } from 'node:assert/strict';

import { document } from '../../../../manifest.ts';
import type { Case } from './cases.ts';

export function alternatives(examples: readonly Case[]) {
    const replacements = [
        ['app.installed-if.command', 'command: clock', 'command: other'],
        ['app.installed-if.path', '~/.clock', '~/.other'],
        ['app.install.script.installed-if.command', 'command: clock', 'command: other'],
        ['app.install.script.installed-if.path', '~/.clock', '~/.other'],
        ['app.install.script.run', 'install-clock', 'install-other'],
        ['app.install.script.url', 'clock.sh', 'other.sh'],
        ['app.install.script.from', 'install-linux.sh', 'install.sh'],
        ['app.install.pkg.url', 'Homebrew.pkg', 'other.pkg'],
        ['manager.keys', 'keys: [brew]', 'keys: [mas]'],
        ['mcp.from', 'servers.json', 'settings.json'],
        ['files.from', 'clock.txt', 'clock.ini'],
        ['files.mode', '0700', '0600'],
        ['provides', '[claude]', '[other]'],
    ] as const;
    const changedCases: { does: string; text: string }[] = [];
    for (const [field, from, to] of replacements) {
        const example = examples.find((item) => item.proves.includes(`${field} effect`));
        ok(example, `missing provisioning example for ${field}`);
        const changed = example.given.replace(from, to);
        const [valid] = document.parse('clock', changed);
        ok(valid, field);

        changedCases.push({ does: example.does, text: changed });
    }
    return changedCases;
}
