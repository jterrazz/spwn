import { settled } from '@spwn/test/double';

import { withDocuments } from '../../../../../extension/filed.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { asMac } from '../../../__tests__/plugin/mac.adapter.ts';
import type { Which } from '../../../__tests__/plugin/mac.adapter.ts';
import { inWorld, planOf } from '../../../__tests__/plugin/store.ts';

const remote = '@spwn/jump-desktop-connect';
const command = '@spwn/agent-desktop';

const foresaid = `${remote}: it works only once you allow Jump Desktop Connect to see the screen, control the other apps and show the screen with no one at it. macOS lets no program do that for you: once it is installed, \`spwn-next plugins allow ${remote}\` says where`;

type Mac = ReturnType<typeof inWorld>;

// value: the notices given but the one of the world's Homebrew, which never says what it would replace.
function ours(notices: readonly unknown[]): readonly unknown[] {
    return notices.filter((one) => !String(one).startsWith('Homebrew did not say'));
}

function noticesOf(answered: string): readonly unknown[] {
    const read: unknown = JSON.parse(answered);
    const notices: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'notices') : [];
    return ours(Array.isArray(notices) ? notices : []);
}

const link = (anchor: string): string =>
    `x-apple.systempreferences:com.apple.preference.security?${anchor}`;
const above = 'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension';

// value: a plugin of the proofs that needs every file, which no plugin of the store does.
const reader =
    "kind: plugin\nsummary: 'A reader.'\npermissions: [full-disk-access]\napp:\n    bundle: Reader\n    install:\n        cask: reader\n";

function mac({ version = '27.2.1', which }: { version?: string; which?: Which } = {}): Mac {
    const beside = new Map([['@fleet/reader', reader]]);
    const dev = asMac(inWorld('bare macos', { beside, store: true }), version, { which });
    dev.held.add('brew');
    return dev;
}

// value: the pages opened on the Mac, each by its address.
const opened = (dev: Mac): readonly string[] =>
    dev.ran
        .filter((line) => line.startsWith('/usr/bin/open '))
        .map((line) => line.slice('/usr/bin/open '.length));

// value: an install on the word of its owner, answered at a terminal when `there` says so.
async function installs(dev: Mac, names: readonly string[], ...there: readonly string[]) {
    const [exit, answered] = await dev.command(
        'plugins',
        'install',
        '--on',
        'dev',
        ...names,
        '--confirm',
        names.join(' '),
        ...there,
    );
    return { exit, notices: noticesOf(answered) };
}

async function allows(dev: Mac, ...words: readonly string[]) {
    return await dev.command('plugins', 'allow', '--on', 'dev', ...words);
}

const person = '--attended';

describe('allowed', () => {
    afterEach(settled);

    test('a plan says in plain words what a person must allow, and opens nothing', async () => {
        // Given - a Mac without the app
        const dev = mac();

        // When - its plugin is planned
        const [exit, plan] = await planOf(dev, remote);

        // Then - the plan says it once, and System Settings stays closed
        expect([exit, noticesOf(plan), opened(dev)]).toStrictEqual([0, [foresaid], []]);
    });

    test('a plan of a machine that is no Mac says nothing of it', async () => {
        // Given - a Linux machine, and a plugin of every system that needs a permission of a Mac
        const both = reader.replace('cask: reader', 'apt: [reader]');
        const beside = new Map([['@fleet/reader', both]]);
        const dev = inWorld('linux', { beside, store: true });

        // When - it is planned
        const [exit, plan] = await planOf(dev, '@fleet/reader');

        // Then - no word of System Settings
        expect(exit).toBe(0);
        expect(plan).not.toContain('allow');
    });

    test('an install a person answered at this Mac opens the first place, and never says it is allowed', async () => {
        // Given - this Mac without the app
        const dev = mac();

        // When - a person at its terminal installs the plugin
        const { exit, notices } = await installs(dev, [remote], person);

        // Then - one page is open, and each place left is said with what opens it
        expect([exit, opened(dev)]).toStrictEqual([0, [link('Privacy_ScreenCapture')]]);
        expect(notices).toStrictEqual([
            `${remote}: one thing is left to you: in System Settings, Privacy & Security, Screen & System Audio Recording, turn on Jump Desktop Connect, so it can see the screen. It is open on this Mac. macOS does not tell Spwn whether you allowed it`,
            `Also in System Settings, Privacy & Security, Device Control and Data Access, turn on Jump Desktop Connect, so it can control the other apps. \`spwn-next plugins allow ${remote} --on "This Mac" --permission accessibility\` opens it`,
            `Also in System Settings, Privacy & Security, Remote Desktop, turn on Jump Desktop Connect, so it can show the screen with no one at it. \`spwn-next plugins allow ${remote} --on "This Mac" --permission remote-desktop\` opens it`,
        ]);
    });

    test('an install of two such plugins opens one page alone', async () => {
        // Given - this Mac without either app
        const dev = mac();

        // When - a person installs both
        const { exit, notices } = await installs(dev, [remote, command], person);

        // Then - the first place of the first is open, and the second plugin says what opens its own
        expect([exit, opened(dev)]).toStrictEqual([0, [link('Privacy_ScreenCapture')]]);
        expect(notices.at(-1)).toContain(`\`spwn-next plugins allow ${command} --on "This Mac"`);
    });

    test('an install by a script or an agent opens nothing, and says the place and the command', async () => {
        // Given - this Mac without the command
        const dev = mac();

        // When - its plugin is installed with nobody said to be there
        const { exit, notices } = await installs(dev, [command]);

        // Then - the words name what to turn on, for the app that runs the command
        expect([exit, opened(dev)]).toStrictEqual([0, []]);
        expect(notices).toStrictEqual([
            `${command}: one thing is left to you: in System Settings, Privacy & Security, Device Control and Data Access, turn on the app that runs agent-desktop (your terminal, for instance), so it can control the other apps. \`spwn-next plugins allow ${command} --on "This Mac" --permission accessibility\` opens it. macOS does not tell Spwn whether you allowed it`,
        ]);
    });

    test.each<Which>(['guest', 'another'])(
        'nothing opens on a Mac that is not this one (%s), whoever asks: its own screen is named',
        async (which) => {
            // Given - a Mac Spwn does not run on, and a person at the terminal of this one
            const dev = mac({ which });

            // When - they install the plugin there, then ask for its place
            const { exit, notices } = await installs(dev, [command], person);
            const [asked, answered] = await allows(dev, command, person);

            // Then - neither opened a page, and both say the command to type at that screen
            const there = `at the screen of dev, in System Settings, Privacy & Security, Device Control and Data Access, turn on the app that runs agent-desktop (your terminal, for instance), so it can control the other apps`;
            const types = `\`open "${link('Privacy_Accessibility')}"\` opens it, in a terminal there`;
            expect([exit, asked, opened(dev)]).toStrictEqual([0, 0, []]);
            expect(notices).toStrictEqual([
                `${command}: one thing is left to you: ${there}. ${types}. macOS does not tell Spwn whether you allowed it`,
            ]);
            expect(JSON.parse(answered)).toMatchObject({
                opened: false,
                says: [
                    `A${there.slice(1)}. Spwn opened nothing. ${types}`,
                    'If the app is not in the list, open the app once, then look again',
                    'macOS does not tell Spwn whether you allowed it',
                ],
            });
        },
    );

    test('a page that does not open is said, and the install stands', async () => {
        // Given - this Mac with no one logged in at its screen
        const dev = mac();
        dev.held.add('no-screen');

        // When - a person installs the command, then asks for its place
        const { exit, notices } = await installs(dev, [command], person);
        const [asked, answered] = await allows(dev, command, person);

        // Then - nothing is said to be open
        expect([exit, asked]).toStrictEqual([0, 0]);
        expect(notices.join('')).not.toContain('is open');
        expect(JSON.parse(answered)).toMatchObject({ opened: false });
        expect(answered).toContain('Spwn opened nothing. ');
    });

    test('a Machinefile that names the plugin says it in its plan, and an apply opens nothing', async () => {
        // Given - a Mac that follows a file naming the plugin
        const dev = mac();
        const key = dev.part.keys?.find((one) => one.name === 'plugins');
        const wanted = JSON.stringify([remote]);
        const filed = withDocuments(background(), new Map([['plugins', wanted]]), new Map());

        // When - the file is planned, then applied
        const plan = await key?.prepare?.(filed, dev, wanted, []);
        const [, failed] = (await plan?.carry?.(filed, async () => {
            throw await Promise.resolve(new Error('nothing runs as root'));
        })) ?? [[], new Error('no plan')];

        // Then - the sentence is in the plan, and no page was opened on a Mac nobody may be at
        expect([ours(plan?.notices ?? []), failed, opened(dev)]).toStrictEqual([
            [foresaid],
            undefined,
            [],
        ]);
    });

    test.each([
        ['26.1', command, 'Accessibility', link('Privacy_Accessibility')],
        ['27.0', command, 'Device Control and Data Access', link('Privacy_Accessibility')],
        ['27.3', command, 'System & App Protection Override', link('Privacy_Accessibility')],
        ['27.2', '@fleet/reader', 'Full Disk Access', link('Privacy_AllFiles')],
        ['27.3', '@fleet/reader', 'Full Disk Access', above],
    ])('on macOS %s the list of %s is named %s', async (version, plugin, name, page) => {
        // Given - this Mac at that version
        const dev = mac({ version });

        // When - a person there asks for the place
        const [exit, answered] = await allows(dev, plugin, person);

        // Then - the page that opens there is open, and the list is said by its name
        expect([exit, opened(dev)]).toStrictEqual([0, [page]]);
        expect(answered).toContain(`Privacy & Security, ${name}, turn on`);
        expect(answered).toContain('It is open on this Mac');
    });

    test('a Mac whose version is not known gets the page above the lists, and no guessed name', async () => {
        // Given - this Mac never read
        const dev = mac({ version: '' });

        // When - a person there asks for the place
        const [, answered] = await allows(dev, command, person);

        // Then - the page is the one of Privacy & Security
        expect(opened(dev)).toStrictEqual([above]);
        expect(answered).toContain('Privacy & Security, turn on');
    });

    test('a place asked by a script or an agent opens nothing', async () => {
        // Given - this Mac
        const dev = mac();

        // When - its place is asked for with nobody said to be there
        const [exit, answered] = await allows(dev, command);

        // Then - the words, and the command a person types
        expect([exit, opened(dev)]).toStrictEqual([0, []]);
        expect(answered).toContain(
            `Spwn opened nothing. \`spwn-next plugins allow ${command} --on \\"This Mac\\" --permission accessibility\` opens it`,
        );
    });

    test.each([
        [
            'a plugin that needs nothing',
            ['@spwn/zed'],
            'plugins.no-permission: @spwn/zed on This Mac',
        ],
        [
            'a permission the plugin does not name',
            [command, '--permission', 'screen-recording'],
            `plugins.no-permission: ${command}: screen-recording; it needs accessibility`,
        ],
    ])('%s opens nothing', async (_what, words, refusal) => {
        // Given - this Mac
        const dev = mac();

        // When - a person asks for its place
        const [exit, , refused] = await allows(dev, ...words, person);

        // Then - refused by name
        expect([exit, refused, opened(dev)]).toStrictEqual([2, refusal, []]);
    });
});
