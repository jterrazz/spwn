import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { program } from '../../../../../kernel/configuration/place.ts';
import { installing } from '../../../__tests__/plugin/asked.ts';
import { following, inWorld, planOf } from '../../../__tests__/plugin/store.ts';
import { planned } from '../../../contract/documents.ts';
import { older, pinnedOlder } from '../../../internal/domain/aged.ts';

const plugin = '@fleet/tool';
const tool =
    "kind: plugin\nsummary: 'A tool.'\nprovides: [tool]\nrequires: ['@spwn/node']\nneeds: { node: '22.19.0' }\napp:\n    install:\n        mise: tool\n";

// value: a Linux that holds what is given, and whose file names the plugins given.
function linux(held: readonly string[], file = '[]') {
    return moving(file, held).dev;
}

// value: the same machine, with its file, which the proof may write again.
function moving(plugins: string, held: readonly string[] = []) {
    const beside = new Map([[plugin, tool]]);
    const file = { plugins };
    const dev = inWorld('linux', { beside, store: true }, undefined, following(file));
    for (const one of ['mise', 'path:/usr/lib/aarch64-linux-gnu/libatomic.so.1', ...held]) {
        dev.held.add(one);
    }
    return { dev, file };
}

// value: what refuses the plan of the tool on that machine.
async function refusalOf(dev: ReturnType<typeof linux>): Promise<string> {
    const answer = await planOf(dev, plugin);
    return answer[2];
}

const byMoving = `\`${program} plugins install @spwn/mise --on dev && ${program} plugins move @spwn/node --to mise --on dev\``;

describe('oldest', () => {
    afterEach(settled);

    // invariant: a program is never installed beside a Node too old to start it: the plan says both versions and one way
    // out, and nothing ran.
    test.each([
        [
            'apt',
            'apt:nodejs',
            '"18.19.1" at "/usr/bin/node"',
            'Run `sudo apt-get remove nodejs` on dev',
        ],
        [
            'nvm',
            'nvm:v18.20.0',
            '"18.20.0" at "/home/me/.nvm/versions/node/v18.20.0/bin/node"',
            'Run `nvm install 22.19.0 && nvm alias default 22.19.0` on dev',
        ],
        [
            'hand',
            'node:v22.18.0',
            '"22.18.0" at "/usr/local/bin/node"',
            'Spwn did not install it and leaves it: update it the way it was installed, or remove it',
        ],
    ])('a Node by %s too old is refused with its way out', async (_by, held, found, out) => {
        // Given - a Linux with that Node
        const dev = linux([held]);

        // When - a tool that needs a newer one is installed
        const [exit, , refusal] = await dev.command(...installing(plugin));

        // Then - the refusal says all of it, and the tool is not there
        expect(exit).toBe(2);
        expect(refusal).toContain(
            `plugins.node-too-old: ${plugin} needs Node 22.19.0 or newer, and dev has ${found}. ${out}`,
        );
        expect([...dev.held].some((one) => one.startsWith('mise:'))).toBe(false);
    });

    test('a Node Spwn installed by apt, too old, is refused with the move to mise', async () => {
        // Given - a Linux whose file asked apt for Node, then no longer does
        const { dev, file } = moving('[{"name":"@spwn/node","via":"apt"}]');
        await dev.command(...installing('@spwn/node'));
        file.plugins = '[]';

        // When - the tool is planned
        const refusal = await refusalOf(dev);

        // Then - the refusal names what moves it, which is named again once it is gone
        expect(refusal).toContain('has "18.19.1" at "/usr/bin/node"');
        expect(refusal).toContain(`Run ${byMoving}`);
        expect(refusal).not.toContain('apt-get');
        dev.held.delete('apt:nodejs');
        const again = await refusalOf(dev);
        expect(again).toContain(`Run ${byMoving}`);
    });

    test('a Node that says no version, or an odd one, is refused as a doubt', async () => {
        // Given - a Node that prints nothing, and one built before a release
        const machines = ['node:', 'node:v23.0.0-nightly20241001'].map((one) => linux([one]));

        // When - the tool is planned on each
        const said: string[] = [];
        for (const dev of machines) {
            const refusal = await refusalOf(dev);
            said.push(refusal);
        }

        // Then - both are refused, each with what was read
        expect(said[0]).toContain('has one at "/usr/local/bin/node" that does not say its version');
        expect(said[1]).toContain('has "23.0.0-nightly20241001" at "/usr/local/bin/node"');
    });

    test('a Node the file pins too old is refused before it is installed', async () => {
        // Given - a file that asks apt for Node, whose version is 1.0 there
        const dev = linux([], '[{"name":"@spwn/node","via":"apt"}]');

        // When - the tool is planned
        const refusal = await refusalOf(dev);

        // Then - the refusal names what the plan would bring, and the line to write
        expect(refusal).toContain('and the plan installs "1.0", a version Spwn cannot read');
        expect(refusal).toContain("Write `{ name: '@spwn/node', via: mise }` under `plugins:`");
    });

    test('a Node new enough, there or to come, lets the tool in', async () => {
        // Given - a Linux with none, and one with a newer one
        const machines = [linux([]), linux(['node:v22.19.0'])];

        // When - the tool is planned on each
        const steps: (readonly string[])[] = [];
        for (const dev of machines) {
            const [, answer] = await planOf(dev, plugin);
            steps.push(strict(answer, planned).steps.map((step) => step.does));
        }

        // Then - it comes with Node on the first, alone on the second
        const own = `install tool (24.1.0) with mise for ${plugin}`;
        expect(steps).toStrictEqual([
            ['install node (24.1.0) with mise for @spwn/node', own],
            [own],
        ]);
    });

    test('a move is refused beside a Node too old, as an install is', async () => {
        // Given - a tool by apt, on a Node a person then took back to an older one
        const both = tool.replace('mise: tool', 'apt: [tool]\n        mise: tool');
        const dev = inWorld('linux', { beside: new Map([[plugin, both]]), store: true });
        for (const one of ['mise', 'node:v22.19.0']) {
            dev.held.add(one);
        }
        const [installed] = await dev.command(...installing(plugin));
        dev.held.delete('node:v22.19.0');
        dev.held.add('node:v18.0.0');

        // When - it is moved to mise
        const [exit, , refusal] = await dev.command(
            'plugins',
            'move',
            plugin,
            '--to',
            'mise',
            '--on',
            'dev',
        );

        // Then - it is refused, and stays by apt
        expect([installed, exit]).toStrictEqual([0, 2]);
        expect(refusal).toContain('plugins.node-too-old: @fleet/tool needs Node 22.19.0 or newer');
        expect([dev.held.has('apt:tool'), dev.held.has('mise:tool@24.1.0')]).toStrictEqual([
            true,
            false,
        ]);
    });

    // invariant: where no shell finds a Node and Spwn installed none, the way out is the plugin that gives one.
    test('a move on a machine with no Node is refused with the plugin that gives one', async () => {
        // Given - a tool by apt, on a machine whose person took their Node away
        const both = tool.replace('mise: tool', 'apt: [tool]\n        mise: tool');
        const dev = inWorld('linux', { beside: new Map([[plugin, both]]), store: true });
        for (const one of ['mise', 'node:v22.19.0']) {
            dev.held.add(one);
        }
        await dev.command(...installing(plugin));
        dev.held.delete('node:v22.19.0');

        // When - it is moved to mise
        const words = ['plugins', 'move', plugin, '--to', 'mise', '--on', 'dev'];
        const [exit, , refusal] = await dev.command(...words);

        // Then - the refusal names what brings a Node
        expect(exit).toBe(2);
        expect(refusal).toContain(
            `no shell of dev finds one. Run \`${program} plugins install @spwn/node --on dev\``,
        );
    });

    test('a tool already there is not refused for the Node of its machine', async () => {
        // Given - a tool installed beside a Node a person then took back to an older one
        const dev = linux(['node:v22.19.0']);
        await dev.command(...installing(plugin));
        dev.held.delete('node:v22.19.0');
        dev.held.add('node:v18.0.0');

        // When - it is planned again
        const [exit, answer] = await planOf(dev, plugin);

        // Then - nothing is planned, and nothing refused
        expect([exit, strict(answer, planned).steps]).toStrictEqual([0, []]);
    });

    test('versions are compared by their numbers, and a pin as the newest of its line', () => {
        // Given - versions as managers and Node print them, and pins of one number or two
        const whole = ['18.19.1+dfsg-6ubuntu5', '22.19.0-1nodesource1', '22.19.0_1', '100.0.0'];
        const pins = ['22', '22.18', '22.19', '21'];

        // Then - each is told older or not, and one that is no released version is neither
        expect(whole.map((one) => older(one, '22.19.0'))).toStrictEqual([
            true,
            false,
            false,
            false,
        ]);
        expect(pins.map((one) => pinnedOlder(one, '22.19.0'))).toStrictEqual([
            false,
            true,
            false,
            true,
        ]);
        expect(
            ['22.19.0-rc.1', '22.19.0~rc1', '22', 'lts', ''].map((one) => older(one, '22.19.0')),
        ).toStrictEqual([undefined, undefined, undefined, undefined, undefined]);
    });
});
