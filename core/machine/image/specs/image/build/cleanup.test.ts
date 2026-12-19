import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { over } from '../../../../hypervisor/composition.ts';
import { disk } from '../../../../hypervisor/specs/hypervisor/__setup__/disk.adapter.ts';
import { configured } from '../../../../hypervisor/specs/hypervisor/__setup__/places.ts';
import { argsOf, none, told } from '../../../../hypervisor/specs/hypervisor/__setup__/told.ts';
import { buildFailed } from '../../../contract/modes.ts';
import { Recipe } from '../../../internal/domain/image.ts';
import { Images } from '../../../internal/infrastructure/own/store.ts';
import { base, bookOn, Built, clock, code, devFile, devGuest, pinned } from '../__setup__/images.ts';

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

describe('image cleanup', () => {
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
            const store = new Images({ book, builds: {}, clock, open: async () => await Promise.resolve(over(tart)) });

            // When - the failed call unwinds on a fresh context
            const failed = await code(store.fetch(asked, image));
            const [, kept] = await book.get(context, image.name);

            // Then - only the provisional record goes away
            const verbs = argsOf(runner).map(([verb]) => verb).filter((verb) => verb !== 'list');
            const cloned = when !== 'inventory' && when !== 'cancel';
            expect([failed === '', kept, verbs]).toStrictEqual([false, false, cloned ? ['clone'] : []]);
        },
    );

    test.each(['base', 'taken', 'refused', 'replaced build', 'replaced image', 'unmarked', 'missing disk', 'set', 'changed during set'])(
        'a build drops only its own guests: %s',
        async (when) => {
            // Given - a runner that can lose either clone, or a guest after a successful clone
            const folder = await disk();
            const guests = new Map<string, boolean>();
            const built = new Built((name) => guests.get(name) === true);
            const marker = (name: string) => `vms/vms/${name}/.spwn-guest`;
            const [tart, runner] = told((command) => {
                const [verb, name = '', target = ''] = command.args ?? [];
                if (verb === 'list') {
                    return { ...listed(), output: JSON.stringify([...guests].map(([Name, Running]) => ({ Name, Running, Source: 'local' }))) };
                }
                if (verb === 'clone') {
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
                }
                if (verb === 'set' && (when === 'set' || when === 'changed during set' || when === 'missing disk')) {
                    if (when === 'changed during set') {
                        folder.lay(marker(name), 'someone else', 0o600);
                    }
                    return refused;
                }
                if (verb === 'run') {
                    guests.set(devGuest, true);
                    return new Promise<never>(() => undefined);
                }
                if (verb === 'stop') {
                    guests.set(devGuest, false);
                }
                if (verb === 'delete') {
                    guests.delete(name);
                }
                return none(command);
            });
            const opened = over(tart.reads(folder.files));
            const book = bookOn(inProcess());
            const builds = built.builds();
            const store = new Images({
                book,
                builds: {
                    ...builds,
                    bake: async () => {
                        await Promise.resolve();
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

            // When - building dev fails
            const failed = await code(store.build(context, recipe));
            const [, kept] = await book.get(context, recipe.name);

            // Then - no stranger is stopped or deleted, including one arriving after the build guest was removed
            const changes = argsOf(runner).filter(([verb]) => verb === 'delete' || verb === 'stop');
            const early = ['base', 'replaced build', 'missing disk', 'changed during set'].includes(when);
            const expected = early ? [] : [
                ...(when === 'set' ? [] : [['stop', '--timeout', '30', devGuest]]),
                ['delete', devGuest],
                ...(when === 'unmarked' ? [['delete', 'dev']] : []),
            ];
            expect([failed, kept, changes]).toStrictEqual([buildFailed.code, false, expected]);
        },
    );
});
