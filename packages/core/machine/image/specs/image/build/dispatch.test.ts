import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { neverStarted } from '../../../../hypervisor/__tests__/environment/runner.adapter.ts';
import { disk } from '../../../../hypervisor/__tests__/hypervisor/disk.adapter.ts';
import { configured } from '../../../../hypervisor/__tests__/hypervisor/places.ts';
import {
    argsOf,
    installedOn,
    none,
    sumName,
} from '../../../../hypervisor/__tests__/hypervisor/told.ts';
import {
    base,
    bookOn,
    Built,
    clock,
    devFile,
    devGuest,
    from,
    read,
} from '../../../__tests__/image/images.ts';
import { nameHeld, occupied } from '../../../contract/modes.ts';
import { Images } from '../../../internal/application/images.ts';
import { fetched } from '../../../internal/domain/image.ts';
import { Images as Store } from '../../../internal/infrastructure/own/store.ts';

function drive(name: string) {
    return `vms/vms/${name}/disk.img`;
}

async function setup(destination: string, fault: string, cancel: () => void) {
    const folder = await disk('spwn-next');
    // value: every disk is born at one instant, as a clone's is at that of the one it was made from.
    Object.assign(folder.files, { fileBorn: async () => await Promise.resolve(20n) });
    const guests = new Map<string, boolean>();
    const built = new Built((name) => guests.get(name) === true);
    const book = bookOn(inProcess());
    let lists = 0;
    function inventory() {
        lists += 1;
        if (fault === 'preflight' && lists === 3) {
            folder.lay(sumName, 'changed', 0o600);
        }
        const all = [...guests].map(([Name, Running]) => ({ Name, Running, Source: 'local' }));
        return { errors: '', exit: 0, output: JSON.stringify(all) };
    }
    function clone(target: string) {
        if (fault === 'unstarted') {
            return neverStarted('tart');
        }
        if (fault === 'collision') {
            return { errors: `VM "${target}" already exists`, exit: 1, output: '' };
        }
        guests.set(target, false);
        folder
            .lay(configured(target), '{"os":"linux"}', 0o600)
            .lay(drive(target), `bytes of ${target}`, 0o600);
        if (target === destination) {
            if (fault === 'exit') {
                return { errors: 'I/O error after writing the disk', exit: 1, output: '' };
            }
            cancel();
        }
        return { errors: '', exit: 0, output: '' };
    }
    const [tart, runner] = await installedOn(folder, folder.files, async (command) => {
        const [verb, name = '', target = ''] = command.args ?? [];
        if (verb === 'list') {
            return inventory();
        }
        if (verb === 'clone') {
            return clone(target);
        }
        if (verb === 'run') {
            guests.set(devGuest, true);
            return await Promise.withResolvers<never>().promise;
        }
        if (verb === 'stop') {
            guests.set(devGuest, false);
        }
        if (verb === 'delete') {
            guests.delete(name);
            rmSync(join(folder.root, 'vms/vms', name), { recursive: true });
        }
        return none(command);
    });
    const opened = fake(tart);
    const files = new Map([[devFile, from(base)]]);
    const images = new Images({
        known: fetched,
        recipes: read(files),
        store: new Store({
            book,
            builds: built.builds(),
            clock,
            open: async () => await Promise.resolve(opened),
        }),
    });
    async function run(context: Context) {
        try {
            await (destination === 'macos'
                ? images.update(context, { image: destination })
                : images.build(context, { machinefile: devFile }));
        } catch (error) {
            const warning = held(error)?.unwrap();
            return {
                cause: warning instanceof Error ? String(warning.cause) : '',
                message: String(error),
            };
        }
        return { cause: '', message: '' };
    }
    async function free() {
        const image = destination === 'macos' ? destination : 'dev';
        await images.delete(background(), { image }).catch(() => undefined);
        return folder.there(drive(destination));
    }
    return { book, built, folder, free, run, runner };
}

describe('dispatch', () => {
    test.each(['macos', devGuest, 'dev'])(
        'a clone tart refused names its possible survivor %s',
        async (name) => {
            // Given - clone writes the destination before a nonzero exit
            const fault = 'exit';
            const [context, cancel] = withCancel(background());
            const { book, built, folder, free, run, runner } = await setup(name, fault, cancel);

            // When - the application reports the failure and the same request is made again
            const first = await run(context);
            const before = folder.holds(drive(name));
            const [, recorded] = await book.get(background(), name === 'macos' ? name : 'dev');
            const marked = built.made.has(devGuest);
            const second = await run(background());
            const after = folder.holds(drive(name));
            const changes = argsOf(runner)
                .filter(([verb]) => verb !== 'list')
                .map(([verb]) => verb);
            const left = await free();
            const reason = 'tart clone: I/O error after writing the disk';

            // Then - the first failure retains the original error and names the actual destination, and images delete never takes a guest no record names
            expect([
                first.message.includes(
                    `Check ${name} manually before trying again. Its guest may remain.`,
                ),
                first.message.includes(reason),
                first.cause.includes(reason),
                new TextDecoder().decode(before.bytes),
                marked,
                recorded,
                second.message.includes(name === 'macos' ? occupied.code : nameHeld.code),
                new TextDecoder().decode(after.bytes),
                changes,
                left,
            ]).toStrictEqual([
                true,
                true,
                true,
                `bytes of ${name}`,
                false,
                false,
                true,
                `bytes of ${name}`,
                name === 'dev' ? ['clone', 'set', 'run', 'stop', 'clone', 'delete'] : ['clone'],
                true,
            ]);
        },
    );

    test.each(['macos', devGuest, 'dev'])(
        'a clone cancelled once its guest stood leaves none, and the same request passes: %s',
        async (name) => {
            // Given - clone writes the destination, and the request is cancelled then
            const [context, cancel] = withCancel(background());
            const { book, built, folder, run } = await setup(name, 'cancel', cancel);
            const image = name === 'macos' ? name : 'dev';

            // When - the application reports it, and the same request is made again
            const first = await run(context);
            const stood = folder.there(drive(name));
            const [, recorded] = await book.get(background(), image);
            const marked = built.made.has(devGuest);
            const second = await run(background());

            // Then - its guest and its record went, and the image is made the second time
            expect([
                first.message.includes('manually'),
                stood,
                recorded,
                marked,
                second.message,
                folder.there(drive(image)),
            ]).toStrictEqual([false, false, false, false, '', true]);
        },
    );

    test.each([
        { code: 'hypervisor.taken', fault: 'collision', verbs: ['clone'] },
        { code: 'hypervisor.tart-untrusted', fault: 'preflight', verbs: [] },
        { code: 'system.interrupted', fault: 'unstarted', verbs: ['clone'] },
    ])('no survivor warning for $fault', async ({ code, fault, verbs }) => {
        // Given - the clone collides, is never started, or executable verification refuses before dispatch
        const { run, runner } = await setup('macos', fault, () => undefined);

        // When - the application tries to fetch the image
        const { message } = await run(background());

        // Then - the original refusal stands alone and no cleanup is dispatched
        const asked = argsOf(runner)
            .map(([verb]) => verb)
            .filter((verb) => verb !== 'list');
        expect([message.includes(code), message.includes('manually'), asked]).toStrictEqual([
            true,
            false,
            [...verbs],
        ]);
    });
});
