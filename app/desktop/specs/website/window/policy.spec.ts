import { readFileSync } from 'node:fs';
import { afterAll, describe, expect, test } from 'vitest';

import { website } from '../website.specification.ts';
import { browserOf, closed, originOf } from './__setup__/drawn.ts';
import { builtAt, opened } from './__setup__/measure.ts';
import { STATES } from './__setup__/states.ts';

type Security = {
    readonly csp: Readonly<Record<string, readonly string[] | string>> | string;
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

function isSecurity(value: unknown): value is Security {
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    const csp: unknown = Reflect.get(value, 'csp');
    const kept: unknown = Reflect.get(value, 'dangerousDisableAssetCspModification');
    return (
        (typeof csp === 'string' || (typeof csp === 'object' && csp !== null)) &&
        (kept === undefined || typeof kept === 'boolean' || Array.isArray(kept))
    );
}

function securityOf(configuration: unknown): Security {
    const app: unknown =
        typeof configuration === 'object' && configuration !== null
            ? Reflect.get(configuration, 'app')
            : undefined;
    const security: unknown =
        typeof app === 'object' && app !== null ? Reflect.get(app, 'security') : undefined;
    if (!isSecurity(security)) {
        throw new Error('tauri.conf.json holds no app.security with a csp');
    }
    return security;
}

const CONFIGURED = readFileSync(
    new URL('../../../native/tauri.conf.json', import.meta.url),
    'utf8',
);
const SECURITY = securityOf(JSON.parse(CONFIGURED));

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
            const policy = applied(SECURITY);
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

    test('the main window allows dragging and double-click zoom', () => {
        // Given - the main capability
        const capability: unknown = JSON.parse(
            readFileSync(
                new URL('../../../native/capabilities/default.json', import.meta.url),
                'utf8',
            ),
        );
        // Then - both gestures are allowed
        expect(capability).toMatchObject({
            permissions: expect.arrayContaining([
                'core:window:allow-start-dragging',
                'core:window:allow-internal-toggle-maximize',
            ]) as unknown,
            windows: ['main'],
        });
    });

    test.each(['cr', 'wk'] as const)(
        'the toolbar and sidebar strip offer native drag targets around the controls in %s',
        async (engine) => {
            if (STATE === undefined) {
                throw new Error('the shell has no overview state');
            }
            const { page } = await opened(await browserOf(engine), 1440);
            await builtAt(page, await originOf(website), STATE);
            // Given - the rendered title strips and controls
            const strips = page.locator('.top, .nav .lights');
            const controls = page.locator('.top button, .nav button');
            const regions = await strips.evaluateAll((elements) =>
                elements.map(
                    (element) => element instanceof HTMLElement && element.dataset.tauriDragRegion,
                ),
            );
            const draggable = await controls.evaluateAll(
                (buttons) =>
                    buttons.filter(
                        (button) =>
                            (button instanceof HTMLElement &&
                                button.dataset.tauriDragRegion !== undefined) ||
                            button.querySelector('[data-tauri-drag-region]') !== null,
                    ).length,
            );
            await page.context().close();
            // Then - only the strips request dragging
            expect(regions).toStrictEqual(['deep', 'deep']);
            expect(draggable).toBe(0);
        },
    );
});
