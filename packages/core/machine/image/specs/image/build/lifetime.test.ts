import { cpSync, existsSync, mkdirSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Disk } from '../../../../hypervisor/__tests__/environment/disk.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { disk } from '../../../../hypervisor/__tests__/hypervisor/disk.adapter.ts';
import { configured } from '../../../../hypervisor/__tests__/hypervisor/places.ts';
import {
    argsOf,
    installedOn,
    none,
    program,
} from '../../../../hypervisor/__tests__/hypervisor/told.ts';
import {
    base,
    bookOn,
    Built,
    clock,
    devFile,
    devGuest,
    pinned,
} from '../../../__tests__/image/images.ts';
import { Recipe } from '../../../internal/domain/image.ts';
import { Images } from '../../../internal/infrastructure/own/store.ts';

const image = { lockdown: true, name: 'macos', source: pinned, system: 'macos' };
const recipe = new Recipe({
    base,
    digest: `sha256:${'a'.repeat(64)}`,
    machinefile: devFile,
    name: 'dev',
});
const boot = '{"at":1,"atBoot":[],"kept":"","onto":"en0"}';
const refused = { errors: 'unavailable', exit: 1, output: '' };

function drive(name: string) {
    return `vms/vms/${name}/disk.img`;
}

// invariant: the program and its immediate parent are the very same objects after the move.
// The door over the old root can still read the same sum and all of the original guest's files.
function moveRoot(folder: Disk, name: string) {
    const { root } = folder;
    const moved = `${root}-moved`;
    const binary = join(root, program);
    const before = statSync(binary).ino;
    renameSync(root, moved);
    mkdirSync(root);
    renameSync(join(moved, 'tart'), join(root, 'tart'));
    cpSync(join(root, 'tart'), join(moved, 'tart'), { recursive: true });
    folder.lay(drive(name), 'stranger', 0o600);
    return before === statSync(binary).ino;
}

// value: an actual unlink and replacement. Return the original numeric identity on every host,
// including filesystems which do not immediately reuse the inode.
class Fault {
    readonly folder: Disk;
    readonly when: string;
    prior: undefined | { dev: bigint; ino: bigint };
    errors = 0;
    changed = false;

    constructor(folder: Disk, when: string) {
        this.folder = folder;
        this.when = when;
    }

    change(name: string) {
        const { folder, when } = this;
        if (when === 'reuse') {
            const path = join(folder.root, drive(name));
            const { dev, ino } = statSync(path, { bigint: true });
            this.prior = { dev, ino };
            unlinkSync(path);
            folder.lay(drive(name), 'stranger', 0o600);
            this.changed = true;
        }
        if (when === 'root' || when === 'before receipt') {
            this.changed = moveRoot(folder, name);
        }
        if (when === 'transient' || when === 'persistent') {
            this.errors = when === 'transient' ? 1 : 100;
        }
    }

    files() {
        return new Proxy(this.folder.files, {
            get: (target, key): unknown => {
                if (key === 'fileIdentity' && this.prior !== undefined) {
                    return async () => await Promise.resolve(this.prior);
                }
                if (key === 'holdFile' && this.when === 'unavailable') {
                    return undefined;
                }
                if (key === 'read') {
                    return async (asked: Context, name: string, most: number) => {
                        if (this.errors > 0 && name.endsWith('/.spwn-guest')) {
                            this.errors -= 1;
                            throw new Error('marker read failed');
                        }
                        return await target.read(asked, name, most);
                    };
                }
                const value: unknown = Reflect.get(target, key, target);
                return typeof value === 'function' ? value.bind(target) : value;
            },
        });
    }
}

async function trial(when: string, build: boolean, cancel: boolean) {
    const folder = await disk('spwn-next');
    const fault = new Fault(folder, when);
    const [context, end] = withCancel(background());
    const guests = new Map<string, boolean>();
    const built = new Built((name) => guests.get(name) === true);
    const name = build ? devGuest : image.name;
    folder.lay(`boots/${name}`, boot, 0o600);
    let lists = 0;
    function clone(target: string) {
        if (when === 'collision') {
            return refused;
        }
        guests.set(target, false);
        folder
            .lay(configured(target), '{"os":"linux"}', 0o600)
            .lay(drive(target), 'original', 0o600);
        if (when === 'before receipt') {
            fault.change(target);
        }
        return { errors: '', exit: 0, output: '' };
    }
    function fail() {
        fault.change(name);
        if (cancel) {
            end();
        }
    }
    function inventory() {
        lists += 1;
        if (when === 'inventory' && lists === 2) {
            return refused;
        }
        const all = [...guests].map(([Name, Running]) => ({ Name, Running, Source: 'local' }));
        return { errors: '', exit: 0, output: JSON.stringify(all) };
    }
    const [tart, runner] = await installedOn(folder, fault.files(), async (command) => {
        const [verb, from = '', target = ''] = command.args ?? [];
        if (verb === 'list') {
            return inventory();
        }
        if (verb === 'clone') {
            return clone(target);
        }
        if (verb === 'set' && !build) {
            if (when !== 'before receipt') {
                fail();
            }
            return refused;
        }
        if (verb === 'run') {
            guests.set(devGuest, true);
            return await Promise.withResolvers<never>().promise;
        }
        if (verb === 'stop') {
            guests.set(devGuest, false);
        }
        if (verb === 'delete') {
            guests.delete(from);
        }
        return none(command);
    });
    const opened = fake(tart);
    const builds = built.builds();
    const store = new Images({
        book: bookOn(inProcess()),
        builds: {
            ...builds,
            bake: async () => {
                await Promise.resolve();
                if (when === 'stop') {
                    folder
                        .lay(`boots/${devGuest}`, boot, 0o600)
                        .lay(`vms/vms/${devGuest}/.spwn-guest`, 'changed', 0o600);
                    return;
                }
                if (when !== 'final') {
                    fail();
                    throw new Error('bake failed');
                }
            },
            unmark: async (asked, guest) => {
                if (when === 'final' && guests.get('dev') !== true) {
                    guests.set('dev', true);
                    folder
                        .lay('boots/dev', boot, 0o600)
                        .lay('vms/vms/dev/.spwn-guest', 'changed', 0o600);
                    throw new Error('unmark failed');
                }
                await builds.unmark?.(asked, guest);
            },
        },
        clock,
        open: async () => await Promise.resolve(opened),
    });
    let message = '';
    try {
        await (build ? store.build(context, recipe) : store.fetch(context, image));
    } catch (error) {
        message = String(error);
    }
    const commands = argsOf(runner)
        .map(([verb]) => verb)
        .filter((verb) => verb !== 'list');
    const saved = folder.holds(`boots/${when === 'final' ? 'dev' : name}`);
    const record = built.made.has(name);
    return {
        changed: fault.changed,
        commands,
        marked: existsSync(join(`${folder.root}-moved`, `vms/vms/${name}/.spwn-guest`)),
        message,
        record,
        running: guests.get(name),
        saved: new TextDecoder().decode(saved.bytes),
    };
}

describe('lifetime', () => {
    test.each([false, true])(
        'a reused disk number after issuance gives no authority, cancelled %o',
        async (cancel) => {
            // Given - the same folder and marker and a replacement disk reporting the original numbers
            // When - set fails during fetch, or bake fails in the running build guest
            const fetch = await trial('reuse', false, cancel);
            const build = await trial('reuse', true, cancel);

            // Then - neither replacement receives stop or delete
            expect([fetch.changed, fetch.commands, build.changed, build.commands]).toStrictEqual([
                true,
                ['clone', 'set'],
                true,
                ['clone', 'set', 'run'],
            ]);
        },
    );

    test('a completed change of data root blocks issuance and rollback', async () => {
        // Given - the original executable and its parent stand at the new root
        // When - the root changes before the receipt, at set, or during bake
        const early = await trial('before receipt', false, false);
        const fetch = await trial('root', false, false);
        const build = await trial('root', true, false);

        // Then - nothing acts through a root different from the one holding the proof
        expect([
            early.changed,
            early.commands,
            early.marked,
            fetch.changed,
            fetch.commands,
            build.changed,
            build.commands,
        ]).toStrictEqual([
            true,
            ['clone'],
            false,
            true,
            ['clone', 'set'],
            true,
            ['clone', 'set', 'run'],
        ]);
    });

    test('the original disk alone cannot stand for its folder or a released hold', async () => {
        // Given - a hold on a scratch guest
        const folder = await disk('spwn-next');
        folder.lay(drive('dev'), 'original', 0o600);
        const dir = join(folder.root, 'vms/vms/dev');
        const held = await folder.files.holdFile?.(background(), folder.root, drive('dev'));

        // When - the very same file moves to a replacement folder and back
        let changed;
        let restored;
        try {
            renameSync(dir, `${dir}-moved`);
            mkdirSync(dir);
            renameSync(join(`${dir}-moved`, 'disk.img'), join(dir, 'disk.img'));
            changed = await held?.matches();
            renameSync(join(dir, 'disk.img'), join(`${dir}-moved`, 'disk.img'));
            renameSync(dir, `${dir}-other`);
            renameSync(`${dir}-moved`, dir);
            restored = await held?.matches();
        } finally {
            await held?.release();
        }

        // Then - only the original pair matches, and only before release
        expect([changed, restored, await held?.matches()]).toStrictEqual([false, true, false]);
    });

    test('without an open file and folder the clone is left alone', async () => {
        // Given - a door without the ability to keep both objects open
        // When - an image clone succeeds
        const fetch = await trial('unavailable', false, false);

        // Then - no setup or destructive cleanup runs
        expect(fetch.commands).toStrictEqual(['clone']);
    });

    test.each([false, true])(
        'a failed marker read is retried and an unverified running guest stays recorded, cancelled %o',
        async (cancel) => {
            // Given - a failing bake just before the login would be sealed
            // When - the marker becomes unreadable once or remains unreadable
            const recovered = await trial('transient', true, cancel);
            const uncertain = await trial('persistent', true, cancel);

            // Then - the retry can prove ownership or the failure names the running guest whose record remains
            expect([
                recovered.commands,
                recovered.running,
                recovered.record,
                uncertain.commands,
                uncertain.running,
                uncertain.record,
                uncertain.message.includes(devGuest),
            ]).toStrictEqual([
                ['clone', 'set', 'run', 'stop', 'delete'],
                undefined,
                false,
                ['clone', 'set', 'run'],
                true,
                true,
                true,
            ]);
        },
    );

    test.each(['inventory', 'collision', 'stop', 'final'])(
        'a saved boot survives refusal: %s',
        async (when) => {
            // Given - a valid boot saved for another guest at the target
            // When - inventory, clone or rollback is refused
            const answer = await trial(when, when === 'final' || when === 'stop', false);

            // Then - the saved bytes are untouched
            expect([answer.message !== '', answer.saved]).toStrictEqual([true, boot]);
        },
    );
});
