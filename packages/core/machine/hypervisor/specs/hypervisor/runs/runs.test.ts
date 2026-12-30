import type { Ran } from '../../../../../engine/system/contract/local.ts';
import { hearingOn } from '../../../../../kernel/call/hearing.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import { Runner, words } from '../../../__tests__/environment/runner.adapter.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { HeldInstalls } from '../../../__tests__/hypervisor/installs.adapter.ts';
import { binary, data, guests } from '../../../__tests__/hypervisor/places.ts';
import {
    argsOf,
    hosting,
    none,
    ownTart,
    sealed,
    told,
} from '../../../__tests__/hypervisor/told.ts';
import { tart as composed } from '../../../composition.ts';
import { noInput } from '../../../contract/modes.ts';
import { proved } from '../../../internal/domain/proof.ts';
import { createTart } from '../../../internal/infrastructure/tart/own.ts';

const context = background();

const macSource =
    'ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd';

const devStopped = '[{"Name":"dev","Source":"local","Running":false}]';

async function quiet(act: Promise<unknown>): Promise<void> {
    try {
        await act;
    } catch {
        return;
    }
}

async function message(act: Promise<unknown>): Promise<string> {
    try {
        await act;
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: a `tart` whose run ends at once saying what it is told, and whose dev is listed stopped.
function ending(said: string): (command: { readonly args?: readonly string[] }) => Ran {
    return (command) =>
        command.args?.[0] === 'run'
            ? { errors: said, exit: 1, output: '' }
            : { errors: '', exit: 0, output: devStopped };
}

describe('runs', () => {
    test('testEveryRunOfTartIsToldTheEnginesOwnFolderOfGuests', async () => {
        // Given - a `tart` that lists none and a route that names en0
        const runner = new Runner({
            [binary]: { says: '[]' },
            '/sbin/route': { says: '   route to: default\n  interface: en0\n' },
        });
        const technology = createTart(runner, data, binary, hosting);
        const proof = proved('dev', 1, { read: true });

        // When - every verb of the adapter runs
        await quiet(technology.guests(context));
        await quiet(technology.boot(context, 'dev', []));
        await quiet(technology.bridge(context, 'dev', { onto: 'en0', proof, shares: [] }));
        await quiet(technology.fetch(context, 'image', macSource));
        await quiet(technology.address(context, 'dev', 'behind', 1));
        await quiet(technology.address(context, 'dev', 'bridged', 1));
        await quiet(technology.stop(context, 'dev'));
        await quiet(technology.delete(context, 'dev'));
        await quiet(technology.rename(context, 'dev', 'lab'));
        await quiet(technology.resize(context, 'dev', { cpus: 4, disk: 256, memory: 0 }));
        await quiet(technology.resize(context, 'dev', { cpus: 0, disk: 0, memory: 0 }));
        await quiet(technology.exec(context, 'dev', ['true']));
        await quiet(technology.interface(context));

        // Then - each is run by its absolute path, handed PATH and TART_HOME alone, and every run was made
        const runs = new Set(words(runner.asked()).map((one) => one.join(' ')));
        const env = ['PATH=/usr/bin:/bin:/usr/sbin:/sbin', `TART_HOME=${guests}`];
        expect(
            runner.asked().map((command) => [command.program.startsWith('/'), command.env]),
        ).toStrictEqual(runner.asked().map(() => [true, env]));
        expect(
            [
                `${binary} list --format json`,
                `${binary} run --no-graphics dev`,
                `${binary} run --no-graphics --net-bridged en0 dev`,
                `${binary} ip dev --wait 1`,
                `${binary} ip dev --wait 1 --resolver arp`,
                `${binary} stop --timeout 30 dev`,
                `${binary} delete dev`,
                `${binary} rename dev lab`,
                `${binary} set dev --cpu 4 --disk-size 256`,
                `${binary} exec dev true`,
                `${binary} clone ${macSource} image`,
                `${binary} set image --random-mac`,
                '/sbin/route -n get default',
            ].filter((run) => !runs.has(run)),
        ).toStrictEqual([]);
    });

    test.each([undefined, null, 0, 'false'])(
        'a local guest without an explicit running state cannot be listed as stopped (%j)',
        async (Running) => {
            // Given - the local guest has a missing or non-boolean running flag
            const [technology] = told(() => ({
                errors: '',
                exit: 0,
                output: JSON.stringify([{ Name: 'dev', Source: 'local', Running }]),
            }));

            // When - the host requests its guests
            const reason = await message(technology.guests(context));

            // Then - it learns which part of the listing is ambiguous
            expect(reason).toBe('tart list: unknown local guest state');
        },
    );

    test('testAnImageTartCachedFromARegistryIsNoGuest', async () => {
        // Given - a `tart` that lists an image it cached and a guest
        const [technology] = told(() => ({
            errors: '',
            exit: 0,
            output: '[{"Name":"ghcr.io/cirruslabs/macos-tahoe-base:latest","Source":"OCI","Running":false},{"Name":"dev","Source":"local","Running":true,"Disk":256}]',
        }));

        // When - the guests are listed
        const listed = await technology.guests(context);

        // Then - dev alone, its disk of 256 GB
        expect(listed).toStrictEqual([{ disk: 256, name: 'dev', running: true }]);
    });

    test('testAResizeThatChangesNothingRunsNoTart', async () => {
        // Given - a `tart` that counts its runs
        const [technology, runner] = told(none);

        // When - a resize of nothing is asked
        await technology.resize(context, 'dev', { cpus: 0, disk: 0, memory: 0 });

        // Then - nothing ran
        expect(runner.asked()).toStrictEqual([]);
    });

    test('testARunOfTartThatFailsCarriesWhatItSaid', async () => {
        // Given - a `tart` whose every run fails, saying why
        const said = 'Error: the disk of dev is locked by another process';
        const [technology] = told(() => ({ errors: `${said}\n`, exit: 1, output: '' }));

        // When - the guests are listed, a guest stopped and its address asked
        const messages = [
            await message(technology.guests(context)),
            await message(technology.stop(context, 'dev')),
            await message(technology.address(context, 'dev', 'behind', 1)),
        ];

        // Then - each failure carries what `tart` said
        expect(messages.filter((one) => !one.includes(said))).toStrictEqual([]);
    });

    test('testABootWhoseRunEndsFirstEndsWithTheLinesThatTellWhy', async () => {
        // Given - a `tart` whose run ends at once, saying why, and whose guest never runs
        const said = 'Error: VZErrorDomain Code=1 the virtual machine stopped unexpectedly';
        const [technology] = told(ending(said));

        // When - the guest is booted
        const ended = await message(technology.boot(context, 'dev', []));

        // Then - the boot ends with the run's own lines
        expect(ended).toContain(`tart run: ${said}`);
    });

    test('testARunWritesItsConsoleInTheEnginesFolderAndSharesEachFolderUnderItsTag', async () => {
        // Given - a `tart` whose run ends at once, and a console of the run before in the engine's folder
        const said = 'Error: The virtual machine stopped unexpectedly.';
        const end = ending(`${said}\n`);
        let ran: unknown;
        const [technology] = told((command) => {
            if (command.args?.[0] === 'run') {
                ran = { args: command.args, onto: command.onto };
            }
            return end(command);
        });
        const folder = await disk();
        technology.reads(folder.lay('consoles/dev', 'a line of the run before\n', 0o600).files);

        // When - the guest is booted with two shares, one only read, and its console read after
        const booted = await code(
            technology.boot(context, 'dev', [
                { folder: '/srv/src', readOnly: false, tag: 'spwn-1' },
                { folder: '/srv/refs', readOnly: true, tag: 'spwn-2' },
            ]),
        );
        const console = await technology.console(context, 'dev');

        // Then - the run failed, was handed its console once and told its shares, and the console is emptied then what tart said
        expect([booted === '', ran, console]).toStrictEqual([
            false,
            {
                args: [
                    'run',
                    '--no-graphics',
                    '--serial-path',
                    '/dev/fd/0',
                    '--dir=/srv/src:tag=spwn-1',
                    '--dir=/srv/refs:ro,tag=spwn-2',
                    'dev',
                ],
                onto: `${data}/consoles/dev`,
            },
            { console: '', said: `${said}\n` },
        ]);
    });

    test('testABridgedRunIsHandedItsConsoleAsAnyOther', async () => {
        // Given - a `tart` whose run ends at once, and the engine's folder of data
        const [technology, runner] = told(ending('Error: ended\n'));
        const folder = await disk();
        technology.reads(folder.lay('consoles/dev', '', 0o600).files);
        const proof = proved('dev', 1, { read: true });

        // When - the guest is booted onto the network
        await quiet(technology.bridge(context, 'dev', { onto: 'en0', proof, shares: [] }));

        // Then - its one run was handed the file of its console, and told to open what it was handed
        const runs = runner.asked().filter(({ args }) => args?.[0] === 'run');
        expect(runs.map(({ args, onto }) => ({ args, onto }))).toStrictEqual([
            {
                args: [
                    'run',
                    '--no-graphics',
                    '--serial-path',
                    '/dev/fd/0',
                    '--net-bridged',
                    'en0',
                    'dev',
                ],
                onto: `${data}/consoles/dev`,
            },
        ]);
    });

    test('testARenameCarriesTheConsoleOfTheGuest', async () => {
        // Given - a guest whose last run ended saying why, a console of it, and a `tart` that refuses then renames
        let refuse = false;
        const end = ending('the run of dev ended\n');
        const [technology, runner] = told((command): Ran => {
            if (refuse) {
                return { errors: 'VM "dev" is running\n', exit: 1, output: '' };
            }
            return command.args?.[0] === 'rename'
                ? { errors: '', exit: 0, output: '' }
                : end(command);
        });
        await code(technology.boot(context, 'dev', []));
        const folder = await disk();
        technology.reads(folder.lay('consoles/dev', 'the run of dev\n', 0o600).files);

        // When - a rename `tart` refuses is asked, then one it makes
        refuse = true;
        const refused = await code(technology.rename(context, 'dev', 'build'));
        const kept = await technology.console(context, 'dev');
        refuse = false;
        await technology.rename(context, 'dev', 'build');

        // Then - the refused one moved nothing; the made one ran once and carried the console and what the run said
        expect([
            refused !== '',
            kept.console,
            argsOf(runner).at(-1),
            await technology.console(context, 'build'),
            await technology.console(context, 'dev'),
        ]).toStrictEqual([
            true,
            'the run of dev\n',
            ['rename', 'dev', 'build'],
            { console: 'the run of dev\n', said: 'the run of dev ended\n' },
            { console: '', said: '' },
        ]);
    });

    test.each([
        '',
        'spwn-next',
        '/proof/someone/.local/share/../share/spwn-next',
        '/proof/someone/.local/share/spwn-next/',
        '/proof/someone',
        '/proof/someone/.local/share/another',
        '/proof/someone/.tart',
    ])('testAFolderOfDataThatIsNotTheEnginesOwnIsRefusedBeforeAnyRun: %p', async (folder) => {
        // Given - a computer whose own `tart` is placed and sealed
        const runner = new Runner();
        const { files } = sealed(await disk());
        const installs = new HeldInstalls({ [binary]: ownTart() });

        // When - the hypervisor is composed on a folder of data that is not the engine's own, then on its own
        const refused = await code(
            composed(context, { data: folder, files, hosting, installs, runner }),
        );
        const own = await code(composed(context, { data, files, hosting, installs, runner }));

        // Then - the first is refused and runs nothing, the second is composed
        expect([refused !== '', runner.asked(), own]).toStrictEqual([true, [], '']);
    });

    test('a command handed an input is run with `-i`, the input its own and never a word, and a tart that knows no `-i` is refused', async () => {
        // Given - an input, a tart that answers, and one that knows no such option
        const input = hold('', new TextEncoder().encode('orchid-lantern'));
        const [technology, runner] = told(() => ({ errors: '', exit: 0, output: 'done' }));
        const [older, asked] = told(() => ({
            errors: "Error: Unknown option '-i'\n",
            exit: 64,
            output: '',
        }));

        // When - each runs a command with it
        const ran = await technology.exec(context, 'dev', ['cat'], input);
        const refused = await code(older.exec(context, 'dev', ['cat'], input));

        // Then - handed beside its words, and refused once, never run again without it
        const [command] = runner.asked();
        expect([ran.output, command?.args, command?.input]).toStrictEqual([
            'done',
            ['exec', '-i', 'dev', 'cat'],
            input,
        ]);
        expect([refused, asked.asked().length]).toStrictEqual([noInput.code, 1]);
    });

    test('a command heard and held keeps its input open from one empty line, and one only heard has none', async () => {
        // Given - what hears a command, holding its input or not
        const [technology, runner] = told(() => ({ errors: '', exit: 0, output: 'done' }));
        const hearing = { hear: () => undefined, spent: () => undefined, within: 1000 };

        // When - each runs
        await technology.exec(hearingOn(context, { ...hearing, holds: true }), 'dev', ['cat']);
        await technology.exec(hearingOn(context, hearing), 'dev', ['cat']);

        // Then - the first is told one empty line, and whatever it says never ends its input
        const [held, heard] = runner.asked();
        expect([held?.args, heard?.args, heard?.talk]).toStrictEqual([
            ['exec', '-i', 'dev', 'cat'],
            ['exec', 'dev', 'cat'],
            undefined,
        ]);
        expect(new TextDecoder().decode(held?.talk?.first)).toBe('\n');
        expect(held?.talk?.next(new Uint8Array(1))).toStrictEqual(new Uint8Array());
    });
});
