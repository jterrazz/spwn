import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Disk } from '../../../../hypervisor/specs/__setup__/disk.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { disk } from '../../../../hypervisor/specs/hypervisor/__setup__/disk.adapter.ts';
import { configured } from '../../../../hypervisor/specs/hypervisor/__setup__/places.ts';
import { argsOf, installedOn, none } from '../../../../hypervisor/specs/hypervisor/__setup__/told.ts';
import { Recipe } from '../../../internal/domain/image.ts';
import { Images } from '../../../internal/infrastructure/own/store.ts';
import { base, bookOn, Built, clock, devFile, devGuest, pinned, plant } from '../__setup__/images.ts';

const image = { lockdown: true, name: 'macos', source: pinned, system: 'macos' };
const recipe = new Recipe({ base, digest: `sha256:${'a'.repeat(64)}`, machinefile: devFile, name: 'dev' });
const refused = { errors: 'refused once', exit: 1, output: '' };

function drive(name: string) {
    return `vms/vms/${name}/disk.img`;
}

class Interruption {
    readonly phase: string;
    readonly cancel: () => void;
    readonly at: number;
    readonly repeated: boolean;
    active = false;
    armed = true;
    reads = 0;
    failed = 0;
    detached = true;

    constructor(phase: string, at: number, repeated: boolean, cancel: () => void) {
        this.phase = phase;
        this.at = at;
        this.repeated = repeated;
        this.cancel = cancel;
    }

    begin(phase: string) {
        if (this.armed && phase === this.phase) {
            this.active = true;
        }
    }

    read(context: Context) {
        if (!this.armed || !this.active) {
            return;
        }
        this.reads += 1;
        if (context.signal.aborted) {
            this.detached = false;
        }
        if (this.reads === this.at || (this.repeated && this.reads > this.at)) {
            this.failed += 1;
            this.cancel();
            throw new Error('marker unavailable');
        }
    }

    files(folder: Disk) {
        return new Proxy(folder.files, {
            get: (target, key): unknown => {
                if (key === 'read') {
                    return async (asked: Context, name: string, most: number) => {
                        if (name.endsWith('/.spwn-guest')) {
                            this.read(asked);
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

async function setup(fault: Interruption) {
    const folder = await disk('spwn-next');
    const guests = new Map<string, boolean>();
    const built = new Built((name) => guests.get(name) === true);
    const shelf = inProcess();
    const book = bookOn(shelf);
    const [tart, runner] = await installedOn(folder, fault.files(folder), async (command) => {
        const [verb, name = '', target = ''] = command.args ?? [];
        if (verb === 'list') {
            const all = [...guests].map(([Name, Running]) => ({ Name, Running, Source: 'local' }));
            return { errors: '', exit: 0, output: JSON.stringify(all) };
        }
        if (verb === 'clone') {
            guests.set(target, false);
            folder.lay(configured(target), '{"os":"linux"}', 0o600).lay(drive(target), target, 0o600);
        }
        if (verb === 'set') {
            fault.begin(name);
            fault.begin('refused');
            if (fault.armed && fault.phase === 'refused') {
                return refused;
            }
        }
        if (verb === 'run') {
            guests.set(devGuest, true);
            return await Promise.withResolvers<never>().promise;
        }
        if (verb === 'stop') {
            if (fault.phase === 'stop refused' && fault.armed) {
                return refused;
            }
            guests.set(devGuest, false);
        }
        if (verb === 'delete') {
            if (fault.phase === 'delete refused' && fault.armed) {
                return refused;
            }
            guests.delete(name);
            rmSync(join(folder.root, 'vms/vms', name), { recursive: true });
        }
        return none(command);
    });
    const opened = fake(tart);
    const builds = built.builds();
    const store = new Images({
        book,
        builds: {
            ...builds,
            bake: async () => {
                await Promise.resolve();
                fault.begin('bake');
                if (fault.armed && fault.phase === 'bake') {
                    throw new Error('bake failed');
                }
            },
            unmark: async (context, name) => {
                if (fault.armed && fault.phase === 'unmark' && !fault.active) {
                    fault.begin('unmark');
                    throw new Error('unmark failed');
                }
                await builds.unmark?.(context, name);
            },
        },
        clock,
        open: async () => await Promise.resolve(opened),
    });
    return { book, built, folder, guests, runner, shelf, store };
}

async function trial(phase: string, at: number, cancel: boolean, repeated = false) {
    const [asked, end] = withCancel(background());
    const fault = new Interruption(phase, at, repeated, () => {
        if (cancel) {
            end();
        }
    });
    const { book, built, folder, guests, runner, store } = await setup(fault);
    const fetch = phase === 'macos' || phase === 'refused';
    const name = fetch ? 'macos' : 'dev';
    async function run(context: Context) {
        try {
            await (fetch ? store.fetch(context, image) : store.build(context, recipe));
            return '';
        } catch (error) {
            return String(error);
        }
    }
    const message = await run(asked);
    const commands = argsOf(runner).filter(([verb]) => verb === 'delete' || verb === 'stop');
    const snapshot = {
        build: new TextDecoder().decode(folder.holds(drive(devGuest)).bytes),
        image: new TextDecoder().decode(folder.holds(drive(name)).bytes),
        marked: built.made.has(devGuest),
        recorded: Boolean((await book.get(background(), name))[0]?.fetched),
        running: guests.get(devGuest),
    };
    fault.armed = false;
    const next = await run(background());
    const retried = new TextDecoder().decode(folder.holds(drive(name)).bytes);
    return { commands, fault, message, name, next, retried, snapshot };
}

const empty = { build: '', image: '', marked: false, recorded: false, running: undefined };

describe('retry', () => {
    test.each([false, true])('rollback checks at every read, cancelled %o', async (cancel) => {
        // Given - one failed read during rollback after bake, refused set or failed unmark
        for (const [phase, count, reason] of [['bake', 6, 'bake failed'], ['refused', 2, 'refused once'], ['unmark', 2, 'unmark failed']] as const) {
            for (let at = 1; at <= count; at += 1) {
                // When - the failed operation is followed by the same request
                const { commands, fault, message, name, next, retried, snapshot } = await trial(phase, at, cancel);

                // Then - every read can recover without a second command or a leftover
                const deleted = phase === 'refused' ? [['delete', 'macos']] : [['stop', '--timeout', '30', devGuest], ['delete', devGuest]];
                if (phase === 'unmark') {
                    deleted.push(['delete', 'dev']);
                }
                expect([phase, at, fault.failed, fault.detached, message.includes(reason), snapshot, commands, next, retried]).toStrictEqual([phase, at, 1, true, true, empty, deleted, '', name]);
            }
        }
    });

    test.each([false, true])('clone handoff and completion checks, cancelled %o', async (cancel) => {
        // Given - one failed read after set for the fetched image, base or final clone
        for (const [phase, count] of [['macos', 3], [devGuest, 4], ['dev', 6]] as const) {
            for (let at = 1; at <= count; at += 1) {
                // When - post-set, handoff, boot, deletion, unmark or final publication verifies its receipt
                const { fault, message, name, next, retried, snapshot } = await trial(phase, at, cancel);

                // Then - a cancellation rolls back, a live request completes and the next request can succeed
                const expected = cancel ? empty : { ...empty, image: name, recorded: true };
                expect([phase, at, fault.failed, fault.detached, message !== '', snapshot, next, retried]).toStrictEqual([phase, at, 1, true, cancel, expected, '', name]);
            }
        }
    });

    test.each(['macos', devGuest, 'bake', 'refused', 'unmark'])('persistent uncertainty names and preserves the guest at %s', async (phase) => {
        // Given - two failures at one guard with a live receipt
        const at = phase === 'refused' || phase === 'unmark' ? 1 : 2;

        // When - the first request fails and another tries the same name
        const { fault, message, name, next, retried, snapshot } = await trial(phase, at, true, true);

        // Then - manual recovery is explicit, a provisional record never permits replacement
        const baseLeft = phase === 'bake' || phase === devGuest;
        const guest = baseLeft ? devGuest : name;
        expect([fault.failed, message.includes(guest), message.includes('manual'), snapshot.build, snapshot.image, snapshot.recorded, next !== '', retried]).toStrictEqual([2, true, true, baseLeft ? guest : '', baseLeft ? '' : guest, false, true, baseLeft ? '' : guest]);
    });

    test.each(['stop', 'delete'])('no replay of a dispatched %s', async (verb) => {
        // Given - a refused command instead of a failed preflight
        // When - the build fails and rolls back
        const { commands, message, snapshot } = await trial(`${verb} refused`, 1, false);

        // Then - one dispatch leaves the original bytes and record for manual review
        expect([commands.filter(([one]) => one === verb).length, snapshot.build, snapshot.marked, message.includes(devGuest)]).toStrictEqual([1, devGuest, true, true]);
    });

    test.each(['macos', 'dev'])('a provisional record cannot authorize replacing %s', async (name) => {
        // Given - an unfinished record and a stranger at its name
        const { folder, guests, shelf, store, runner } = await setup(new Interruption('none', 0, false, () => undefined));
        plant(shelf, { name, fetched: '', source: base });
        guests.set(name, false);
        folder.lay(drive(name), 'stranger', 0o600);

        // When - another fetch or build arrives
        const asked = name === 'macos' ? store.fetch(background(), image) : store.build(background(), recipe);
        const failed = await asked.then(() => false, () => true);

        // Then - no mutation was attempted
        expect([failed, new TextDecoder().decode(folder.holds(drive(name)).bytes), argsOf(runner).every(([verb]) => verb === 'list')]).toStrictEqual([true, 'stranger', true]);
    });
});
