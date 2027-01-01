import { settled } from '@spwn/test/double';

import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { refused as refusal } from '../../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../../kernel/failure/mode.ts';
import { bench, installing, recordOf, updating } from '../../../__tests__/plugin/bench.ts';
import type { Bench } from '../../../__tests__/plugin/bench.ts';
import { inWorld } from '../../../__tests__/plugin/store.ts';
import { source } from '../../../internal/application/source.ts';
import { scriptOf } from '../../../internal/domain/handed.ts';
import { files } from '../../../internal/infrastructure/library/library.ts';

const context = background();
const path = 'scripts/install.sh';
const name = '@fleet/tool';
const manifest = `kind: plugin
summary: Tool
app:
    install:
        script:
            - from: ${path}
              installed-if: { path: ~/.it }
`;
const bytes = new TextEncoder();
const body = "set -eu\nprintf 'café'\n";
const key = `${name}/${path}`;

async function prepare({ dev, part }: Bench) {
    const keyOf = part.keys?.find((one) => one.name === 'plugins');
    const prepared = await keyOf?.prepare?.(context, dev, JSON.stringify([name]), []);
    if (prepared?.carry === undefined) {
        throw new Error('no prepared plugin install');
    }
    return { carry: prepared.carry, steps: prepared.steps };
}

const noRoot = async () => await Promise.reject(new Error('unexpected admin step'));

describe('scripts', () => {
    afterEach(settled);

    test.each([
        ['missing', undefined],
        ['empty', new Uint8Array()],
        ['blank', bytes.encode('  \n')],
        ['NUL', bytes.encode('a\0b')],
        ['invalid UTF-8', new Uint8Array([0xff])],
        ['too large', bytes.encode('x'.repeat(65_537))],
    ] as const)('refuses an installer marked %s when reading the plugin', async (_what, data) => {
        // Given - the reader can only get these bytes for this plugin
        const library = files(
            async () => await Promise.resolve([bytes.encode(manifest), true] as const),
            undefined,
            async () => await Promise.resolve(data),
            undefined,
        );

        // Then - it refuses the plugin before choosing a method
        const message = await library
            .plugin(context, name)
            .then(() => '')
            .catch((error: unknown) => (error instanceof Error ? error.message : ''));
        expect(message).toContain(path);
    });

    test('an installer its source refuses says why, with the line that sets it right', async () => {
        // Given - a source that refuses the script, since others can write it
        const cause = new Error('others can write /fleet/install.sh: run `chmod -R go-w /fleet`');
        const foreign = new Mode({
            code: 'library.folder-foreign',
            repair: 'make it yours alone',
            type: refusal,
            when: 'others can write it',
        });
        const library = files(
            async () => await Promise.resolve([bytes.encode(manifest), true] as const),
            undefined,
            async () => await Promise.reject(foreign.because('fleet', cause)),
            undefined,
        );

        // Then - the plugin is refused in the words of its source
        await expect(library.plugin(context, name)).rejects.toThrow(
            `cannot read its file "${path}": ${cause.message}`,
        );
    });

    test.each(['scripts/install.sh, shell: bash', 'scripts/install-macos.sh'])(
        'rejects a conflicting interpreter or platform in %s',
        async (from) => {
            // Given - a local Linux installer
            const { root, dev } = bench();
            root.library.set(
                name,
                manifest.replace(
                    `from: ${path}`,
                    `family: linux\n              from: ${from.replace(', ', '\n              ')}`,
                ),
            );
            root.files.set(key, body);
            root.files.set(`${name}/scripts/install-macos.sh`, body);

            // Then - validation stops before planning
            const told = await dev.command('plugins', 'plan', '--on', 'dev', name);
            expect(told[2]).toContain(`plugins.unfit: ${name}:`);
        },
    );

    test('a bare plugin cannot borrow a missing script from a built-in namesake', async () => {
        // Given - the store also has a file at this path
        const { root, dev } = bench();
        root.library.set('tool', manifest);
        root.files.set(`@spwn/tool/${path}`, body);
        root.files.set(`tool/${path}`, body);

        // Then - the ambiguous lookup fails closed
        const told = await dev.command('plugins', 'plan', '--on', 'dev', 'tool');
        expect(told[2]).toContain('plugins.unfit: tool:');
        expect(told[2]).toContain(path);
    });

    test('the source binds all scripts in declaration order, even for another platform', async () => {
        // Given - a Mac and Linux script, with a line ending and a leading byte order mark
        const raw = bytes.encode(`kind: plugin
summary: Tool
app:
    install:
        script:
            - {os: macos, from: scripts/install-macos.sh, installed-if: { command: tool }}
            - {family: linux, from: scripts/install-linux.sh, installed-if: { command: tool }}
`);
        const mac = bytes.encode('\uFEFFtrue\r\n');
        const linux = bytes.encode(body);
        const library = files(
            async () => await Promise.resolve([raw, true] as const),
            undefined,
            async (_context, plugin, from) => {
                if (plugin !== name) {
                    return;
                }
                return await Promise.resolve(from === 'scripts/install-macos.sh' ? mac : linux);
            },
            undefined,
        );

        // Then - the reader binds the same bytes it used to build the commands
        const [read, , sum] = await library.plugin(context, name);
        expect(sum).toBe(source(raw, [mac, linux]));
        expect(read?.app?.install?.script?.map((one) => one.run)).toStrictEqual([
            '\uFEFFtrue\r\n',
            body,
        ]);
    });

    test('the script is guarded as code and never counted as a declared file write', async () => {
        // Given - a user installer that asks for administrator rights
        const { dev, root, shelf } = bench();
        root.library.set(name, manifest);
        root.files.set(key, '/usr/bin/sudo install-it');

        // Then - the user guard stops the install before it runs or starts a record
        const told = await dev.command(...installing(name));
        expect(told[2]).toContain(`plugins.escalates: ${name}:`);
        expect([root.asked, await recordOf(shelf, context, name)]).toStrictEqual([[], undefined]);
    });

    test('a prepared installer needs consent and keeps its reviewed command', async () => {
        // Given - the plugins key prepares one user step and the library changes afterward
        const rig = bench();
        const { dev, root, shelf } = rig;
        root.library.set(name, manifest);
        root.files.set(key, body);
        dev.answer('', 0, '/bin/sh', '-c', body);
        const plan = await prepare(rig);
        root.files.set(key, 'different');

        // Then - the step owns no path, and without consent it cannot run or record anything
        expect(
            plan.steps.map((step) => [scriptOf(step).toString(), step.files(), step.unknown()]),
        ).toStrictEqual([[body, [], ['it runs a script, whose writes are not declared', true]]]);
        const [, refused] = await plan.carry(context, noRoot);
        expect(refused?.message).toContain('plugins.unknown-writes');
        expect([
            await recordOf(shelf, context, name),
            dev.ran.includes(`/bin/sh -c ${body}`),
        ]).toStrictEqual([undefined, false]);

        // Then - approval carries the prepared bytes, and later unattended changes are refused
        const [, failed] = await plan.carry(given(context), noRoot);
        const next = await prepare(rig);
        const [, changed] = await next.carry(context, noRoot);
        expect([
            failed,
            dev.ran.includes(`/bin/sh -c ${body}`),
            dev.ran.includes('/bin/sh -c different'),
        ]).toStrictEqual([undefined, true, false]);
        expect([
            next.steps[0]?.does().includes('changed since its install'),
            changed?.message.includes('plugins.source-changed'),
        ]).toStrictEqual([true, true]);
    });

    test('a clean install records the script and leaves an edited managed file with its owner', async () => {
        // Given - an installer and one declared file on a fresh fake Linux machine
        const kept = new Map([
            [path, body],
            ['config', 'one\n'],
        ]);
        const text = `${manifest}files:\n    - {from: config, to: ~/.config/tool.conf}\n`;
        const dev = inWorld('linux', {
            beside: new Map([[name, text]]),
            files: kept,
            store: false,
        });
        const installed = await dev.command(...installing(name));
        const first = await recordOf(dev.shelf, context, name);
        expect([installed[0], installed[2], dev.homeFiles.get('.config/tool.conf')]).toStrictEqual([
            0,
            '',
            'one\n',
        ]);
        expect([
            first?.source,
            first?.added,
            dev.ran.filter((line) => line === `/bin/sh -c ${body}`).length,
        ]).toStrictEqual([
            source(bytes.encode(text), [bytes.encode('one\n'), bytes.encode(body)]),
            [],
            1,
        ]);

        // When - the owner edits the placed file and the plugin's installer changes
        dev.homeFiles.set('.config/tool.conf', 'owner\n');
        kept.set(path, 'true\n');
        const updated = await dev.command(...updating(name));
        const preview = await dev.command('plugins', 'plan', '--on', 'dev', name);
        const again = await dev.command(...installing(name));

        // Then - the update refuses the change and a confirmed reinstall respects the edit
        expect(updated).toStrictEqual([2, '', `plugins.source-changed: ${name}`]);
        expect([
            again[0],
            again[2],
            dev.homeFiles.get('.config/tool.conf'),
            dev.ran.includes('/bin/sh -c true\n'),
        ]).toStrictEqual([0, '', 'owner\n', true]);
        expect(preview[1]).toContain('was edited since Spwn placed it');
    });
});
