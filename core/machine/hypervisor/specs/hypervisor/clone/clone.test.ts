import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { taken } from '../../../contract/modes.ts';
import type { Tart } from '../../../internal/infrastructure/tart/tart.ts';
import { code } from '../../__setup__/contract.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { land, stageOf } from '../__setup__/landing.adapter.ts';
import { argsOf, listing, none, told } from '../__setup__/told.ts';

const context = background();

const source =
    'ghcr.io/cirruslabs/ubuntu@sha256:5a6dcb63b71e7120ac2a08733377083232bb8cd3cc1b20e47c518b56f0f17f1f';
const macSource =
    'ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd';

const devListed = '[{"Name":"dev","Source":"local","Running":false,"Disk":50}]';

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
    test('testAnImageIsFetchedByTartCloneOfItsDigest', async () => {
        // Given - a `tart` that lists none, and the configuration `tart` writes for the guest
        const folder = await disk();
        const [technology, runner] = told((command) => {
            land(folder, command, '{"os":"darwin"}');
            return none(command);
        });
        technology.reads(folder.files);

        // When - an image is fetched by its tag, then by its digest
        const byTag = await code(
            technology.fetch(context, 'macos', 'ghcr.io/cirruslabs/macos-tahoe-base:latest'),
        );
        const ranByTag = argsOf(runner);
        const fetched = await technology.fetch(context, 'macos', macSource);
        const stage = stageOf(argsOf(runner));

        // Then - the tag is refused and runs nothing; the digest is one clone, a guest running macOS
        expect([byTag !== '', ranByTag, fetched, argsOf(runner)]).toStrictEqual([
            true,
            [],
            { system: 'macos', identity: await technology.identity(context, 'macos') },
            [
                listing,
                ['clone', macSource, stage],
                ['set', stage, '--random-mac'],
                ['rename', stage, 'macos'],
            ],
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
            const folder = await disk();
            const [technology, runner] = told((command) => {
                land(folder, command);
                return refused && command.args?.[0] === 'set'
                    ? { errors: 'Error: the configuration of dev is locked\n', exit: 1, output: '' }
                    : none(command);
            });
            technology.reads(folder.files);

            // When - dev is made, from a guest of the folder or from a registry
            const said = await made(technology, verb);
            const stage = stageOf(argsOf(runner));

            // Then - it is cloned and given an address of its own; one whose address was refused is deleted and fails
            expect([said, argsOf(runner)]).toStrictEqual([
                refused
                    ? 'failed'
                    : { system: 'linux', identity: await technology.identity(context, 'dev') },
                [
                    listing,
                    ['clone', verb === 'create' ? 'base' : source, stage],
                    ['set', stage, '--random-mac'],
                    refused ? ['delete', stage] : ['rename', stage, 'dev'],
                ],
            ]);
        },
    );

    test.each([
        { clone: 'exits', verb: 'create', wasTaken: false },
        { clone: 'exits', verb: 'fetch', wasTaken: false },
        { clone: 'floods', verb: 'create', wasTaken: false },
        { clone: 'floods', verb: 'fetch', wasTaken: false },
        { clone: 'exists', verb: 'create', wasTaken: true },
        { clone: 'exists', verb: 'fetch', wasTaken: true },
    ] as const)('testAFailedCloneCannotAuthorizeDeletionByName: %o', async (row) => {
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

        // Then - a failed clone gives no authority to delete anything, even a guest the next list shows
        expect([said !== '', said === taken.code, acted, row.wasTaken && cloned]).toStrictEqual([
            true,
            row.wasTaken,
            [],
            false,
        ]);
    });
});
