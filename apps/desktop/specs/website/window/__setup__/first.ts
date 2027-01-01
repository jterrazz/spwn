import { builtAt, opened, started } from './measure.ts';
import { served } from './served.ts';
import { STATES } from './states/overlays.ts';
import { stepped } from './stepped.ts';

const LIMIT = 60_000;
const state = STATES.find(({ id }) => id === 'rebuild');
if (state === undefined) {
    throw new Error('the overlays list the menu of a machine');
}
const { origin, server } = await served();
const browser = await started('wk');
const step = stepped({ step: LIMIT, story: LIMIT });
try {
    for (const width of state.widths) {
        const { page } = await opened(browser, width);
        page.setDefaultTimeout(LIMIT);
        const from = performance.now();
        await step(`draw the first page in WebKit at ${String(width)}`, async () => {
            await builtAt(page, origin, state);
        });
        process.stdout.write(`first page in WebKit at ${String(width)}: ${(performance.now() - from).toFixed(0)} ms\n`);
    }
} finally {
    await browser.close();
    server.close();
}
