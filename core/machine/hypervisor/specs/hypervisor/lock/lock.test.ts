import type { Command, Ran } from '../../../../../engine/system/contract/local.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { taken } from '../../../contract/modes.ts';
import { code } from '../../__setup__/contract.ts';
import { disk } from '../__setup__/disk.adapter.ts';
import { land } from '../__setup__/landing.adapter.ts';
import { argsOf, told } from '../__setup__/told.ts';

const context = background();
const done: Ran = { errors: '', exit: 0, output: '' };

// value: a folder of `tart` that may hold one guest, `dev`: a first clone waits for its gate before its guest is in
// place, and any later clone waits for that guest then fails, as a registry that does not answer does.
class OneGuest {
    there = false;
    clones = 0;
    deletes = 0;
    readonly gate = Promise.withResolvers<undefined>();
    readonly #placed = Promise.withResolvers<undefined>();

    async answer(command: Command): Promise<Ran> {
        const verb = command.args?.[0];
        if (verb === 'list') {
            const listed = '[{"Name":"dev","Source":"local","Running":false,"Disk":50}]';
            return { errors: '', exit: 0, output: this.there ? listed : '[]' };
        }
        if (verb === 'delete') {
            this.deletes += 1;
            this.there = false;
        }
        if (verb !== 'clone') {
            return done;
        }
        this.clones += 1;
        if (this.clones === 1) {
            await this.gate.promise;
            this.there = true;
            this.#placed.resolve(undefined);
            return done;
        }
        await this.#placed.promise;
        return { errors: 'Error: the registry did not answer\n', exit: 1, output: '' };
    }
}

// value: every pending step of the proof let go first, so what waits on the lock is waiting.
async function settled(): Promise<void> {
    for (let turn = 0; turn < 200; turn += 1) {
        await Promise.resolve();
    }
}

async function held(folder: OneGuest) {
    const place = await disk();
    const pair = told(async (command) => {
        const result = await folder.answer(command);
        if (result.exit === 0) {
            land(place, command);
        }
        return result;
    });
    pair[0].reads(place.files);
    return pair;
}

describe('lock', () => {
    test('testTwoMakesOfOneNameAtOnceKeepTheGuestTheFirstMade', async () => {
        // Given - a folder of `tart` whose first clone waits at its gate
        const folder = new OneGuest();
        const [technology] = await held(folder);

        // When - two makes of dev start at once, and the first is let go once the second waits
        const first = technology.create(context, 'dev', 'base');
        await settled();
        const second = code(technology.create(context, 'dev', 'base'));
        await settled();
        folder.gate.resolve(undefined);
        await first;

        // Then - the first's guest is kept, never deleted, and the second is refused as the name taken
        expect([folder.there, folder.deletes, folder.clones, await second]).toStrictEqual([
            true,
            0,
            1,
            taken.code,
        ]);
    });

    test('a second make of one name ended while it waits leaves at once, runs nothing, and the lock keeps its order', async () => {
        // Given - a first make of dev held at its gate, a second waiting on the lock, and a third behind it
        const folder = new OneGuest();
        const [technology, runner] = await held(folder);
        const first = technology.create(context, 'dev', 'base');
        await settled();
        const [ended, end] = withCancel(context);
        const second = code(technology.create(ended, 'dev', 'base'));
        await settled();
        const third = code(technology.create(context, 'dev', 'base'));
        await settled();
        const before = argsOf(runner).length;

        // When - the second's context ends while the first still holds the name
        end();
        const left = await second;
        const ranMeanwhile = argsOf(runner).length - before;
        folder.gate.resolve(undefined);
        await first;

        // Then - the second left with a failure and ran nothing; the third waited for the first and found its guest
        expect([left === '', ranMeanwhile, await third, folder.deletes]).toStrictEqual([
            false,
            0,
            taken.code,
            0,
        ]);
    });

    test('a make that fails frees the lock of its name for the next', async () => {
        // Given - a `tart` whose first clone fails, as a make killed midway does, and whose next one succeeds
        let clones = 0;
        const place = await disk();
        const [technology] = told((command) => {
            land(place, command);
            const verb = command.args?.[0];
            if (verb === 'list') {
                return { errors: '', exit: 0, output: '[]' };
            }
            if (verb === 'clone') {
                clones += 1;
                return clones === 1 ? { errors: 'Error: killed\n', exit: 137, output: '' } : done;
            }
            return done;
        });
        technology.reads(place.files);

        // When - a make fails, then another is asked
        const failed = await code(technology.create(context, 'dev', 'base'));
        const made = await technology.create(context, 'dev', 'base');

        // Then - the second took the lock the first let go, and made its guest
        expect([failed === '', made]).toStrictEqual([
            false,
            { system: 'linux', identity: await technology.identity(context, 'dev') },
        ]);
    });
});
