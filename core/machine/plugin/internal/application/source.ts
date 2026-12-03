import { createHash } from 'node:crypto';

import { marshal } from '../../../../kernel/call/json.ts';
import type { App, Manifest, Method, Setting, Skill } from '../../../../plugin/manifest.ts';

function listed(words: readonly string[] | undefined): null | readonly string[] {
    return words ?? null;
}

function written(method: Method): object {
    return {
        OS: method.os ?? '',
        Family: method.family ?? '',
        Needs: listed(method.needs),
        Apt: listed(method.apt),
        Cask: method.cask ?? '',
        Bun: method.bun ?? '',
        Script:
            method.script === undefined
                ? null
                : { URL: method.script.url ?? '', Run: method.script.run ?? '' },
        Path: listed(method.path),
    };
}

function sha256(bytes: string): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

function appOf(app: App | undefined): null | object {
    return app === undefined
        ? null
        : {
              Bundle: app.bundle ?? '',
              Updates: app.updates ?? '',
              Installs: listed(app.installs),
              Needs: listed(app.needs),
              Methods: app.methods.map(written),
          };
}

function settingOf(setting: Setting): object {
    return {
        Name: setting.name,
        Summary: setting.summary,
        Values: listed(setting.values),
        Files: (setting.files ?? []).map((file) => ({ From: file.from, To: file.to })),
        Effect: setting.effect,
    };
}

function skillOf(skill: Skill): object {
    return {
        Name: skill.name,
        Summary: skill.summary,
        From: skill.from === undefined ? null : { Repo: skill.from.repo },
    };
}

// invariant: the identity of what the owner consented to: the digest of the plugin as the Library gives it, its app
// with every method and need, its settings with every file each puts on a machine, and its skills. A record keeps it,
// and a plugin whose digest is no longer its record's has changed at its source, whichever of them changed.
export function source(manifest: Manifest): string {
    return sha256(
        marshal({
            App: appOf(manifest.app),
            Settings: (manifest.settings ?? []).map(settingOf),
            Skills: (manifest.skills ?? []).map(skillOf),
        }),
    );
}

// value: the digest of the body a script fetched, the very text that runs.
export function bodyOf(body: string): string {
    return sha256(body);
}
