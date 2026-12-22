import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import type { Disk } from '../../../../hypervisor/specs/__setup__/disk.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import { disk } from '../../../../hypervisor/specs/hypervisor/__setup__/disk.adapter.ts';
import { configured } from '../../../../hypervisor/specs/hypervisor/__setup__/places.ts';
import {
    argsOf,
    installedOn,
    none,
} from '../../../../hypervisor/specs/hypervisor/__setup__/told.ts';
import { Recipe } from '../../../internal/domain/image.ts';
import { Images } from '../../../internal/infrastructure/own/store.ts';
import {
    base,
    bookOn,
    Built,
    clock,
    devFile,
    devGuest,
    pinned,
    plant,
} from '../__setup__/images.ts';

const image = { lockdown: true, name: 'macos', source: pinned, system: 'macos' };
const recipe = new Recipe({
    base,
    digest: `sha256:${'a'.repeat(64)}`,
    machinefile: devFile,
    name: 'dev',
});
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

    finish(phase: string) {
        if (phase === this.phase) {
            this.active = false;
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
    function ending(verb: string, name: string) {
        if (fault.armed && name !== 'dev' && fault.phase === `${verb} refused`) {
            return refused;
        }
        if (verb === 'stop') {
            guests.set(devGuest, false);
        } else {
            guests.delete(name);
            rmSync(join(folder.root, 'vms/vms', name), { recursive: true });
        }
        return { errors: '', exit: 0, output: '' };
    }
    function inventory() {
        if (fault.phase === 'running' && fault.failed > 0) {
            guests.set('macos', true);
        }
        const all = [...guests].map(([Name, Running]) => ({ Name, Running, Source: 'local' }));
        return { errors: '', exit: 0, output: JSON.stringify(all) };
    }
    const [tart, runner] = await installedOn(folder, fault.files(folder), async (command) => {
        const [verb, name = '', target = ''] = command.args ?? [];
        if (verb === 'list') {
            return inventory();
        }
        if (verb === 'clone') {
            fault.finish('stop');
            fault.begin('setup');
            guests.set(target, false);
            folder
                .lay(configured(target), '{"os":"linux"}', 0o600)
                .lay(drive(target), target, 0o600);
        }
        if (verb === 'set') {
            fault.begin(name);
            fault.begin('refused');
            fault.begin('running');
            if (fault.armed && ['refused', 'running'].includes(fault.phase)) {
                return refused;
            }
        }
        if (verb === 'run') {
            guests.set(devGuest, true);
            return await Promise.withResolvers<never>().promise;
        }
        if (verb === 'stop' || verb === 'delete') {
            return ending(verb, name);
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
                fault.finish(devGuest);
                fault.begin('stop');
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
    const fetch = phase === 'macos' || phase === 'refused' || phase === 'setup';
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
    const [, recorded] = await book.get(background(), name);
    const snapshot = {
        build: new TextDecoder().decode(folder.holds(drive(devGuest)).bytes),
        image: new TextDecoder().decode(folder.holds(drive(name)).bytes),
        marked: built.made.has(devGuest),
        recorded,
        running: guests.get(devGuest),
    };
    fault.armed = false;
    const index = argsOf(runner).length;
    const next = await run(background());
    const changes = argsOf(runner)
        .slice(index)
        .filter(([verb]) => verb !== 'list');
    const retried = new TextDecoder().decode(folder.holds(drive(name)).bytes);
    return { changes, commands, fault, message, name, next, retried, snapshot };
}

const empty = { build: '', image: '', marked: false, recorded: false, running: undefined };

function cases(phase: string, count: number, reason = '') {
    return Array.from({ length: count }, (_, index) =>
        [false, true].map((cancel) => ({ phase, at: index + 1, cancel, reason })),
    ).flat();
}

describe('retry', () => {
    test.each([
        ...cases('bake', 6, 'bake failed'),
        ...cases('refused', 2, 'refused once'),
        ...cases('unmark', 2, 'unmark failed'),
    ])('rollback checks at every read %o', async ({ phase, at, cancel, reason }) => {
        // Given - one failed read during rollback after bake, refused set or failed unmark
        // When - the failed operation is followed by the same request
        const { commands, fault, message, name, next, retried, snapshot } = await trial(
            phase,
            at,
            cancel,
        );

        // Then - every read can recover without a second command or a leftover
        const deleted =
            phase === 'refused'
                ? [['delete', 'macos']]
                : [
                      ['stop', '--timeout', '30', devGuest],
                      ['delete', devGuest],
                  ];
        if (phase === 'unmark') {
            deleted.push(['delete', 'dev']);
        }
        expect([
            fault.failed,
            fault.detached,
            message.includes(reason),
            snapshot,
            commands,
            next,
            retried,
        ]).toStrictEqual([1, true, true, empty, deleted, '', name]);
    });

    test.each([
        ...cases('setup', 2).slice(2),
        ...cases('macos', 3),
        ...cases(devGuest, 4),
        ...cases('stop', 3),
        ...cases('dev', 6),
    ])('clone handoff and completion checks %o', async ({ phase, at, cancel }) => {
        // Given - one failed read for the fetched image, base or final clone
        // When - set, handoff, boot, stop, deletion, unmark or final publication verifies its receipt
        const result = await trial(phase, at, cancel);
        const { fault, message, name, next, retried, snapshot } = result;

        // Then - a cancellation permits a retry, a completed request prevents a second dispatch
        const expected = cancel ? empty : { ...empty, image: name, recorded: true };
        const refusal = `FailureError: hypervisor.taken: ${name}. Spwn cannot safely replace this image. Review the pinned base and build a separate image with an unused filename, for example spwn images build machines/new-name.yaml.`;
        const changed = !cancel && result.changes.length > 0;
        const failed = cancel ? message.includes('cancelled') : message !== '';
        expect([fault.failed, fault.detached, failed, snapshot]).toStrictEqual([
            1,
            true,
            cancel,
            expected,
        ]);
        expect([next, retried, changed]).toStrictEqual([cancel ? '' : refusal, name, false]);
    });

    test.each(['macos', devGuest, 'bake', 'refused', 'unmark'])(
        'persistent uncertainty names and preserves the guest at %s',
        async (phase) => {
            // Given - two failures at one guard with a live receipt
            const at = phase === 'refused' || phase === 'unmark' ? 1 : 2;

            // When - the first request fails and another tries the same name
            const result = await trial(phase, at, true, true);
            const { fault, message, name, next, retried, snapshot } = result;

            // Then - manual recovery is explicit, a provisional record never permits replacement
            const baseLeft = phase === 'bake' || phase === devGuest;
            const guest = baseLeft ? devGuest : name;
            expect([
                fault.failed,
                message.includes(guest),
                message.includes('manual'),
                snapshot.build,
                snapshot.image,
                snapshot.recorded,
                next !== '',
                retried,
            ]).toStrictEqual([
                2,
                true,
                true,
                baseLeft ? guest : '',
                baseLeft ? '' : guest,
                false,
                true,
                baseLeft ? '' : guest,
            ]);
        },
    );

    test('a retry refreshes the running state at the last delete check', async () => {
        // Given - set refused and a marker read fails after the first stopped lookup
        const fault = new Interruption('running', 2, false, () => undefined);
        const { folder, runner, store } = await setup(fault);

        // When - the same guest starts between the failed read and its retry
        const message = await store.fetch(background(), image).then(() => '', String);

        // Then - it survives with its bytes, without a dispatched delete
        const { bytes } = folder.holds(drive(image.name));
        expect([
            fault.failed,
            message.includes('macos'),
            message.includes('manual'),
            new TextDecoder().decode(bytes),
            argsOf(runner).some(([verb]) => verb === 'delete'),
        ]).toStrictEqual([1, true, true, 'macos', false]);
    });

    test.each(['stop', 'delete'])('no replay of a dispatched %s', async (verb) => {
        // Given - a refused command instead of a failed preflight
        // When - the build fails and rolls back
        const { commands, message, snapshot } = await trial(`${verb} refused`, 1, false);

        // Then - one dispatch leaves the original bytes and record for manual review
        const expected = [['stop', '--timeout', '30', devGuest]];
        if (verb === 'delete') {
            expected.push(['delete', devGuest], ['delete', 'dev']);
        }
        expect([
            commands,
            snapshot.build,
            snapshot.marked,
            snapshot.image,
            message.includes(devGuest),
        ]).toStrictEqual([expected, devGuest, true, '', true]);
    });

    test.each(['macos', 'dev'])(
        'a provisional record cannot authorize replacing %s',
        async (name) => {
            // Given - an unfinished record and a stranger at its name
            const { folder, guests, shelf, store, runner } = await setup(
                new Interruption('none', 0, false, () => undefined),
            );
            plant(shelf, { name, fetched: '', source: base });
            guests.set(name, false);
            folder.lay(drive(name), 'stranger', 0o600);

            // When - another fetch or build arrives
            const asked =
                name === 'macos'
                    ? store.fetch(background(), image)
                    : store.build(background(), recipe);
            const failed = await asked.then(
                () => false,
                () => true,
            );

            // Then - no mutation was attempted
            const { bytes } = folder.holds(drive(name));
            expect([
                failed,
                new TextDecoder().decode(bytes),
                argsOf(runner).every(([verb]) => verb === 'list'),
            ]).toStrictEqual([true, 'stranger', true]);
        },
    );
});
