import { deepStrictEqual, equal, ok } from 'node:assert/strict';

import { program } from '../../../../../kernel/configuration/place.ts';
import type { Ground, Machine } from './machine.ts';
import { remover } from './machine.ts';

type Input = { readonly machine: Machine; readonly text: string };

// value: the one step a plugin plans on a Linux that holds what is given, whole, and the packages it left there.
async function only({ machine, text }: Input, held: readonly string[]) {
    const { dev, install } = machine(text, { held });
    const { admin, steps } = await install();
    equal(steps.length, 1);
    deepStrictEqual(admin, []);
    return { left: [...dev.held].filter((one) => !held.includes(one)), step: steps[0] ?? [] };
}

async function byBun(input: Input): Promise<void> {
    const { left, step } = await only(input, ['bun']);
    deepStrictEqual(
        [step.at(0), step.at(-1), left],
        ['/bin/sh', 'clock@1.0.0', ['bun:clock@1.0.0']],
    );
    ok(String(step[2]).startsWith('bun add -g "$1" || exit $?\n'));
}

async function byItsWord(input: Input): Promise<void> {
    const { left, step } = await only(input, ['mise']);
    deepStrictEqual([step.at(-1), left], ['clock@24.1.0', ['mise:clock@24.1.0']]);
}

async function theirs({ machine, text }: Input): Promise<void> {
    const there = machine(text, { held: ['brew', 'node:v22.19.0'], system: 'bare macos' });
    const kept = await there.install();
    deepStrictEqual(kept.steps, []);
    const none = machine(text, { held: ['brew'], system: 'bare macos' });
    const brought = await none.install();
    equal(brought.steps.length, 1);
    ok(none.dev.held.has('formula:clock'));
}

async function tooOld({ machine, text }: Input): Promise<void> {
    const { refuse } = machine(text, { held: ['node:v18.0.0'] });
    deepStrictEqual(await refuse(), [
        2,
        '',
        'plugins.node-too-old: @case/clock needs Node 22.19.0 or newer, and dev has "18.0.0" at "/usr/local/bin/node". Spwn did not install it and leaves it: update it the way it was installed, or remove it',
    ]);
}

// value: what a plan says of a tool that drives a browser where none is found, by the plugin that brings one.
function noneFound(add: string): readonly string[] {
    return [
        `@case/clock: it drives a browser, and Spwn finds none on dev: run \`${program} plugins install ${add} --on dev\` to add one, unless Playwright or Puppeteer keeps one there`,
    ];
}

// invariant: where no browser is found, the plan names the plugin that brings one there, and says nothing where one is.
async function browserless({ machine, text }: Input): Promise<void> {
    const mac = { held: ['brew'], system: 'bare macos' } as const;
    const said = async (ground: Ground) => {
        const { notices } = await machine(text, ground).install();
        return notices.filter((one) => one.includes('browser'));
    };
    deepStrictEqual(await said({ arch: 'aarch64' }), noneFound('@case/shell'));
    deepStrictEqual(await said(mac), noneFound('@case/chrome'));
    deepStrictEqual(await said({ arch: 'aarch64', held: ['command:chromium'] }), []);
}

// value: the removal runs the script the plugin has for it, once.
async function takenBack({ machine, text }: Input): Promise<void> {
    const { install, remove } = machine(text, { shipped: true });
    await install();
    const ran = await remove();
    equal(ran.filter((argv) => Bun.deepEquals(argv, ['/bin/sh', '-c', remover])).length, 1);
}

export const chosen: readonly (readonly [string, (input: Input) => Promise<void>])[] = [
    ['Add a global Bun package', byBun],
    ['Install by the manager the app prefers on Linux', byItsWord],
    ['Leave a copy a Mac has before the manager the app prefers there', theirs],
    ['Refuse a Node older than the command runs on', tooOld],
    ['Say what brings a browser to a machine with none', browserless],
    ['Take back what the script did by the script the plugin has for it', takenBack],
];
