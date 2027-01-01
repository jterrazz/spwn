import { builtAt, opened, started } from './measure.ts';
import { served } from './served.ts';
import { STATES } from './states/overlays.ts';
import { stepped } from './stepped.ts';

// invariant: run once, before the stories. Where no graphics card draws, WebKit has Mesa compile its shaders for the
// invariant: processor the first time a machine draws the window, and Mesa keeps them on the disk for every browser
// invariant: after that one. The stories then start with them compiled, and none pays for it inside its own limit.
// value: the most these first pages take, in milliseconds. On a hosted machine the first was measured from 11 to 17 s
// value: alone and 21 s beside other stories, then 1 to 3 s once the shaders were kept.
const LIMIT = 60_000;

const menu = STATES.find(({ id }) => id === 'rebuild');
if (menu === undefined) {
    throw new Error('the overlays list the menu of a machine');
}

const { origin, server } = await served();
const browser = await started('wk');
const step = stepped({ step: LIMIT, story: LIMIT });
try {
    for (const width of menu.widths) {
        const { page } = await opened(browser, width);
        page.setDefaultTimeout(LIMIT);
        const from = performance.now();
        await step(`draw the first page of WebKit at ${String(width)}`, async () => {
            await builtAt(page, origin, menu);
        });
        const took = (performance.now() - from).toFixed(0);
        process.stdout.write(`first page of WebKit at ${String(width)}: ${took} ms\n`);
    }
} finally {
    await browser.close();
    server.close();
}
