import type { Fixture } from '../../__setup__/bites.ts';

const waited =
    'an extension keeps no time, network or program of its own: declare a job with `every` and `why`, and reach the machine through the handle it is given';

const extension = 'packages/extensions/machines/example/extension.ts';

// value: crossings of I-26 by an extension: every way to run beside the engine's beat.
export const fixturesTicking: readonly Fixture[] = [
    {
        rule: 'I-26',
        breaks: 'a loop on a timer in an extension',
        patch: {
            [extension]:
                'export function poll(): void {\n    setInterval(() => undefined, 1000);\n}\n',
        },
        says: [`${extension}: says setInterval: ${waited}`],
    },
    {
        rule: 'I-26',
        breaks: 'the network polled by an extension',
        patch: {
            [extension]:
                "export async function poll(): Promise<Response> {\n    return await fetch('https://api.github.com');\n}\n",
        },
        says: [`${extension}: says fetch: ${waited}`],
    },
    {
        rule: 'I-26',
        breaks: 'a program started by an extension outside its machine',
        patch: {
            [extension]:
                "export function poll(): unknown {\n    return Bun.spawn(['gh', 'api']);\n}\n",
        },
        says: [`${extension}: says Bun.spawn: ${waited}`],
    },
    {
        rule: 'I-26',
        breaks: 'a loop on a signal the wall clock aborts',
        patch: {
            [extension]:
                "export function poll(): void {\n    AbortSignal.timeout(1000).addEventListener('abort', poll);\n}\n",
        },
        says: [`${extension}: line 2 listens to a signal beside AbortSignal.timeout: ${waited}`],
    },
    {
        rule: 'I-26',
        breaks: 'a loop on such a signal held in a variable',
        patch: {
            [extension]:
                'export function poll(): void {\n    const timer = AbortSignal.timeout(1000);\n    timer.onabort = poll;\n}\n',
        },
        says: [`${extension}: line 3 listens to a signal beside AbortSignal.timeout: ${waited}`],
    },
    {
        rule: 'I-26',
        breaks: 'a wait on a word of memory',
        patch: {
            [extension]:
                'export function poll(words: Int32Array): unknown {\n    return Atomics.waitAsync(words, 0, 0, 1000);\n}\n',
        },
        says: [`${extension}: says Atomics: ${waited}`],
    },
    {
        rule: 'I-26',
        breaks: 'a server that wakes an extension',
        patch: {
            [extension]:
                "export function poll(): unknown {\n    return new EventSource('https://example.invalid');\n}\n",
        },
        says: [`${extension}: says EventSource: ${waited}`],
    },
];
