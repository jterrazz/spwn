import { planning } from '@spwn/core/kernel/call/call';
import { program as command } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import { errExists } from '@spwn/primitives/library';
import {
    chmodSync,
    existsSync,
    mkdirSync,
    readdirSync,
    renameSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { held } from '../shelved.ts';
import { acting } from './support/acting.ts';
import { fileOf, fleetOf, refusedBy, textAt, told as toldBy } from './support/fleet.ts';
import { cleared, local, short } from './support/ground.ts';
import { gitIn } from './support/laid.ts';

afterEach(cleared);

// value: a file that gives plugins and a size, and one that takes them from it.
const above = fileOf(
    "image: '@spwn/ubuntu-24.04'\nplugins:\n    - '@spwn/node'\n    - '@spwn/bun'\nsize: { cpus: 2, memory: 4G }\n",
);
const below = fileOf("extends: '@fleet/base'\n");

const toolsWith = (plugins: string): string =>
    `kind: pack\nsummary: 'Tools.'\nplugins: [${plugins}]\n`;

// value: the digest a plan is written with, none when there is no plan.
const digestOf = (plan: unknown): unknown =>
    typeof plan === 'object' && plan !== null && 'digest' in plan ? plan.digest : undefined;

// value: a folder made read only is given back its rights, so the proof can take it away.
function restored(at: string): void {
    if (existsSync(at)) {
        chmodSync(at, 0o755);
    }
}

describe('laying', () => {
    test.each([
        [
            'it is being edited',
            (at: string) => {
                writeFileSync(at, `${above}plugins: [`);
            },
        ],
        [
            'it holds a key nobody owns',
            (at: string) => {
                writeFileSync(at, `${above}plugin: x\n`);
            },
        ],
        [
            'its group may write it',
            (at: string) => {
                chmodSync(at, 0o664);
            },
        ],
        [
            'it is away',
            (at: string) => {
                renameSync(at, `${at}.away`);
            },
        ],
    ])(
        'a parent that cannot be read is named and hides nothing it gives: %s',
        async (_how, broken) => {
            // Given - a file that takes its plugins and its size from a parent nobody can read
            const { fleet, root } = await fleetOf({
                'machinefiles/base.yaml': above,
                'machinefiles/web.yaml': below,
            });
            broken(join(root, 'machinefiles/base.yaml'));

            // When - a plugin and a size are asked of it, with and without a copy of its own
            const said = [];
            for (const change of [
                { add: ['@spwn/git'] },
                { cpus: '4' },
                { add: ['@spwn/git'], own: 'true' },
            ]) {
                said.push(
                    await refusedBy(fleet, 'library.change', { name: '@fleet/web', ...change }),
                );
            }
            await fleet.forget();

            // Then - each is refused with the name of the parent, and the file is as it was
            const named: unknown = expect.stringContaining('@fleet/base');
            const code: unknown = expect.stringMatching(/^library\.(?:inherited|value-refused)$/u);
            const refused = { code, says: named };
            expect(said).toMatchObject([refused, refused, refused]);
            expect(textAt(root, 'machinefiles/web.yaml')).toBe(below);
        },
        20_000,
    );

    test('two parents that disagree are both named, and nothing is written over them', async () => {
        // Given - a file of two parents that give two images, and one of them plugins
        const own = fileOf("extends: ['@fleet/one', '@fleet/two']\n");
        const { fleet, root } = await fleetOf({
            'machinefiles/one.yaml': above,
            'machinefiles/two.yaml': fileOf("image: '@spwn/macos'\n"),
            'machinefiles/web.yaml': own,
        });

        // When - a plugin is asked, then the image itself
        const plugin = await refusedBy(fleet, 'library.change', {
            add: ['@spwn/git'],
            name: '@fleet/web',
        });
        const image = await refusedBy(fleet, 'library.change', {
            image: '@spwn/ubuntu-24.04',
            name: '@fleet/web',
        });
        await fleet.forget();

        // Then - the plugin is refused with both parents named, whichever key is asked
        const both: unknown = expect.stringMatching(/one.*two|two.*one/u);
        expect(plugin).toMatchObject({
            code: 'library.inherited',
            says: both,
        });
        expect(image).toMatchObject({ code: 'library.value-refused', says: both });
        expect(textAt(root, 'machinefiles/web.yaml')).toBe(own);
    }, 20_000);

    test('a change of parent asked with more is refused, with the two commands to run in turn', async () => {
        // Given - a file of one parent, and another parent
        const { fleet, root } = await fleetOf({
            'machinefiles/base.yaml': above,
            'machinefiles/other.yaml': fileOf("plugins:\n    - '@spwn/git'\n"),
            'machinefiles/web.yaml': below,
        });

        // When - the parent is changed with a plugin, a drop, a size and a copy, then alone
        const change = { extends: '@fleet/other', name: '@fleet/web' };
        const said = [];
        for (const more of [
            { add: ['@spwn/node'] },
            { drop: ['@spwn/node'] },
            { cpus: '4' },
            { own: 'true' },
        ]) {
            said.push(await refusedBy(fleet, 'library.change', { ...change, ...more }));
        }
        const kept = textAt(root, 'machinefiles/web.yaml');
        const alone = await toldBy(fleet, 'library.change', change);
        await fleet.forget();

        // Then - each names the parent first, then the rest, and the parent alone is one line
        const first = `${command} library change @fleet/web`;
        const parent = `try \`${first} --extends @fleet/other\``;
        const hand = 'or edit the file by hand';
        const code = 'library.value-refused';
        expect(said).toMatchObject([
            { code, repair: `${parent} first, then \`${first} --add @spwn/node\`, ${hand}` },
            { code, repair: `${parent} first, then \`${first} --drop @spwn/node\`, ${hand}` },
            { code, repair: `${parent} first, then \`${first} --cpus 4\`, ${hand}` },
            { code, repair: `${parent} alone, ${hand}` },
        ]);
        expect(kept).toBe(below);
        expect(alone).toMatchObject({ lines: [{ is: "extends: '@fleet/other'", line: 3 }] });
    }, 20_000);

    test.each(['nothing: 1\n', "plugins: ['@fleet/gone']\n", "packs: ['@fleet/gone']\n"])(
        'a file that already holds a fault is repaired first, so it hides no refused value: %s',
        async (fault) => {
            // Given - a file with one fault
            const own = fileOf(`image: '@spwn/macos'\nsize: { cpus: 2, memory: 4G }\n${fault}`);
            const { fleet, root } = await fleetOf({ 'machinefiles/dev.yaml': own });

            // When - a disk no Mac takes is asked
            const said = await refusedBy(fleet, 'library.change', {
                disk: '64G',
                name: '@fleet/dev',
            });
            await fleet.forget();

            // Then - it is refused in words that name what to repair, and nothing is written
            const named: unknown = expect.stringMatching(/nothing|gone/u);
            expect(said).toMatchObject({
                code: 'library.value-refused',
                says: named,
            });
            expect(textAt(root, 'machinefiles/dev.yaml')).toBe(own);
        },
        20_000,
    );

    test('a draft is written as its plan says it, and git sees one new file', async () => {
        // Given - a folder opened in the program as it ships, and a draft that builds on one of its files
        const { fleet, root } = await fleetOf({ 'machinefiles/base.yaml': above });
        const text = `${below}spwn: { scopes: ['machines:use'] }\npacks: [absent]\n`;
        const draft = { kind: 'machinefile', name: '@fleet/draft', text };

        // When - it is foretold, then written with the digest of that plan, then asked again
        const plan = await toldBy(fleet, 'library.new', draft, planning(background()));
        const before = gitIn(root, 'status', '--porcelain');
        const digest = digestOf(plan);
        const made = await toldBy(fleet, 'library.new', { ...draft, seen: digest });
        const again = await toldBy(fleet, 'library.new', { ...draft, seen: digest });
        await fleet.forget();

        // Then - the plan wrote nothing and named all it comes to, and the file holds the draft to the byte
        const said: unknown = expect.arrayContaining([
            'Base: @fleet/base',
            'Image: @spwn/ubuntu-24.04, from @fleet/base',
            'Size: 2 processors; 4G of memory, from @fleet/base',
            'What it may ask of Spwn: it also starts and stops them, and runs commands in them',
            'Plugins: @spwn/node; @spwn/bun, from @fleet/base',
            'Not found: it names `absent`, which fleet does not hold',
        ]);
        expect(plan).toMatchObject({
            steps: said,
            writes: [join(root, 'machinefiles/draft.yaml')],
        });
        expect(made).toStrictEqual({
            name: '@fleet/draft',
            path: join(root, 'machinefiles/draft.yaml'),
        });
        expect(textAt(root, 'machinefiles/draft.yaml')).toBe(text);
        expect([before, gitIn(root, 'status', '--porcelain')]).toStrictEqual([
            '',
            '?? machinefiles/draft.yaml',
        ]);
        expect(again).toBe('library.exists');
    }, 20_000);

    test.each([
        ['another key its base gives', 'machinefiles/base.yaml', `${above}signins: [github]\n`],
        [
            'a check its base gives',
            'machinefiles/base.yaml',
            `${above}checks: { disk-used: under-80 }\n`,
        ],
        ['a plugin its pack holds', 'packs/tools.yaml', toolsWith("'@spwn/git', '@spwn/docker'")],
    ])(
        'a plan is no longer that of a draft after %s changed',
        async (_what, file, text) => {
            // Given - a draft foretold over a base and a pack, then one of them written again
            const { fleet, root } = await fleetOf({
                'machinefiles/base.yaml': above,
                'packs/tools.yaml': toolsWith("'@spwn/git'"),
            });
            const draft = {
                kind: 'machinefile',
                name: '@fleet/draft',
                text: `${below}packs: [tools]\n`,
            };
            const plan = await toldBy(fleet, 'library.new', draft, planning(background()));
            writeFileSync(join(root, file), text);

            // When - it is written with the digest of that plan
            const said = await toldBy(fleet, 'library.new', { ...draft, seen: digestOf(plan) });
            await fleet.forget();

            // Then - the plan named the pack of the folder with what it held, and no file is made
            const steps: unknown = expect.arrayContaining(['Packs: @fleet/tools (@spwn/git)']);
            expect(plan).toMatchObject({ steps });
            expect(said).toBe('library.meanwhile');
            expect(existsSync(join(root, 'machinefiles/draft.yaml'))).toBe(false);
        },
        20_000,
    );

    test.each([
        ["plugins: ['@away/key']\nnonsense: x\n", /line 5: .*nonsense/u],
        [
            "plugins: ['@away/disk']\nsize: { cpus: 2, disk: 64G }\n",
            /line 5: size: .*256G at least/u,
        ],
        ['size: { cpus: 900 }\n', /line 4: size: .*900/u],
        ['size: { memory: lots }\n', /line 4: size: .*lots/u],
        ["extends: '@fleet/draft'\n", /a loop: @fleet\/draft -> @fleet\/draft/u],
    ])(
        'a draft no machine could be made from is refused: %s',
        async (lines, reason) => {
            // Given - an open folder
            const { fleet } = await fleetOf({ 'machinefiles/base.yaml': above });
            const text = fileOf(`image: '@spwn/macos'\n${lines}`);
            const draft = { kind: 'machinefile', name: '@fleet/draft', text };
            const said = await refusedBy(fleet, 'library.new', draft);
            await fleet.forget();

            // Then - its own fault is said, with its line, whatever name is missing beside it
            expect(said).toMatchObject({
                code: 'library.value-refused',
                says: expect.stringMatching(reason) as unknown,
            });
        },
        20_000,
    );

    test.each([
        [
            'read only',
            'library.unreadable',
            'let yourself write in that folder',
            (at: string) => {
                chmodSync(at, 0o555);
            },
        ],
        [
            'a link',
            'library.folder-foreign',
            'in place of the link',
            (at: string) => {
                renameSync(at, `${at}.real`);
                symlinkSync(`${at}.real`, at);
            },
        ],
        [
            'gone with the folder he opened',
            'library.unreadable',
            'put the folder back',
            (at: string) => {
                rmSync(join(at, '..'), { recursive: true });
            },
        ],
    ])(
        'a draft is not written when its folder is %s, and its own sentence says it',
        async (_what, code, repair, moved) => {
            // Given - a draft foretold, then a folder that changed
            const { fleet, root } = await fleetOf({ 'machinefiles/base.yaml': above });
            const draft = { kind: 'machinefile', name: '@fleet/draft', text: below };
            const plan = await toldBy(fleet, 'library.new', draft, planning(background()));
            const at = join(root, 'machinefiles');
            moved(at);

            // When - it is written with the digest of that plan
            const digest = digestOf(plan);
            const said = await refusedBy(fleet, 'library.new', { ...draft, seen: digest });
            await fleet.forget();
            restored(at);

            // Then - the refusal says what to do, and no file, whole or half, is left
            const way: unknown = expect.stringContaining(repair);
            expect(said).toMatchObject({ code, repair: way });
            const left = readdirSync(join(root, '..'), { encoding: 'utf8', recursive: true });
            expect(left.filter((one) => one.includes('draft'))).toStrictEqual([]);
        },
        20_000,
    );

    test('a file that took the name first is told, and is left as it was', async () => {
        // Given - a folder where somebody made a file of that name
        const root = join(short(), 'fleet');
        const home = short();
        const { files } = await local(home, join(home, 'state'));
        mkdirSync(join(root, 'machinefiles'), { recursive: true });
        writeFileSync(join(root, 'machinefiles/draft.yaml'), 'theirs\n');
        const folder = held(async () => await files(root));

        // When - a file is made there
        const making = folder.create(background(), 'machinefiles/draft.yaml', new Uint8Array(4));

        // Then - it is said to be taken, and theirs stands
        await expect(making).rejects.toBe(errExists);
        expect(textAt(root, 'machinefiles/draft.yaml')).toBe('theirs\n');
    });

    test('a full disk is said so, and leaves no file', async () => {
        // Given - the files of a folder whose disk takes no byte more
        const root = join(short(), 'fleet');
        const home = short();
        const { files } = await local(home, join(home, 'state'));
        mkdirSync(root);
        const filling = acting(() => ({
            write: async () => {
                await Promise.reject(new Error('failed: draft.yaml: ENOSPC'));
            },
        }));
        const folder = held(async () => filling(await files(root)));

        // When - a file is made there
        const making = folder.create(background(), 'machinefiles/draft.yaml', new Uint8Array(4));

        // Then - the sentence is that of the disk, and the folder is as it was
        await expect(making).rejects.toThrow('the disk is full');
        expect(readdirSync(join(root, 'machinefiles'))).toStrictEqual([]);
    });
});
