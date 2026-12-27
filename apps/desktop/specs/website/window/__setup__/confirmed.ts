import type { Locator, Page } from 'playwright';

import { painted } from './measure.ts';
import { stood } from './raised.ts';

/**
 * A confirmation asked of the keyboard: the button that opens it, how it is opened when that takes more than the
 * opener's press (the palette, then its row), the selector of its sheet, the name of the sheet's verb, the name to
 * type when its act is dangerous (Delete, Rebuild, Unlink), and whether the act was carried out.
 */
export type Confirmation = {
    readonly done: () => Promise<boolean>;
    readonly open?: () => Promise<void>;
    readonly opener: Locator;
    readonly sheet: string;
    readonly typed?: string | undefined;
    readonly verb: string;
};

async function focused(locator: Locator): Promise<boolean> {
    return await locator.evaluate((element) => element === document.activeElement);
}

function openingOf(asked: Confirmation): () => Promise<void> {
    return (
        asked.open ??
        (async (): Promise<void> => {
            await asked.opener.click();
        })
    );
}

// invariant: the keys of a confirmation: Escape cancels and gives the focus back to the opener; Enter confirms what is not
// invariant: dangerous; a dangerous act focuses its name field, keeps its verb disabled and ignores Enter until the
// invariant: name is typed, then Enter carries it out, once the sheet was shown for a moment.
/** What breaks these keyboard rules on a confirmation, each as one line; none when it keeps them all. */
export async function confirmKeys(page: Page, asked: Confirmation): Promise<string[]> {
    const failures: string[] = [];
    const sheet = page.locator(asked.sheet);
    const open = openingOf(asked);
    await open();
    await page.locator(asked.sheet).waitFor();
    if (asked.typed !== undefined) {
        const field = sheet.locator('input').first();
        if (!(await focused(field))) {
            failures.push('typed: the name field is not focused');
        }
        const verb = sheet.getByRole('button', { exact: true, name: asked.verb });
        if (!(await verb.isDisabled())) {
            failures.push('typed: the verb can be pressed before the name is typed');
        }
    }
    await page.keyboard.press('Escape');
    if (await sheet.isVisible()) {
        failures.push('escape: the sheet stays open');
    }
    if (await asked.done()) {
        failures.push('escape: the act was carried out');
    }
    // value: the sheet hands focus back after the page behind it is redrawn.
    await painted(page);
    if (!(await focused(asked.opener))) {
        failures.push('escape: the focus did not return to the opener');
    }
    await open();
    await page.locator(asked.sheet).waitFor();
    if (asked.typed !== undefined) {
        await page.keyboard.press('Enter');
        if (!(await sheet.isVisible()) || (await asked.done())) {
            failures.push('typed: Enter carried out the act before the name was typed');
        }
        await page.keyboard.type(asked.typed);
    }
    await stood(page);
    await page.keyboard.press('Enter');
    if (await sheet.isVisible()) {
        failures.push('enter: the sheet stays open');
    }
    if (!(await asked.done())) {
        failures.push('enter: the act was not carried out');
    }
    return failures;
}
