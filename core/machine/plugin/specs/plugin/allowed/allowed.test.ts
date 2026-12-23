import { settled } from '@spwn/test/double';

import { withDocuments } from '../../../../../extension/filed.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { asMac } from '../__setup__/mac.adapter.ts';
import { inWorld, planOf } from '../__setup__/store.ts';

const remote = '@spwn/jump-desktop-connect';
const command = '@spwn/agent-desktop';

const foresaid = `${remote}: it works only once you allow Jump Desktop Connect to see the screen, control the other apps and show the screen with no one at it. macOS lets no program do that for you: after the install, \`spwn plugins allow ${remote}\` opens the place in System Settings`;

// value: the notices of a plan or an answer but the one of the world's Homebrew, which never says what it would replace.
function ours(notices: readonly unknown[]): readonly unknown[] {
    return notices.filter((one) => !String(one).startsWith('Homebrew did not say'));
}

function noticesOf(answered: string): readonly unknown[] {
    const read: unknown = JSON.parse(answered);
    const notices: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'notices') : [];
    return ours(Array.isArray(notices) ? notices : []);
}

const page = (anchor: string): string =>
    `/usr/bin/open x-apple.systempreferences:com.apple.preference.security?${anchor}`;

function mac(version = '27.2.1'): ReturnType<typeof inWorld> {
    const dev = asMac(inWorld('bare macos'), version);
    dev.held.add('brew');
    return dev;
}

const opened = (dev: ReturnType<typeof inWorld>): readonly string[] =>
    dev.ran.filter((line) => line.startsWith('/usr/bin/open '));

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

    test('an install opens the first place, says what to turn on, and never says it is allowed', async () => {
        // Given - a Mac without the app
        const dev = mac();

        // When - its plugin is installed on the word of its owner
        const [exit, answered] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            remote,
            '--confirm',
            remote,
        );

        // Then - one page is open, and each place left is said with what opens it
        expect([exit, opened(dev)]).toStrictEqual([0, [page('Privacy_ScreenCapture')]]);
        expect(noticesOf(answered)).toStrictEqual([
            `${remote}: one thing is left to you: in System Settings, Privacy & Security, Screen & System Audio Recording, turn on Jump Desktop Connect, so it can see the screen. It is open on that Mac. macOS does not tell Spwn whether you allowed it`,
            `Also in System Settings, Privacy & Security, Device Control and Data Access, turn on Jump Desktop Connect, so it can control the other apps. \`spwn plugins allow ${remote} --on dev --permission accessibility\` opens it`,
            `Also in System Settings, Privacy & Security, Remote Desktop, turn on Jump Desktop Connect, so it can show the screen with no one at it. \`spwn plugins allow ${remote} --on dev --permission remote-desktop\` opens it`,
        ]);
    });

    test('an install on a Mac whose System Settings does not open still succeeds, and says how to open it', async () => {
        // Given - a Mac with no one logged in at its screen
        const dev = mac();
        dev.held.add('no-screen');

        // When - a command that drives the desktop is installed
        const [exit, answered] = await dev.command(
            'plugins',
            'install',
            '--on',
            'dev',
            command,
            '--confirm',
            command,
        );

        // Then - the place is said with the command that opens it, for the app that runs the command
        expect([exit, noticesOf(answered)]).toStrictEqual([
            0,
            [
                `${command}: one thing is left to you: in System Settings, Privacy & Security, Device Control and Data Access, turn on the app that runs agent-desktop, such as your terminal, so it can control the other apps. \`spwn plugins allow ${command} --on dev --permission accessibility\` opens it. macOS does not tell Spwn whether you allowed it`,
            ],
        ]);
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
        ['26.1', 'Accessibility'],
        ['27.0', 'Device Control and Data Access'],
        ['27.3', 'System & App Protection Override'],
    ])('on macOS %s the list is named %s', async (version, name) => {
        // Given - a Mac at that version
        const dev = mac(version);

        // When - its owner asks for the place
        const [exit, answered] = await dev.command('plugins', 'allow', '--on', 'dev', command);

        // Then - the page is open, and the list is said by its name there
        expect([exit, opened(dev)]).toStrictEqual([0, [page('Privacy_Accessibility')]]);
        expect(answered).toContain(`Privacy & Security, ${name}, turn on`);
    });

    test('a Mac whose version is not known gets the page above the lists, and no guessed name', async () => {
        // Given - a Mac never read
        const dev = mac('');

        // When - its owner asks for the place
        const [, answered] = await dev.command('plugins', 'allow', '--on', 'dev', command);

        // Then - the page is the one of Privacy & Security
        expect(opened(dev)).toStrictEqual([
            '/usr/bin/open x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension',
        ]);
        expect(answered).toContain('Privacy & Security, turn on');
    });

    test.each([
        ['a plugin that needs nothing', ['@spwn/zed'], 'plugins.no-permission: @spwn/zed on dev'],
        [
            'a permission the plugin does not name',
            [command, '--permission', 'screen-recording'],
            `plugins.no-permission: ${command}: screen-recording; it needs accessibility`,
        ],
    ])('%s opens nothing', async (_what, words, refusal) => {
        // Given - a Mac
        const dev = mac();

        // When - its place is asked for
        const [exit, , refused] = await dev.command('plugins', 'allow', '--on', 'dev', ...words);

        // Then - refused by name
        expect([exit, refused, opened(dev)]).toStrictEqual([2, refusal, []]);
    });

    test('a place that does not open is a failure that says where to go', async () => {
        // Given - a Mac with no one logged in at its screen
        const dev = mac();
        dev.held.add('no-screen');

        // When - its owner asks for the place
        const [exit, , refused] = await dev.command('plugins', 'allow', '--on', 'dev', command);

        // Then - the words name the list and the app
        expect([exit, refused]).toStrictEqual([
            1,
            'plugins.place-unopened: in System Settings, Privacy & Security, Device Control and Data Access, turn on the app that runs agent-desktop, such as your terminal, so it can control the other apps',
        ]);
    });
});
