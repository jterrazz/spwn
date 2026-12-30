import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { fake } from '../../../../hypervisor/__tests__/environment/fake.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { disk } from '../../../../hypervisor/__tests__/hypervisor/disk.adapter.ts';
import { configured } from '../../../../hypervisor/__tests__/hypervisor/places.ts';
import { argsOf, none, told } from '../../../../hypervisor/__tests__/hypervisor/told.ts';
import {
    base,
    bookOn,
    Built,
    clock,
    code,
    devFile,
    devGuest,
    pinned,
} from '../../../__tests__/image/images.ts';
import { buildFailed } from '../../../contract/modes.ts';
import { Recipe } from '../../../internal/domain/image.ts';
import { Images } from '../../../internal/infrastructure/own/store.ts';

const context = background();
const image = { lockdown: true, name: 'macos', source: pinned, system: 'macos' };
const recipe = new Recipe({
    base,
    digest: `sha256:${'a'.repeat(64)}`,
    machinefile: devFile,
    name: 'dev',
});

function listed(...names: string[]) {
    const guests = names.map((Name) => ({ Name, Running: false, Source: 'local' }));
    return { errors: '', exit: 0, output: JSON.stringify(guests) };
}

const refused = { errors: 'unavailable', exit: 1, output: '' };

function marker(name: string): string {
    return `vms/vms/${name}/.spwn-guest`;
}

async function building(when: string) {
    const folder = await disk('spwn-next');
    const guests = new Map<string, boolean>();
    const built = new Built((name) => guests.get(name) === true);
    function clone(target: string) {
        guests.set(target, false);
        if (target === devGuest && when === 'base') {
            return refused;
        }
        if (target === 'dev' && (when === 'taken' || when === 'refused')) {
            return when === 'taken' ? { ...refused, errors: 'VM "dev" already exists' } : refused;
        }
        folder.lay(configured(target), '{"os":"linux"}', 0o600);
        if (when !== 'missing disk') {
            folder.lay(`vms/vms/${target}/disk.img`, 'disk', 0o600);
        }
        return { errors: '', exit: 0, output: '' };
    }
    function set(name: string) {
        if (when === 'set' || when === 'changed during set' || when === 'missing disk') {
            if (when === 'changed during set') {
                folder.lay(marker(name), 'someone else', 0o600);
            }
            return refused;
        }
        if (when === 'changed after set') {
            folder.lay(marker(name), 'someone else', 0o600);
        }
        return { errors: '', exit: 0, output: '' };
    }
    const [tart, runner] = told(async (command) => {
        await Promise.resolve();
        const [verb, name = '', target = ''] = command.args ?? [];
        if (verb === 'list') {
            const all = [...guests].map(([Name, Running]) => ({ Name, Running, Source: 'local' }));
            return { ...listed(), output: JSON.stringify(all) };
        }
        if (verb === 'clone') {
            return clone(target);
        }
        if (verb === 'set') {
            return set(name);
        }
        if (verb === 'run') {
            guests.set(devGuest, true);
            return await Promise.withResolvers<never>().promise;
        }
        if (verb === 'stop') {
            if (when === 'changed during stop') {
                folder.lay(marker(devGuest), 'someone else', 0o600);
                return refused;
            }
            guests.set(devGuest, false);
        }
        if (verb === 'delete') {
            guests.delete(name);
        }
        return none(command);
    }, folder.root);
    const opened = fake(tart.reads(folder.files));
    const book = bookOn(inProcess());
    const builds = built.builds();
    const store = new Images({
        book,
        builds: {
            ...builds,
            bake: async () => {
                await Promise.resolve();
                if (when === 'changed before stop') {
                    folder.lay(marker(devGuest), 'someone else', 0o600);
                }
                if (when === 'replaced build') {
                    folder.lay(marker(devGuest), 'someone else', 0o600);
                    throw new Error('bake failed');
                }
            },
            unmark: async (asked, name) => {
                if (when === 'replaced image' || when === 'unmarked') {
                    if (when === 'replaced image') {
                        folder.lay(marker('dev'), 'someone else', 0o600);
                    }
                    guests.set(devGuest, false);
                    throw new Error('unmark failed');
                }
                await builds.unmark?.(asked, name);
            },
        },
        clock,
        open: async () => await Promise.resolve(opened),
    });

    return { book, runner, store };
}

class Unproved extends Technology {
    readonly omit: string;

    constructor(omit: string) {
        super();
        this.omit = omit;
        this.registry(base, 'linux');
    }

    override async fetch(asked: Context, name: string, source: string) {
        return await super.fetch(asked, name, source, this.omit === name ? undefined : 'image');
    }

    override async create(asked: Context, name: string, from: string) {
        return await super.create(asked, name, from);
    }
}

describe('cleanup', () => {
    test.each([devGuest, 'dev'])(
        'a build cannot use a name without a receipt: %s',
        async (name) => {
            // Given - a clone returned a system but no receipt
            const technology = new Unproved(name);
            const opened = fake(technology);
            const builds = new Built((one) => technology.where(one) !== '');
            const store = new Images({
                book: bookOn(inProcess()),
                builds: builds.builds(),
                clock,
                open: async () => await Promise.resolve(opened),
            });

            // When - the build tries to use that clone
            const failed = await code(store.build(context, recipe));

            // Then - the unproved guest stays, even though its current identity is available
            const left = await technology.guests();
            expect([failed, left.map((one) => one.name), technology.asked()]).toStrictEqual([
                buildFailed.code,
                [name],
                [
                    `fetch ${devGuest} ${base}`,
                    ...(name === 'dev'
                        ? [
                              `boot ${devGuest}`,
                              `stop ${devGuest}`,
                              `create dev ${devGuest}`,
                              `delete ${devGuest}`,
                          ]
                        : []),
                ],
            ]);
        },
    );

    test.each(['inventory', 'cancel', 'during clone', 'after refusal', 'after lookup'])(
        'a stranger at macos survives a failed fetch: %s',
        async (when) => {
            // Given - the store saw an empty name, then Tart lost its inventory or refused the clone
            const [asked, cancel] = withCancel(context);
            let lists = 0;
            const [tart, runner] = told((command) => {
                const [verb] = command.args ?? [];
                if (verb === 'list') {
                    lists += 1;
                    if (lists === 2 && when === 'cancel') {
                        cancel();
                    }
                    if (lists === 2 && when === 'inventory') {
                        return refused;
                    }
                    return lists > (when === 'after lookup' ? 3 : 2) ? listed('macos') : listed();
                }
                if (verb === 'clone') {
                    if (when === 'during clone') {
                        return { ...refused, errors: 'VM "macos" already exists' };
                    }
                    return refused;
                }
                return none(command);
            });
            const book = bookOn(inProcess());
            const store = new Images({
                book,
                builds: {},
                clock,
                open: async () => await Promise.resolve(fake(tart)),
            });

            // When - the failed call unwinds on a fresh context
            const failed = await code(store.fetch(asked, image));
            const [, kept] = await book.get(context, image.name);

            // Then - only the provisional record goes away
            const verbs = argsOf(runner)
                .map(([verb]) => verb)
                .filter((verb) => verb !== 'list');
            const cloned = when !== 'inventory' && when !== 'cancel';
            expect([failed === '', kept, verbs]).toStrictEqual([
                false,
                false,
                cloned ? ['clone'] : [],
            ]);
        },
    );

    test.each([
        'base',
        'taken',
        'refused',
        'replaced build',
        'replaced image',
        'unmarked',
        'missing disk',
        'set',
        'changed during set',
        'changed after set',
        'changed before stop',
        'changed during stop',
    ])('a build drops only its own guests: %s', async (when) => {
        // Given - a runner that can lose either clone, or a guest after a successful clone
        const { book, runner, store } = await building(when);

        // When - building dev fails
        const failed = await code(store.build(context, recipe));
        const [, kept] = await book.get(context, recipe.name);

        // Then - no stranger is stopped or deleted, and one that took the place of dev keeps a record that names it
        const changes = argsOf(runner).filter(([verb]) => verb === 'delete' || verb === 'stop');
        const early = [
            'base',
            'replaced build',
            'missing disk',
            'changed during set',
            'changed after set',
            'changed before stop',
        ].includes(when);
        const readBack = when === 'unmarked' || when === 'replaced image';
        const gone = [
            ['stop', '--timeout', '30', devGuest],
            ['delete', devGuest],
        ];
        const expected = early
            ? []
            : [
                  ...(when === 'set' ? [] : gone.slice(0, 1)),
                  ...(when === 'changed during stop' ? [] : gone.slice(1)),
                  ...(readBack ? gone : []),
                  ...(when === 'unmarked' ? [['delete', 'dev']] : []),
              ];
        const boots = argsOf(runner).filter(([verb]) => verb === 'run').length;
        const beforeBoot = [
            'base',
            'missing disk',
            'set',
            'changed during set',
            'changed after set',
        ].includes(when);
        expect([failed, kept, changes, boots]).toStrictEqual([
            buildFailed.code,
            when === 'replaced image',
            expected,
            beforeBoot ? 0 : 1 + Number(readBack),
        ]);
    });
});
