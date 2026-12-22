import { settled } from '@spwn/test/double';

import { address, bench, fetchedPlugin, installing, serve } from '../__setup__/bench.ts';

// value: the plugin of the proofs whose fetched script is declared a script of bash, its address the same.
const bashPlugin = `${fetchedPlugin}              shell: bash\n`;

// value: a body of bash alone, which Ubuntu's `sh` refuses before it runs a line of it.
const body = '#!/bin/bash\nif [[ -n "$HOME" ]]; then echo installed; fi\n';

const planning = (...named: readonly string[]): readonly string[] => [
    'plugins',
    'plan',
    '--on',
    'dev',
    ...named,
];

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
    return typeof value === 'object' && value !== null;
}

// value: the digest a plan answered, and what its steps do, in their order.
function planOf(told: readonly [unknown, string, string]): readonly [string, readonly unknown[]] {
    const read: unknown = JSON.parse(told[1]);
    const steps: readonly unknown[] = isRecord(read) && Array.isArray(read.steps) ? read.steps : [];
    return [
        isRecord(read) && typeof read.digest === 'string' ? read.digest : '',
        steps.map((step) => (isRecord(step) ? step.does : undefined)),
    ];
}

describe('shell', () => {
    afterEach(settled);

    test('a script fetched from its address runs by the shell its plugin declares: bash is handed the very bytes fetched as one word, never piped (plan amendment 203 (a))', async () => {
        // Given - dev, the plugin whose fetched script is declared bash, and its address serving a body of bash
        const { dev, root } = bench();
        root.library.set('fetched', bashPlugin);
        serve(dev, body);
        dev.answer('', 0, '/bin/bash', '-c', body);
        dev.ran.splice(0);

        // When - it is installed on the owner's word
        const told = await dev.command(...installing('fetched'));

        // Then - bash ran the body fetched once, sh never did, and nothing was piped
        expect([
            told[0],
            told[2],
            dev.ran.filter((line) => line.startsWith('curl ')).length,
            dev.ran.includes(`/bin/bash -c ${body}`),
            dev.ran.some((line) => line.endsWith(`sh -c ${body}`) && !line.startsWith('/bin/bash')),
            dev.ran.some((line) => line.includes('| bash') || line.includes('| sh')),
        ]).toStrictEqual([0, '', 1, true, false, false]);
    });

    test('a script runs by its shell named from the root, /bin/sh or /bin/bash, never a shell found on a PATH (plan amendment 204)', async () => {
        // Given - two machines, one whose plugin runs its fetched script by sh and one by bash
        const bySh = bench();
        bySh.root.library.set('fetched', fetchedPlugin);
        serve(bySh.dev, 'echo installed\n');
        const byBash = bench();
        byBash.root.library.set('fetched', bashPlugin);
        serve(byBash.dev, body);
        byBash.dev.answer('', 0, '/bin/bash', '-c', body);

        // When - both are installed on the owner's word
        const sh = await bySh.dev.command(...installing('fetched'));
        const bash = await byBash.dev.command(...installing('fetched'));

        // Then - each ran its shell by its absolute path, and no bare shell ran, the read of the path it creates aside
        const shells = [...bySh.dev.ran, ...byBash.dev.ran].filter(
            (line) =>
                /^(?:\/bin\/)?(?:sh|bash) -c /u.test(line) &&
                !line.startsWith('/bin/sh -c test -e '),
        );
        expect([sh[0], bash[0], shells]).toStrictEqual([
            0,
            0,
            ['/bin/sh -c echo installed\n', `/bin/bash -c ${body}`],
        ]);
    });

    test('a script fetched from its address that declares no shell runs by sh, as before (plan amendment 203 (a))', async () => {
        // Given - dev, the plugin whose fetched script declares no shell
        const { dev, root } = bench();
        root.library.set('fetched', fetchedPlugin);
        serve(dev, 'echo installed\n');
        dev.ran.splice(0);

        // When - it is installed on the owner's word
        const told = await dev.command(...installing('fetched'));

        // Then - sh ran the body, bash never did
        expect([
            told[0],
            told[2],
            dev.ran.includes('/bin/sh -c echo installed\n'),
            dev.ran.some((line) => line.startsWith('/bin/bash ')),
        ]).toStrictEqual([0, '', true, false]);
    });

    test('the shell is part of what the owner consents to: the plan says bash, its digest is not the one of the same script run by sh, and the digest of one never installs the other (plan amendment 203 (a))', async () => {
        // Given - two machines, one whose plugin runs its script by sh and one whose plugin runs it by bash
        const bySh = bench();
        bySh.root.library.set('fetched', fetchedPlugin);
        serve(bySh.dev, body);
        const byBash = bench();
        byBash.root.library.set('fetched', bashPlugin);
        serve(byBash.dev, body);
        byBash.dev.answer('', 0, '/bin/bash', '-c', body);

        // When - both are planned, and the bash one is installed handed the digest of the sh plan
        const [shDigest, shSteps] = planOf(await bySh.dev.command(...planning('fetched')));
        const [bashDigest, bashSteps] = planOf(await byBash.dev.command(...planning('fetched')));
        const crossed = await byBash.dev.command(...installing('fetched'), '--seen', shDigest);

        // Then - the bash plan names its shell, the digests differ, and the crossed digest is refused before anything ran
        expect([
            String(shSteps[0]).includes('bash'),
            String(bashSteps[0]).startsWith(
                `run the install script of fetched, fetched from ${address} as the install runs and run by bash, of the plugin sha256:`,
            ),
            shDigest === bashDigest,
            shDigest === '',
        ]).toStrictEqual([false, true, false, false]);
        expect([
            crossed[0],
            crossed[2],
            byBash.dev.ran.some((line) => line.startsWith('/bin/bash ')),
        ]).toStrictEqual([2, `plugins.plan-changed: ${shDigest}`, false]);
    });

    test.each([
        [
            'a shell that is neither sh nor bash',
            `kind: plugin\nsummary: 'A fetched script.'\napp:\n    install:\n        script:\n            - url: ${address}\n              installed-if: { path: ~/.it }\n              shell: zsh\n`,
        ],
        [
            'a shell beside a script written as `run`',
            "kind: plugin\nsummary: 'A script.'\napp:\n    install:\n        script:\n            - run: install-it\n              installed-if: { path: ~/.it }\n              shell: bash\n",
        ],
    ])(
        'a manifest with %s is refused as unfit before anything is fetched or run (plan amendment 203 (a))',
        async (_what, manifest) => {
            // Given - dev, and a plugin whose script names a shell it may not
            const { dev, root } = bench();
            root.library.set('evil', manifest);
            dev.ran.splice(0);

            // When - it is installed on the owner's word
            const told = await dev.command(...installing('evil'));

            // Then - refused as unfit, and nothing was fetched or run
            expect([
                told[0],
                told[2].startsWith('plugins.unfit: evil: '),
                dev.ran.some((line) => /^(?:curl|(?:\/bin\/)?(?:sh|bash)) /u.test(line)),
            ]).toStrictEqual([2, true, false]);
        },
    );
});
