import { Program } from '../../../../../kernel/command/command.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { over } from '../../../composition.ts';
import { written } from '../../../internal/infrastructure/own/record.ts';
import { rebuilding } from '../../__setup__/rebuilding.ts';
import { owned } from '../__setup__/owned.ts';

const spare = 'rebuild-old-4';
const fresh = 'rebuild-new-4';

type Setup = ReturnType<typeof rebuilding>;

async function occupied({ context, host, technology }: Setup, base: string) {
    const [old] = await host.book.get(context, 'dev');
    if (!old) {
        throw new Error('missing original');
    }
    const other = `other-${base}`;
    await host.book.put(
        context,
        base,
        written({ ...old, id: base, name: `taken-${base}`, ephemeral: false }),
    );
    await host.book.put(
        context,
        other,
        written({ ...old, id: other, name: `${base.toUpperCase()}-2`, ephemeral: false }),
    );
    await technology.create(context, `${base}-3`, 'base');
}

function tracked({ technology }: Setup) {
    const disks = new Map([['dev', 'original']]);
    const create = technology.create.bind(technology);
    const rename = technology.rename.bind(technology);
    const remove = technology.delete.bind(technology);
    technology.create = async (context, name, from) => {
        const made = await create(context, name, from);
        disks.set(name, 'replacement');
        return made;
    };
    technology.rename = async (context, from, to) => {
        await rename(context, from, to);
        disks.set(to, disks.get(from) ?? 'other');
        disks.delete(from);
    };
    technology.delete = async (context, name) => {
        await remove(context, name);
        disks.delete(name);
    };
    return disks;
}

async function prepared(running: boolean) {
    const setup = rebuilding(running);
    await occupied(setup, 'rebuild-old');
    await occupied(setup, 'rebuild-new');
    const disks = tracked(setup);
    return { ...setup, disks };
}

async function cleanup({ technology, shelf }: Setup) {
    const { calls } = over(owned(technology, shelf), []);
    const program = new Program({ calls, name: 'spwn' });
    return await program.told(background(), ['machines', 'cleanup', '--yes']);
}

function interrupt({ technology, shelf, host }: Setup, step: string) {
    const stop = host.stop.bind(host);
    const put = shelf.put.bind(shelf);
    const remove = technology.delete.bind(technology);
    const rename = technology.rename.bind(technology);
    host.stop = async (context, name) => {
        await stop(context, name);
        if (step === 'stop') {
            throw new Error('after stop');
        }
    };
    shelf.put = async (context, store, key, bytes) => {
        if (step === 'write' && key === spare) {
            throw new Error('spare write');
        }
        await put(context, store, key, bytes);
    };
    technology.rename = async (context, from, to) => {
        if (step === 'rename') {
            throw new Error('first rename');
        }
        await rename(context, from, to);
    };
    technology.delete = async (context, name) => {
        if (name === spare) {
            throw new Error('final delete');
        }
        await remove(context, name);
    };
}

function ambiguous({ technology, controller, host }: Setup, move: string, readable: boolean) {
    const rename = technology.rename.bind(technology);
    const { open } = host;
    host.open = async (context) => {
        const hypervisor = await open(context);
        const guests = hypervisor.guests.bind(hypervisor);
        return Object.assign(hypervisor, {
            guests: async (reading: Context) => {
                reading.signal.throwIfAborted();
                if (controller.signal.aborted && !readable) {
                    throw new Error('cannot list');
                }
                return await guests(reading);
            },
        });
    };
    technology.rename = async (context, from, to) => {
        await rename(context, from, to);
        if (from === move) {
            controller.abort();
            throw new Error('console move failed');
        }
    };
}

describe('interruption', () => {
    test.each(['stop', 'write', 'rename', 'delete'])(
        'cleanup after a failed %s preserves both disks',
        async (step) => {
            // Given - occupied ids, folded names and unrecorded guests hold the first three choices
            const setup = await prepared(step !== 'delete');
            interrupt(setup, step);
            const result = await setup.rebuild();
            const cleaned = await cleanup(setup);
            const [first, second] = step === 'delete' ? [spare, 'dev'] : ['dev', fresh];
            // Then - reopening the same shelf cannot collect either disk
            expect(result[2]).toContain(`original ${first}, replacement ${second}`);
            expect(result[2]).toContain(step);
            expect(cleaned).toStrictEqual([0, '{"deleted":[],"running":[]}\n', '']);
            expect(setup.disks).toStrictEqual(
                new Map([
                    [first, 'original'],
                    [second, 'replacement'],
                ]),
            );
            const guests = await setup.technology.guests();
            expect(guests.map((one) => one.name)).toStrictEqual(
                ['base', 'rebuild-old-3', 'rebuild-new-3', first, second].toSorted(),
            );
        },
    );

    test.each(['dev', fresh])(
        'a console failure after moving %s reports the observed names',
        async (move) => {
            // Given - the disk moves before the error and cancellation
            const setup = await prepared(true);
            ambiguous(setup, move, true);
            const result = await setup.rebuild();
            const cleaned = await cleanup(setup);
            const next = move === 'dev' ? fresh : 'dev';
            // Then - a fresh read finds both disks at their actual names
            expect(result[2]).toContain(`original ${spare}, replacement ${next}: `);
            expect(cleaned[0]).toBe(0);
            expect(setup.disks).toStrictEqual(
                new Map([
                    [spare, 'original'],
                    [next, 'replacement'],
                ]),
            );
        },
    );

    test('an unreadable move gives both possible locations', async () => {
        // Given - even a new read fails
        const setup = await prepared(true);
        ambiguous(setup, 'dev', false);
        const result = await setup.rebuild();
        // Then - neither name is claimed as certain
        expect(result[2]).toContain(`original uncertain (dev or ${spare}), replacement ${fresh}`);
    });

    test('an unreadable deletion leaves the replacement protected and the removal uncertain', async () => {
        // Given - the removal and its uncancelled check both fail
        const setup = await prepared(false);
        ambiguous(setup, '', false);
        setup.technology.delete = async () => {
            setup.controller.abort();
            await Promise.reject(new Error('no reply'));
        };
        const result = await setup.rebuild();
        const cleaned = await cleanup(setup);
        // Then - the owner has the candidate name and neither disk can be collected
        expect(result[2]).toContain(`original uncertain (${spare} or removed), replacement dev`);
        expect(cleaned).toStrictEqual([0, '{"deleted":[],"running":[]}\n', '']);
        expect(setup.disks).toStrictEqual(
            new Map([
                [spare, 'original'],
                ['dev', 'replacement'],
            ]),
        );
    });

    test('a failed last mark leaves a kept replacement and warns', async () => {
        // Given - the shelf refuses the mark after removal
        const setup = await prepared(false);
        const { host, shelf, disks } = setup;
        const put = shelf.put.bind(shelf);
        const warnings: string[] = [];
        host.forget = {
            forget: async () => {
                await Promise.resolve();
            },
            warn: (title, body) => {
                warnings.push(`${title} ${body}`);
            },
        };
        shelf.put = async (context, store, key, bytes) => {
            if (key === 'dev' && disks.get('dev') === 'replacement' && !disks.has(spare)) {
                throw new Error('write refused');
            }
            await put(context, store, key, bytes);
        };
        const result = await setup.rebuild();
        const cleaned = await cleanup(setup);
        // Then - the answer agrees with cleanup and the old disk is gone
        expect(result).toStrictEqual([
            0,
            '{"id":"dev","name":"Workshop","state":"stopped","disk":40}\n',
            '',
        ]);
        expect(warnings).toStrictEqual(['Replacement kept dev: write refused']);
        expect(cleaned).toStrictEqual([0, '{"deleted":[],"running":[]}\n', '']);
        expect(disks).toStrictEqual(new Map([['dev', 'replacement']]));
    });

    test('housekeeping after removal warns without inviting a second rebuild', async () => {
        // Given - the disk is gone before cleanup fails
        const setup = await prepared(false);
        const { technology, host, context, controller } = setup;
        const warnings: string[] = [];
        host.forget = {
            forget: async () => {
                await Promise.resolve();
            },
            warn: (title, body) => {
                warnings.push(`${title} ${body}`);
            },
        };
        const remove = technology.delete.bind(technology);
        technology.delete = async (given, name) => {
            await remove(given, name);
            controller.abort();
            throw new Error('console cleanup failed');
        };
        const result = await setup.rebuild();
        const [kept] = await host.book.get(context, 'dev');
        // Then - removal committed and the requested mark returned
        expect(result[0]).toBe(0);
        expect(warnings).toStrictEqual([`Original disk removed ${spare}: console cleanup failed`]);
        expect(kept?.ephemeral).toBe(true);
        expect(setup.disks).toStrictEqual(new Map([['dev', 'replacement']]));
    });
});
