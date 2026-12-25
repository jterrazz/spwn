import type { Page } from 'playwright';

/**
 * The engine of a page that names a kept list does one thing: lists, ends an act, ends, or comes back. It is back once
 * the window, which tries on its own, has asked it again.
 */
export async function engineDoes(page: Page, does: string): Promise<void> {
    await page.evaluate(async (name) => {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        if (name === 'back') {
            globalThis.addEventListener(
                'engine-asked',
                () => {
                    resolve(undefined);
                },
                { once: true },
            );
        } else {
            resolve(undefined);
        }
        globalThis.dispatchEvent(new Event(`engine-${name}`));
        await promise;
    }, does);
}
