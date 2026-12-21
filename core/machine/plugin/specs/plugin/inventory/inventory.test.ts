import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    aMac,
    bench,
    installing,
    parsed,
    recordOf,
    removal,
    simulates,
} from '../__setup__/bench.ts';
import type { Bench } from '../__setup__/bench.ts';

const context = background();
const data = 'apt-get install -y -qq tool-data=1.0';

async function interrupted(): Promise<Bench> {
    const made = bench();
    made.root.hold('tool-data', false);
    made.root.fails = data;
    const [exit] = await made.dev.command(...installing('tool'));
    expect(exit).toBe(1);
    made.root.fails = '';
    made.root.ran.splice(0);
    return made;
}

function both({ dev }: Bench): void {
    dev.answer(
        'Remv tool [1.0]\nRemv tool-data [1.0]\n',
        0,
        'apt-get',
        '-s',
        'remove',
        'tool',
        'tool-data',
    );
}

describe('inventory', () => {
    afterEach(settled);

    test.each(['exit 2', 'exit 1', 'throw', 'malformed'])(
        'a retry cannot claim git after %s',
        async (failure) => {
            // Given - only tool landed and the next inventory read fails until authorization
            const made = await interrupted();
            const { dev, root, shelf } = made;
            const before = await shelf.rows(context);
            const { run } = dev;
            let broken = true;
            Object.defineProperty(dev, 'run', {
                value: async (...args: Parameters<typeof run>) => {
                    if (
                        broken &&
                        args[1] === 'dpkg-query' &&
                        (args.length === 4 || args.at(-1) === 'git')
                    ) {
                        if (failure === 'throw') {
                            throw new Error('lost connection');
                        }
                        return {
                            exit: failure === 'exit 2' ? 2 : failure === 'exit 1' ? 1 : 0,
                            output: 'broken',
                        };
                    }
                    return await run(...args);
                },
            });
            root.authorizing = () => {
                broken = false;
            };

            // When - the owner asks for another attempt, then supplies a readable inventory
            const [refused] = await dev.command(...installing('tool'));
            const during = [root.ran.splice(0), await shelf.rows(context), root.asked.length];
            broken = false;
            const [installed] = await dev.command(...installing('tool'));
            both(made);
            const [removed] = await dev.command(...removal('tool'));

            // Then - the failed read changed nothing and the healthy retry never removed git
            expect(refused).not.toBe(0);
            expect(during).toStrictEqual([[], before, 1]);
            expect([installed, removed, root.ran.at(-1), root.held.get('git')]).toStrictEqual([
                0,
                0,
                'apt-get remove -y -qq tool tool-data',
                true,
            ]);
        },
    );

    test('a failed cask listing cannot confer ownership', async () => {
        // Given - brew cannot list existing casks
        const [mac, shelf] = aMac(undefined);
        mac.answer('', 2, 'brew', 'list', '--cask');

        // When - Zed is requested
        const [exit] = await mac.command(
            'plugins',
            'install',
            '--on',
            'mac',
            'zed',
            '--confirm',
            'zed',
        );

        // Then - no package or record is written
        expect(exit).not.toBe(0);
        const rows = await shelf.rows(context);
        expect([rows.size, mac.ran.filter((line) => line.includes('brew install'))]).toStrictEqual([
            0,
            [],
        ]);
    });

    test('a package appearing during authorization invalidates the plan', async () => {
        // Given - the package was absent until the prompt
        const { dev, root, shelf } = bench();
        root.authorizing = () => {
            root.hold('tool', true);
        };

        // When - authorization returns
        const [exit] = await dev.command(...installing('tool'));

        // Then - the stale claim never reaches the shelf or the installer
        expect(exit).not.toBe(0);
        const rows = await shelf.rows(context);
        expect([rows.size, root.ran, root.ended]).toStrictEqual([0, ['apt-get update -qq'], 1]);
    });

    test('an unreadable settlement leaves the started record begun and retryable', async () => {
        // Given - the inventory is lost after the first step
        const { dev, root, shelf } = bench();
        const { run } = dev;
        let broken = true;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) =>
                broken && args[1] === 'dpkg-query' && root.first !== undefined
                    ? { exit: 2, output: '' }
                    : await run(...args),
        });

        // When - the manager succeeds but settlement fails
        const [exit] = await dev.command(...installing('tool'));
        const kept = await shelf.rows(context);
        broken = false;
        const [again] = await dev.command(...installing('tool'));

        // Then - settlement kept the evidence until a verified install
        expect(exit).not.toBe(0);
        const before = parsed(root.first?.get('tool on dev'));
        expect([before?.added, before?.pending]).toStrictEqual([[], ['tool']]);
        if (before === undefined) {
            throw new Error('missing install record');
        }
        const { pending, ...started } = before;
        expect(pending).toStrictEqual(['tool']);
        expect(parsed(kept.get('tool on dev'))).toStrictEqual({
            ...started,
            added: ['tool'],
            begun: true,
        });
        const record = await recordOf(shelf, context, 'tool');
        expect([again, record?.added]).toStrictEqual([0, ['tool']]);
    });

    test('an unstarted step cannot claim a package the owner supplied during failure', async () => {
        // Given - the owner supplies the second package while the first fails
        const { dev, root, shelf } = bench();
        root.hold('tool-data', false);
        root.fails = 'apt-get install -y -qq tool=1.0';
        root.failing = () => {
            root.hold('tool-data', true);
        };

        // When - the installation stops before tool-data
        await dev.command(...installing('tool'));
        const partial = await recordOf(shelf, context, 'tool');

        // Then - the unstarted step confers no ownership
        expect([partial?.begun, partial?.added]).toStrictEqual([true, []]);
    });

    test('a package supplied during an earlier successful step stays the owner’s', async () => {
        // Given - the owner supplies the second package while the first is being installed
        const made = bench();
        const { dev, root, shelf } = made;
        root.hold('tool-data', false);
        const hold = root.hold.bind(root);
        Object.defineProperty(root, 'hold', {
            value: (name: string, value: boolean) => {
                hold(name, value);
                if (name === 'tool' && value) {
                    hold('tool-data', true);
                }
            },
        });

        // When - the plan reaches that package and the owner then removes the plugin
        const [exit] = await dev.command(...installing('tool'));
        const after = await recordOf(shelf, context, 'tool');
        simulates(dev, 'tool');
        both(made);
        const [removed] = await dev.command(...removal('tool'));

        // Then - refuse the stale step and take back only the first addition
        expect([exit, after?.added, removed, root.held.get('tool-data')]).toStrictEqual([
            2,
            ['tool'],
            0,
            true,
        ]);
        expect(root.ran).not.toContain(data);
    });

    test('a lost connection after removal cannot discard the record', async () => {
        // Given - the inventory is readable until removal runs
        const { dev, root, shelf } = await interrupted();
        simulates(dev, 'tool');
        const before = await shelf.rows(context);
        const { run } = dev;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                if (args[1] === 'dpkg-query' && root.ran.includes('apt-get remove -y -qq tool')) {
                    throw new Error('lost connection');
                }
                return await run(...args);
            },
        });

        // When - removal succeeds but the inventory is lost
        const [exit] = await dev.command(...removal('tool'));

        // Then - every earlier field survives, with permission suspended for the attempted removal
        const current = await recordOf(shelf, context, 'tool');
        const prior = parsed(before.get('tool on dev'));
        if (prior === undefined) {
            throw new Error('missing install record');
        }
        expect([exit, root.held.get('tool'), current]).toStrictEqual([
            1,
            false,
            { ...prior, begun: true, pending: ['tool'] },
        ]);
    });

    test('a failed removal leaves a partial install unfinished', async () => {
        // Given - only tool landed and its removal fails
        const { dev, root, shelf } = await interrupted();
        simulates(dev, 'tool');
        root.fails = 'apt-get remove -y -qq tool';
        const [failed] = await dev.command(...removal('tool'));
        const partial = await recordOf(shelf, context, 'tool');

        // When - the original plugin is requested again
        root.ran.splice(0);
        const [again] = await dev.command(...installing('tool'));

        // Then - only the missing package runs
        expect([failed, partial?.begun, again, root.ran, root.held.get('tool-data')]).toStrictEqual(
            [1, true, 0, ['apt-get update -qq', data], true],
        );
    });

    test.each([true, false])(
        'repair through removal keeps the original owner (pre-existing %s)',
        async (held) => {
            // Given - the same half configured state can have two different origins
            const made = bench();
            const { dev, root, shelf } = made;
            root.dpkg('tool-data', held ? 'install ok unpacked' : '');
            root.fails = data;
            root.failing = () => {
                root.dpkg('tool-data', 'install ok half-configured');
            };
            const [failed] = await dev.command(...installing('tool'));
            const partial = await recordOf(shelf, context, 'tool');

            // When - repair succeeds and the plugin is taken back
            root.fails = '';
            root.ran.splice(0);
            const [again] = await dev.command(...installing('tool'));
            simulates(dev, 'tool');
            both(made);
            const [removed] = await dev.command(...removal('tool'));

            // Then - only the new packages leave
            const owned = held ? ['tool'] : ['tool', 'tool-data'];
            expect([failed, partial?.begun, partial?.added, again, removed]).toStrictEqual([
                1,
                true,
                owned,
                0,
                0,
            ]);
            expect(root.ran).toStrictEqual([
                'apt-get update -qq',
                data,
                `apt-get remove -y -qq ${owned.join(' ')}`,
            ]);
            expect([root.held.get('tool-data'), root.held.get('git')]).toStrictEqual([held, true]);
        },
    );

    test('a first unpack of the only package is enough to keep ownership', async () => {
        // Given - a single package failed after unpacking
        const { dev, root, shelf } = bench();
        root.library.set(
            'tool',
            (root.library.get('tool') ?? '').replace('tool, tool-data, git', 'tool'),
        );
        root.fails = 'apt-get install -y -qq tool=1.0';
        root.failing = () => {
            root.dpkg('tool', 'install ok unpacked');
        };
        await dev.command(...installing('tool'));
        const partial = await recordOf(shelf, context, 'tool');

        // When - the package is repaired and then removed
        root.fails = '';
        const [again] = await dev.command(...installing('tool'));
        simulates(dev, 'tool');
        const [removed] = await dev.command(...removal('tool'));

        // Then - it stayed retryable and removable
        expect([
            partial?.begun,
            partial?.added,
            again,
            removed,
            root.held.get('tool'),
        ]).toStrictEqual([true, ['tool'], 0, 0, false]);
    });

    test('a displaced owner package stays protected when a retry repairs it', async () => {
        // Given - the owner has tool-data, then the manager loses it during setup
        const { dev, root, shelf } = bench();
        root.fails = data;
        root.failing = () => {
            root.hold('tool-data', false);
        };
        await dev.command(...installing('tool'));
        root.fails = '';

        // When - a retry reinstalls it and removal is requested
        await dev.command(...installing('tool'));
        const repaired = await recordOf(shelf, context, 'tool');
        simulates(dev, 'tool');
        const [exit] = await dev.command(...removal('tool'));

        // Then - it never became an addition
        expect([repaired?.added, exit, root.held.get('tool-data')]).toStrictEqual([
            ['tool'],
            0,
            true,
        ]);
    });

    test('a removal interrupted after one package can be repaired and reversed', async () => {
        // Given - Spwn added both packages but removal reached only one
        const made = bench();
        const { dev, root, shelf } = made;
        root.hold('tool-data', false);
        await dev.command(...installing('tool'));
        both(made);
        root.fails = 'apt-get remove -y -qq tool tool-data';
        root.failing = () => {
            root.hold('tool-data', false);
        };
        const [failed] = await dev.command(...removal('tool'));
        root.fails = '';
        root.ran.splice(0);

        // When - the owner reinstalls and removes the same source
        const [retry] = await dev.command(...installing('tool'));
        const repaired = await recordOf(shelf, context, 'tool');
        const [removed] = await dev.command(...removal('tool'));

        // Then - the lost addition was retried and both could be removed
        expect([failed, retry, repaired?.added, removed]).toStrictEqual([
            1,
            0,
            ['tool', 'tool-data'],
            0,
        ]);
        expect(root.ran).toStrictEqual([
            'apt-get update -qq',
            data,
            'apt-get remove -y -qq tool tool-data',
        ]);
    });
});
