import { packageData } from '@spwn/test/data';
import { grounds, settled } from '@spwn/test/double';

import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { code } from '../../../__tests__/environment/contract.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { Model } from '../../../__tests__/hypervisor/model.adapter.ts';
import { binary, configured, data } from '../../../__tests__/hypervisor/places.ts';
import { argsOf, hosting, listing, none, told } from '../../../__tests__/hypervisor/told.ts';
import { taken } from '../../../contract/modes.ts';
import { createTart } from '../../../internal/infrastructure/tart/own.ts';
import type { Tart } from '../../../internal/infrastructure/tart/tart.ts';

const context = background();

const source =
    'ghcr.io/cirruslabs/ubuntu@sha256:5a6dcb63b71e7120ac2a08733377083232bb8cd3cc1b20e47c518b56f0f17f1f';
const macSource =
    'ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd';

const devListed = '[{"Name":"dev","Source":"local","Running":false,"Disk":50}]';

// value: the hardware address a guest's configuration holds, empty when it holds none.
function address(config: string): string {
    return /"macAddress"\s*:\s*"(?<mac>[^"]*)"/u.exec(config)?.groups?.mac ?? '';
}

async function reading(technology: Tart, name: string, os: string): Promise<void> {
    const folder = await disk();
    technology.reads(folder.lay(configured(name), `{"os":"${os}"}`, 0o600).files);
}

async function made(technology: Tart, verb: 'create' | 'fetch'): Promise<unknown> {
    try {
        return await (verb === 'create'
            ? technology.create(context, 'dev', 'base')
            : technology.fetch(context, 'dev', source));
    } catch {
        return 'failed';
    }
}

// value: how a clone of the case fails: by its exit, by its run said past its bound, or onto a guest there before.
function failing(clone: 'exists' | 'exits' | 'floods'): Ran {
    if (clone === 'exits') {
        return { errors: 'Error: pruning the cache failed\n', exit: 1, output: '' };
    }
    if (clone === 'floods') {
        return { errors: '', exit: 0, output: 'x'.repeat(2 * 1024 * 1024) };
    }
    return {
        errors: 'Error: VM "dev" already exists, use --overwrite to replace it\n',
        exit: 1,
        output: '',
    };
}

describe('clone', () => {
    afterEach(settled);

    test('testAnImageIsFetchedByTartCloneOfItsDigest', async () => {
        // Given - a `tart` that lists none, and the configuration `tart` writes for the guest
        const [technology, runner] = told(none);
        await reading(technology, 'macos', 'darwin');

        // When - an image is fetched by its tag, then by its digest
        const byTag = await code(
            technology.fetch(context, 'macos', 'ghcr.io/cirruslabs/macos-tahoe-base:latest'),
        );
        const ranByTag = argsOf(runner);
        const fetched = await technology.fetch(context, 'macos', macSource);

        // Then - the tag is refused and runs nothing; the digest is one clone, a guest running macOS
        expect([byTag !== '', ranByTag, fetched, argsOf(runner)]).toStrictEqual([
            true,
            [],
            { system: 'macos' },
            [listing, ['clone', macSource, 'macos'], ['set', 'macos', '--random-mac']],
        ]);
    });

    test.each([
        { refused: false, verb: 'create' },
        { refused: true, verb: 'create' },
        { refused: false, verb: 'fetch' },
        { refused: true, verb: 'fetch' },
    ] as const)(
        'testEveryCloneIsGivenAHardwareAddressOfItsOwnBeforeItCanBoot: %o',
        async ({ refused, verb }) => {
            // Given - a `tart` whose `set` refuses or not, and the configuration it writes for dev
            const [technology, runner] = told((command) =>
                refused && command.args?.[0] === 'set'
                    ? { errors: 'Error: the configuration of dev is locked\n', exit: 1, output: '' }
                    : none(command),
            );
            await reading(technology, 'dev', 'linux');

            // When - dev is made, from a guest of the folder or from a registry
            const said = await made(technology, verb);

            // Then - it is cloned and given an address of its own; one whose address was refused is deleted and fails
            expect([said, argsOf(runner)]).toStrictEqual([
                refused ? 'failed' : { system: 'linux' },
                [
                    listing,
                    ['clone', verb === 'create' ? 'base' : source, 'dev'],
                    ['set', 'dev', '--random-mac'],
                    ...(refused ? [['delete', 'dev']] : []),
                ],
            ]);
        },
    );

    test('testAGuestIsMadeOnTheModelOfTart', async () => {
        // Given - the double of `tart` laid with two guests, and the configuration it writes for dev
        const ground = grounds(packageData())['tart/two'] ?? {};
        const model = new Model(ground);
        const technology = createTart(model.runner, data, binary, hosting);
        await reading(technology, 'dev', 'linux');

        // When - dev is made from alpha, and a twin of it is cloned alone on another double
        const linux = await technology.create(context, 'dev', 'alpha');
        const alone = new Model(ground);
        alone.machine.run({ argv: ['tart', 'clone', 'alpha', 'dev'] });
        const mine = address(model.config('dev'));
        const first = Number.parseInt(mine.slice(0, 2), 16);

        // Then - dev runs Linux, every run answered, its address neither alpha's nor the clone's, local and one host's
        expect([
            linux,
            model.findings,
            mine === '',
            mine === address(model.config('alpha')),
            mine === address(alone.config('dev')),
            first % 2,
            Math.trunc(first / 2) % 2,
        ]).toStrictEqual([{ system: 'linux' }, [], false, false, false, 0, 1]);
    });

    test.each([
        { clone: 'exits', deleted: true, verb: 'create', wasTaken: false },
        { clone: 'exits', deleted: true, verb: 'fetch', wasTaken: false },
        { clone: 'floods', deleted: true, verb: 'create', wasTaken: false },
        { clone: 'floods', deleted: true, verb: 'fetch', wasTaken: false },
        { clone: 'exists', deleted: false, verb: 'create', wasTaken: true },
        { clone: 'exists', deleted: false, verb: 'fetch', wasTaken: true },
    ] as const)('testAFailedCloneLeavesNoGuestOfItsMaking: %o', async (row) => {
        // Given - a `tart` whose clone fails as the row says, and the guests it lists before and after
        let cloned = false;
        const acted: string[][] = [];
        const [technology] = told((command: Command): Ran => {
            const args = command.args ?? [];
            if (args[0] === 'list') {
                const before = row.wasTaken ? devListed : '[]';
                return { errors: '', exit: 0, output: cloned ? devListed : before };
            }
            if (args[0] === 'clone') {
                cloned = true;
                return failing(row.clone);
            }
            acted.push([...args]);
            return { errors: '', exit: 0, output: '' };
        });

        // When - dev is made
        const said =
            row.verb === 'create'
                ? await code(technology.create(context, 'dev', 'base'))
                : await code(technology.fetch(context, 'dev', source));

        // Then - it failed, taken only over a guest there before, and only a guest of its making is deleted
        expect([said !== '', said === taken.code, acted, row.wasTaken && cloned]).toStrictEqual([
            true,
            row.wasTaken,
            row.deleted ? [['delete', 'dev']] : [],
            false,
        ]);
    });

    test.each([true, false])(
        'a fetch of an image that is cancelled is followed by one list of the guests, before which `tart` takes back what it had fetched, and one that fails by itself is not: cancelled %s',
        async (cancelled) => {
            // Given - a `tart` whose clone is cancelled, or fails by itself, while it runs
            const [asked, cancel] = withCancel(context);
            const [technology, runner] = told((command) => {
                if (command.args?.[0] !== 'clone') {
                    return none(command);
                }
                if (cancelled) {
                    cancel();
                }
                return failing('exits');
            });
            await reading(technology, 'macos', 'darwin');

            // When - an image is fetched
            const said = await code(technology.fetch(asked, 'macos', macSource, 'image'));

            // Then - it failed, no guest was deleted, and the guests were listed once more after a cancel alone
            const [before, clone, ...after] = argsOf(runner);
            expect([said !== '', before, clone?.[0], after]).toStrictEqual([
                true,
                listing,
                'clone',
                cancelled ? [listing] : [],
            ]);
        },
    );
});
