import { settled } from '@spwn/test/double';

import { following, inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import { lookingFor } from '../../../internal/application/finding.ts';

const plugin = '@fleet/tool';
const tool =
    "kind: plugin\nsummary: 'A tool.'\nprovides: [tool]\nneeds: { node: '22.19.0' }\napp:\n    install:\n        brew: tool\n";

type Copy = { readonly at: string; readonly version: string };

const block = (copy?: Copy) =>
    `%% found\n${copy === undefined ? '' : `${copy.at}\n${copy.version}\n`}%% end\n`;

// value: what the plan of the tool says on a Mac with Homebrew whose shells answer what is given.
async function told(output: string, target?: string) {
    const beside = new Map([[plugin, tool]]);
    const mac = inWorld(
        'bare macos',
        { beside, store: true },
        undefined,
        following({ plugins: '[]' }),
    );
    mac.held.add('brew');
    const { run } = mac;
    Object.defineProperty(mac, 'run', {
        value: async (...args: Parameters<typeof run>) => {
            if (args.includes(lookingFor('node'))) {
                return { exit: 0, output };
            }
            const follows = args.includes('/usr/bin/readlink') && target !== undefined;
            return follows ? { exit: 0, output: `${target}\n` } : await run(...args);
        },
    });
    const [exit, plan, refusal] = await planOf(mac, plugin);
    return { exit, plan, refusal };
}

const linked = '/opt/homebrew/bin/node';
const keg = (name: string) => `/opt/homebrew/opt/${name}/bin/node`;

describe('brewed', () => {
    afterEach(settled);

    // invariant: a Node of Homebrew is renewed by the formula that put it there, read from the path of its keg, and one
    // of a line that never reaches the version needed gives way to the newest.
    test.each([
        ['node', linked, '../Cellar/node/22.1.0/bin/node', 'Run `brew upgrade node` on dev'],
        ['node@22', linked, '../Cellar/node@22/22.1.0/bin/node', 'Run `brew upgrade node@22` on'],
        ['node@22 by its keg', keg('node@22'), undefined, 'Run `brew upgrade node@22` on dev'],
        [
            'node@20',
            linked,
            '../Cellar/node@20/20.1.0/bin/node',
            'Run `brew unlink node@20 && brew install node` on dev',
        ],
        [
            'node@20 by its keg',
            keg('node@20'),
            undefined,
            'Run `brew install node` on dev, and take /opt/homebrew/opt/node@20/bin out of your PATH',
        ],
        ['no formula', linked, '/Users/me/node', 'Spwn did not install it and leaves it'],
    ])('a Node too old by %s is refused with its way out', async (_by, at, target, out) => {
        // Given - a Mac whose terminal finds that Node, older than the tool needs
        const copy = { at, version: 'v20.1.0' };

        // When - the tool is planned
        const { exit, refusal } = await told(block(copy) + block(copy), target);

        // Then - the refusal names what renews it
        expect(exit).toBe(2);
        expect(refusal).toContain(`"20.1.0" at "${at}". ${out}`);
    });

    // invariant: silence is a doubt, said beside the plan: a shell that did not answer is never read as having no Node.
    test('an account shell that says nothing refuses nothing, and is said', async () => {
        // Given - a Mac where Spwn's own shell finds no Node and the account's says nothing
        const silent = block();

        // When - the tool is planned
        const { exit, plan, refusal } = await told(silent);

        // Then - it is planned, beside what could not be read and what to do
        expect([exit, refusal]).toStrictEqual([0, '']);
        expect(plan).toContain(
            'the shells of dev could not be read, so Spwn does not know which Node a terminal finds. Open one there and check that `node --version` answers 22.19.0 or newer',
        );
    });
});
