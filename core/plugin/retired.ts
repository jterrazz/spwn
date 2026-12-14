import { retired as said } from '../kernel/schema/schema.ts';
import type { Hint } from '../kernel/schema/schema.ts';

// value: the keys a manifest no longer has, said out of kindness to whoever still writes one: each is the words of
// a refusal that names the key to write instead, and nothing here is read, converted or kept alive.
// invariant: this file is the only place of the folder that names an old shape, and it holds this list alone.

// value: the key an app or a script run as an administrator says now, written here as the list imports the schema
// alone.
const sudo = { says: 'the rights of an administrator', value: 'sudo' } as const;

export const retired: readonly Hint[] = [
    said('manifest', 'a plugin says its kind and no number, so remove the line'),
    said('name', 'a plugin is named by its file, `<name>.yaml`, so remove the line'),
    said(
        'app.methods',
        'an app names itself once per manager under `install:`, `install: { brew: ripgrep, apt: [ripgrep] }`, and how it is seen under `installed-if: { path: ... }`',
    ),
    said('app.installs', 'a plugin that brings a manager says so as `manager: { keys: [...] }`'),
    said(
        'app.from',
        'the managers that install an app are named under `install:`, `install: { brew: ripgrep, apt: [ripgrep] }` (ADR-030)',
    ),
    said(
        'app.present',
        'how an app is seen is said once, under `installed-if:`: `{ command: brew }` or `{ path: /opt/homebrew/bin/brew }` (ADR-030)',
    ),
    said(
        'app.needs',
        `an app installed as an administrator says \`${sudo.value}: true\` (ADR-030)`,
    ),
    said(
        'app.install.script.creates',
        'the path a script leaves is said as `installed-if: { path: ... }` (ADR-030)',
    ),
    said(
        'app.install.script.check',
        'what tells a script ran is said as `installed-if: { script: ... }` (ADR-030)',
    ),
    said(
        'app.install.script.needs',
        `a script run as an administrator says \`${sudo.value}: true\` (ADR-030)`,
    ),
    said(
        'app.install.pkg.user',
        "Homebrew's own package says `homebrew: true`: the account it installs for is the plan's (ADR-030)",
    ),
];
