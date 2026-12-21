import { settled } from '@spwn/test/double';

import { background } from '../../../../../kernel/confirmation/context.ts';
import { bench, installing, recordOf, removal, simulates } from '../__setup__/bench.ts';

const context = background();

describe('recovery', () => {
    afterEach(settled);

    test('a permanent delete failure cannot expose the owner’s subsequent install', async () => {
        // Given - removal succeeds but forgetting the row always fails
        const { dev, root, shelf } = bench();
        const [first] = await dev.command(...installing('tool'));
        simulates(dev, 'tool');
        const forget = shelf.delete.bind(shelf);
        shelf.delete = async () => {
            await Promise.reject(new Error('disk full'));
        };
        const [removed] = await dev.command(...removal('tool'));
        shelf.delete = forget;

        // When - the owner brings the name back
        root.hold('tool', true);
        const [again] = await dev.command(...removal('tool'));

        // Then - publication failure left no usable removal right
        expect([first, removed, again, root.held.get('tool')]).toStrictEqual([0, 1, 1, true]);
    });

    test('a move cannot lose a shared addition that removal had to leave in place', async () => {
        // Given - two plugins need one live package
        const { dev, root, shelf } = bench();
        root.library.set('other', root.library.get('tool') ?? '');
        const [first] = await dev.command(...installing('tool'));
        const [second] = await dev.command(...installing('other'));

        // When - moving the original plugin to the same manager
        const [moved] = await dev.command('plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt');
        const record = await recordOf(shelf, context, 'tool');

        // Then - the original plugin keeps its trace
        expect([first, second, moved, record?.added]).toStrictEqual([0, 0, 0, ['tool']]);
    });

    test('a later step displacing a previously settled requirement fails the whole install', async () => {
        // Given - the first plugin is already complete
        const { dev, root, shelf } = bench();
        const [first] = await dev.command(...installing('tool'));
        const hold = root.hold.bind(root);
        root.hold = (name, value) => {
            hold(name, value);
            if (name === 'plain') {
                hold('tool', false);
            }
        };

        // When - the next package displaces its neighbour
        const [exit] = await dev.command(...installing('tool', 'plain'));
        const record = await recordOf(shelf, context, 'tool');

        // Then - the earlier requirement still counts at settlement
        expect([first, exit, record?.begun]).toStrictEqual([0, 1, true]);
    });

    test('an unreadable removal cannot authorize taking the owner’s subsequent install', async () => {
        // Given - the final read after a successful removal fails once
        const { dev, root } = bench();
        const [first] = await dev.command(...installing('tool'));
        simulates(dev, 'tool');
        const { run } = dev;
        let lost = false;
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) => {
                if (!lost && args[1] === 'dpkg-query' && root.held.get('tool') === false) {
                    lost = true;
                    throw new Error('lost');
                }
                return await run(...args);
            },
        });
        const [removed] = await dev.command(...removal('tool'));

        // When - the owner supplies the same name before removal is retried
        root.hold('tool', true);
        const [again] = await dev.command(...removal('tool'));

        // Then - the old record cannot confer ownership of the new package
        expect([first, removed, again, root.held.get('tool')]).toStrictEqual([0, 1, 1, true]);
    });

    test('a persistent shelf outage cannot turn staged names into permission', async () => {
        // Given - the packages land but no settlement can be published
        const { dev, shelf, root } = bench();
        let writes = 0;
        shelf.putting = () => {
            writes += 1;
            if (writes > 1) {
                throw new Error('disk full');
            }
        };
        const [first] = await dev.command(...installing('tool'));
        expect(first).toBe(1);
        const earlier = await recordOf(shelf, context, 'tool');
        shelf.putting = undefined;
        simulates(dev, 'tool');

        // Then - a later removal refuses until the uncertainty is resolved
        expect([earlier?.added, earlier?.pending, earlier?.begun]).toStrictEqual([
            [],
            ['tool'],
            true,
        ]);
        const [removed] = await dev.command(...removal('tool'));
        expect(removed).not.toBe(0);
        expect(root.held.get('tool')).toBe(true);
        const after = await recordOf(shelf, context, 'tool');
        expect(after).toStrictEqual(earlier);
    });

    test('a settled install still checks for a missing requirement', async () => {
        // Given - the machine loses one package after successful installation
        const { dev, root } = bench();
        const [first] = await dev.command(...installing('tool'));
        expect(first).toBe(0);
        root.hold('tool', false);
        root.ran.splice(0);

        // Then - the next request must repair it before reporting success
        const [again] = await dev.command(...installing('tool'));
        expect(again).toBe(0);
        expect(root.ran).toStrictEqual(['apt-get update -qq', 'apt-get install -y -qq tool=1.0']);
        expect(root.held.get('tool')).toBe(true);
    });

    test('a same-manager move keeps Spwn’s origin through residual configuration', async () => {
        // Given - APT removes a package but leaves its configuration for the reinstall
        const { dev, root, shelf } = bench();
        const [first] = await dev.command(...installing('tool'));
        expect(first).toBe(0);
        simulates(dev, 'tool');
        const hold = root.hold.bind(root);
        root.hold = (name, value) => {
            if (name === 'tool' && !value) {
                root.dpkg(name, 'deinstall ok config-files');
            } else {
                hold(name, value);
            }
        };

        // Then - moving to APT again retains the right to remove the repaired package
        const [moved] = await dev.command('plugins', 'move', '--on', 'dev', 'tool', '--to', 'apt');
        expect(moved).toBe(0);
        const record = await recordOf(shelf, context, 'tool');
        expect(record?.added).toStrictEqual(['tool']);
        const [removed] = await dev.command(...removal('tool'));
        expect(removed).toBe(0);
        expect(root.held.get('tool')).toBe(false);
    });

    test('a failed attempt cannot grant a new right when the final inventory is also unreadable', async () => {
        // Given - the command fails without installing and the link drops before the next inventory
        const { dev, root, shelf } = bench();
        const { run } = dev;
        let lost = false;
        root.fails = 'apt-get install -y -qq tool=1.0';
        root.failing = () => {
            lost = true;
        };
        Object.defineProperty(dev, 'run', {
            value: async (...args: Parameters<typeof run>) =>
                lost && args[1] === 'dpkg-query' ? { exit: 2, output: '' } : await run(...args),
        });
        const [first] = await dev.command(...installing('tool'));
        expect(first).not.toBe(0);
        lost = false;
        root.hold('tool', true);
        simulates(dev, 'tool');

        // Then - retain the trace and refuse to remove the package the owner supplied
        const record = await recordOf(shelf, context, 'tool');
        expect(record?.pending).toStrictEqual(['tool']);
        const [removed] = await dev.command(...removal('tool'));
        expect(removed).not.toBe(0);
        expect(root.held.get('tool')).toBe(true);
    });
});
