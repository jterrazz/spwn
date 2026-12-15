import { readFileSync } from 'node:fs';
import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { builtAt, opened } from './__setup__/measure.ts';
import { STATES } from './__setup__/states.ts';

type Security = {
    readonly csp: Readonly<Record<string, string | readonly string[]>> | string;
    readonly dangerousDisableAssetCspModification?: boolean | readonly string[];
};

// value: the directives whose sources Tauri rewrites at build time, adding the hashes and nonces of the page it embeds.
const REWRITTEN = ['script-src', 'style-src'] as const;

function declared(csp: Security['csp']): Map<string, string> {
    if (typeof csp !== 'string') {
        return new Map(
            Object.entries(csp).map(([name, value]) => [
                name,
                typeof value === 'string' ? value : value.join(' '),
            ]),
        );
    }
    return new Map(
        csp
            .split(';')
            .map((part) => part.trim())
            .filter((part) => part !== '')
            .map((part) => {
                const [name = '', ...sources] = part.split(/\s+/u);
                return [name, sources.join(' ')];
            }),
    );
}

// invariant: the policy the app's webview applies is the one its Tauri configuration declares, with a nonce added to
// invariant: each directive Tauri rewrites unless the configuration keeps it as written. A nonce voids `'unsafe-inline'`,
// invariant: and none reaches a sheet the window draws at run time, so a rewritten `style-src` refuses every sheet.
function applied(security: Security): string {
    const policy = declared(security.csp);
    const kept = security.dangerousDisableAssetCspModification ?? false;
    for (const name of REWRITTEN) {
        if (kept === true || (kept !== false && kept.includes(name))) {
            continue;
        }
        policy.set(
            name,
            `${policy.get(name) ?? policy.get('default-src') ?? ''} 'nonce-rewritten'`.trim(),
        );
    }
    return [...policy].map(([name, sources]) => `${name} ${sources}`).join('; ');
}

const CONFIGURATION = JSON.parse(
    readFileSync(new URL('../../../native/tauri.conf.json', import.meta.url), 'utf8'),
) as { readonly app: { readonly security: Security } };

const STATE = STATES.find((state) => state.lot === 'shell' && state.id === 'overview');

afterAll(closed);

describe('policy', () => {
    test.each(['cr', 'wk'] as const)(
        'the window draws its sheets under the policy of the app in %s',
        async (engine) => {
            // Given - the Command post served with the content security policy the app's webview applies
            if (STATE === undefined) {
                throw new Error('the shell has no overview state');
            }
            const policy = applied(CONFIGURATION.app.security);
            const { errors, page } = await opened(await browserOf(engine), 1440);
            await page.route('**/*', async (route) => {
                const response = await route.fetch();
                await route.fulfill({
                    headers: { ...response.headers(), 'content-security-policy': policy },
                    response,
                });
            });
            await builtAt(page, await originOf(website), STATE);
            const body = await page.evaluate(() => {
                const style = getComputedStyle(document.body);
                return { font: style.fontFamily, margin: style.margin };
            });
            await page.context().close();

            // Then - the sheets of the window apply, and the policy refuses nothing
            expect(body.margin).toBe('0px');
            expect(body.font).toContain('Geist');
            expect(errors).toStrictEqual([]);
        },
    );
});
