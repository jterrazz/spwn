import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { program } from '../../../../../kernel/configuration/place.ts';
import { installing } from '../../../__tests__/plugin/asked.ts';
import { inWorld, ubuntu } from '../../../__tests__/plugin/store.ts';
import { changed } from '../../../contract/documents.ts';

const agent = '@spwn/agent-browser';
const none = `${agent}: it drives a browser, and Spwn finds none on dev: `;
const unless = ', unless Playwright or Puppeteer keeps one there';

// value: a machine of the world of the processor given.
function armed(dev: ReturnType<typeof ubuntu>, arch: string) {
    const facts = dev.facts();
    Object.defineProperty(dev, 'facts', { value: () => ({ ...facts, arch }) });
    return dev;
}

function mac() {
    const dev = inWorld('macos');
    dev.held.add('brew').add('node:v22.19.0');
    return dev;
}

// value: what an install says of a browser, on a machine where it goes through.
async function saidBy(dev: ReturnType<typeof ubuntu>, ...named: readonly string[]) {
    const [exit, answer, refusal] = await dev.command(...installing(...named));
    expect([exit, refusal]).toStrictEqual([0, '']);
    return (strict(answer, changed).notices ?? []).filter((one) => one.includes('browser, and'));
}

describe('browsed', () => {
    afterEach(settled);

    test.each([
        [
            'an ARM Linux',
            () => armed(ubuntu(), 'aarch64'),
            `run \`${program} plugins install @spwn/browser-shell --on dev\` to add one`,
        ],
        [
            'an Intel Linux',
            () => armed(ubuntu(), 'x86_64'),
            'install Google Chrome or Chromium there',
        ],
        [
            'a Mac',
            () => armed(mac(), 'arm64'),
            `run \`${program} plugins install @spwn/google-chrome --on dev\` to add one`,
        ],
    ])('on %s with no browser, the install says so and how to add one', async (_on, given, way) => {
        // Given - a machine that holds no browser
        const dev = given();

        // When - agent-browser alone is installed
        const said = await saidBy(dev, agent);

        // Then - its end says there is none, with what adds one
        expect(said).toStrictEqual([none + way + unless]);
    });

    test.each([
        'command:google-chrome',
        'command:chromium',
        'path:~/.local/bin/chromium',
        'path:~/.agent-browser/browsers',
    ])('with %s there, it says nothing', async (held) => {
        // Given - a Linux with a browser agent-browser finds
        const dev = armed(ubuntu(), 'aarch64');
        dev.held.add(held);

        // Then - the install says nothing of one
        const said = await saidBy(dev, agent);
        expect(said).toStrictEqual([]);
    });

    test('a machine that does not answer is not said to have none', async () => {
        // Given - a Linux whose probe for a browser fails
        const dev = armed(ubuntu(), 'aarch64');
        const run = dev.run.bind(dev);
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) =>
                args.includes('google-chrome')
                    ? await Promise.resolve({ exit: 255, output: '' })
                    : await run(...args),
        });

        // Then - the install goes through and claims nothing
        const said = await saidBy(dev, agent);
        expect(said).toStrictEqual([]);
    });
});
