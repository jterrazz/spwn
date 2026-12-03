import { createHash } from 'node:crypto';

import { marshal } from '../../../../kernel/call/json.ts';
import type { App, Method } from '../../../../plugin/manifest.ts';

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

// value: the identity of what an install ran: the digest of the plugin's app as the Library gives it, every method
// and every need, written as the oracle's `json.Marshal` writes its `plugin.App`, so a record keeps the digest the
// oracle would. A record keeps it, and an app whose digest is no longer its record's has changed at its source.
export function source(app: App): string {
    return sha256(
        marshal({
            Bundle: app.bundle ?? '',
            Updates: app.updates ?? '',
            Installs: listed(app.installs),
            Needs: listed(app.needs),
            Methods: app.methods.map(written),
        }),
    );
}

// value: the digest of the body a script fetched, the very text that runs.
export function bodyOf(body: string): string {
    return sha256(body);
}
