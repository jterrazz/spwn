import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { installing, recordOf, removal } from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';

const context = background();
const name = '@spwn/tool';
const needing = '@spwn/reader';
const back = 'rm -f /etc/tool.conf\n';
const other = 'rm -rf /srv\n';

const manifest = (more: string) => `kind: plugin
summary: Tool.
app:
    install:
        script:
            - family: linux
              from: scripts/install.sh${more}
              installed-if: { path: /etc/tool.conf }
`;
const removed = '\n              removed-by: scripts/remove.sh';
const sudo = '\n              sudo: true';
const needs = `kind: plugin
summary: Reader.
requires: ["${name}"]
app: { install: { apt: reader } }
`;

function fresh(plugins: readonly (readonly [string, string])[]) {
    const beside = new Map(plugins);
    const files = new Map([
        ['scripts/install.sh', 'install-it\n'],
        ['scripts/remove.sh', back],
    ]);
    const dev = inWorld('linux', { beside, files, store: false });
    const ran = (script: string) =>
        dev.ran.filter((line) => line.endsWith(`/bin/sh -c ${script}`)).length;
    return { beside, dev, files, ran };
}

const planned = (one: string) => ['plugins', 'remove', '--on', 'dev', one, '--plan'];

describe('recorded', () => {
    afterEach(settled);

    // invariant: a person agreed to the script of the install, so what the Library says later never runs in its place.
    test('a Library that changed since the install changes nothing of what a removal runs', async () => {
        // Given - a plugin installed without an administrator, whose file then asks one for another script
        const { beside, dev, files, ran } = fresh([[name, manifest(removed)]]);
        await dev.command(...installing(name));
        beside.set(name, manifest(`${removed}${sudo}`));
        files.set('scripts/remove.sh', other);

        // Then - the plan shows the script of the install, and the removal runs that one with its rights
        const [, plan] = await dev.command(...planned(name));
        expect([plan.includes(back.trim()), plan.includes(other.trim())]).toStrictEqual([
            true,
            false,
        ]);
        const [exit, , error] = await dev.command(...removal(name));
        expect([exit, error, ran(back), ran(other)]).toStrictEqual([0, '', 1, 0]);
        expect(
            dev.ran.filter((line) => line.endsWith(back) && line.includes('sudo')),
        ).toStrictEqual([]);
    });

    test('a plugin that left its Library is taken back by what its install recorded', async () => {
        // Given - a plugin installed, then gone from the Library
        const { beside, dev, ran } = fresh([[name, manifest(`${removed}${sudo}`)]]);
        await dev.command(...installing(name));
        beside.delete(name);

        // Then - its script runs once and its record goes
        const [exit, , error] = await dev.command(...removal(name));
        expect([exit, error, ran(back)]).toStrictEqual([0, '', 1]);
        const record = await recordOf(dev.shelf, context, name);
        expect(record).toBeUndefined();
    });

    test('a removal handed the digest of its plan runs that plan or refuses', async () => {
        // Given - a plugin installed, and the plan of its removal read
        const { dev, ran } = fresh([[name, manifest(removed)]]);
        await dev.command(...installing(name));
        const [, plan] = await dev.command(...planned(name));
        const digest = /this plan is (?<digest>[0-9a-f]+)/u.exec(plan)?.groups?.digest ?? '';

        // Then - another digest is refused before any step, and the one read runs
        const [refused, , error] = await dev.command(
            ...removal(name),
            '--seen',
            '0000000000000000',
        );
        expect([refused, ran(back)]).toStrictEqual([2, 0]);
        expect(error).toContain('plugins.plan-changed');
        const [exit] = await dev.command(...removal(name), '--seen', digest);
        expect([exit, ran(back)]).toStrictEqual([0, 1]);
    });

    test.each([
        ['still in the Library', false],
        ['gone from it', true],
    ])('a script nothing takes back is said to stay, for a plugin %s', async (_where, gone) => {
        // Given - a plugin with no removal installed
        const { beside, dev } = fresh([[name, manifest('')]]);
        await dev.command(...installing(name));
        if (gone) {
            beside.delete(name);
        }

        // Then - the plan and the removal name what stays
        const [, plan] = await dev.command(...planned(name));
        const [exit, said] = await dev.command(...removal(name));
        expect(exit).toBe(0);
        expect(plan).toContain('stays on the machine');
        expect(said).toContain('stays on the machine');
        expect(said).toContain('/etc/tool.conf');
    });

    test('a removal of what another installed plugin needs is refused, and passes with both', async () => {
        // Given - a plugin and the one that requires it, installed
        const { dev, ran } = fresh([
            [name, manifest(removed)],
            [needing, needs],
        ]);
        await dev.command(...installing(needing));

        // When - try to remove the dependency alone, then remove both together
        const [refused, , error] = await dev.command(...removal(name));
        const calls = ran(back);
        const record = await recordOf(dev.shelf, context, name);
        const [exit] = await dev.command(...removal(needing, name));
        const after = await recordOf(dev.shelf, context, name);

        // Then - the refusal preserves the script and the joint removal runs it exactly once
        expect([refused, calls]).toStrictEqual([2, 0]);
        expect(error).toContain(`plugins.still-needed: ${needing} needs ${name}`);
        expect(record?.removal).toStrictEqual({ root: false, script: back });
        expect([exit, ran(back), after]).toStrictEqual([0, 1, undefined]);
    });

    test('a file that no longer names what another installed plugin needs leaves it there', async () => {
        // Given - both installed, and a file that let go of the needed one alone
        const { dev, ran } = fresh([
            [name, manifest(removed)],
            [needing, needs],
        ]);
        await dev.command(...installing(needing));
        const key = dev.part.keys?.find((one) => one.name === 'plugins');
        const plan = await key?.prepare?.(context, dev, '[]', [name]);

        // Then - no step takes it back, and the plan says who needs it
        expect(plan?.removes.flatMap((one) => one.steps)).toStrictEqual([]);
        expect(JSON.stringify(plan)).toContain(`${needing} needs ${name}`);
        expect(ran(back)).toBe(0);
    });

    test.each(['tool', '@fleet/tool'])(
        'a plugin of another source than Spwn, %s, may name no removal',
        async (named) => {
            // Given - its file names a script that takes back its install
            const { dev, ran } = fresh([[named, manifest(removed)]]);

            // Then - it is refused by its name and the reason, before any step
            const [exit, , error] = await dev.command(...installing(named));
            expect([exit, ran('install-it\n')]).toStrictEqual([2, 0]);
            expect(error).toContain(`${named}: \`removed-by\` is kept for the plugins that ship`);
        },
    );
});
