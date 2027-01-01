import { settled } from '@spwn/test/double';

import { completionOf } from '../../../engine/engine/contract/completion.ts';
import {
    operationsCancelOf,
    operationsFollowOf,
    operationsListOf,
    operationsWatchOf,
} from '../../../engine/engine/contract/operations.ts';
import { bind } from '../../../kernel/call/call.ts';
import type { Handler, Meta } from '../../../kernel/call/call.ts';
import { planning } from '../../../kernel/call/planning.ts';
import { operating, operatingOn } from '../../../kernel/command/operation.ts';
import { background } from '../../../kernel/confirmation/context.ts';
import { released } from '../__setup__/machines.ts';
import { asking, dev } from './__setup__/asking.ts';
import { full, inputs, planted, secrets } from './__setup__/planted.ts';
import { applied, manages, scoped } from './__setup__/scoped.ts';

const nothing = async (): Promise<never> =>
    await Promise.reject(new Error('the proof asks the stub'));

// value: the words of the proof that stand in a text and no machine may read.
function leaked(text: string): readonly string[] {
    return secrets.filter((one) => text.toLowerCase().includes(one.toLowerCase()));
}

// value: dev, which may manage, and every call some scope opens, each answering what the proof plants.
async function opened() {
    const on = await scoped(manages, [
        { name: 'dev', running: false },
        { by: dev.creation, name: 'lab', running: false },
    ]);
    await applied(on);
    const declared = [
        ...on.calls,
        bind(completionOf, nothing),
        bind(operationsListOf, nothing),
        bind(operationsWatchOf, nothing),
        bind(operationsFollowOf, nothing),
        bind(operationsCancelOf, nothing),
    ];
    const metas = new Map<string, Meta>();
    for (const meta of declared.map((handler) => handler.meta())) {
        if (typeof meta.scope === 'object') {
            metas.set(meta.name, meta);
        }
    }
    return { metas, on };
}

function answering(meta: Meta, invoke: Handler['invoke']): Handler {
    return { invoke, meta: () => meta };
}

afterEach(settled);

describe('hidden', () => {
    afterEach(released);

    test('no answer a machine may read holds a path, an address, a secret or a name of the Mac', async () => {
        // Given - every opened call, whose whole document holds each of them in every field that could
        const { metas, on } = await opened();
        const { through } = asking(on);

        // When - dev asks each, and reads its answer, its documents and the lines it is told while it waits
        const read = new Map<string, string>();
        for (const [name, meta] of metas) {
            const told: unknown[] = [];
            const handler = answering(meta, async (context, _raw, each) => {
                operating(context)?.(full['operations.follow']);
                each?.(full[name]);
                return await Promise.resolve(full[name]);
            });
            const push = (one: unknown): void => {
                told.push(one);
            };
            const line = operatingOn(background(), push);
            const answer = await through(handler, inputs[name] ?? {}, push, line);
            read.set(name, `${answer} ${JSON.stringify(told)}`);
        }

        // Then - each call was planted and answered, and none of the words left
        expect([...metas.keys()].toSorted()).toStrictEqual(Object.keys(full).toSorted());
        expect(
            [...metas.keys()].filter((name) => leaked(JSON.stringify(full[name])).length === 0),
        ).toStrictEqual(['machines.logs', 'engine.completion']);
        expect([...read].filter(([, text]) => text.includes('engine.'))).toStrictEqual([]);
        expect([...read].filter(([, text]) => leaked(text).length > 0)).toStrictEqual([]);
    });

    test('no failure and no plan a machine may read holds them either, nor sends it to the doctor, and the log of the Mac does', async () => {
        // Given - every opened call, which fails in each way it declares and in one it does not
        const { metas, on } = await opened();
        const log: string[] = [];
        const charged: string[] = [];
        const { through } = asking(on, dev, log, charged);
        const read: string[] = [];
        const explained: string[] = [];

        // When - dev asks each once per failure, then for its plan
        for (const [name, meta] of metas) {
            const whole = typeof meta.scope === 'object' ? meta.scope.explains : [];
            const told = meta.errors.filter((mode) => whole.some((one) => one.mode === mode));
            const untold = meta.errors.filter((mode) => !told.includes(mode));
            explained.push(...told.map((mode) => `${name} ${mode.code}`));
            const failures = [
                new Error(planted),
                ...untold.map((mode) => mode.because(planted, new Error(planted))),
            ];
            for (const failure of failures) {
                const failing = answering(meta, async () => await Promise.reject(failure));
                read.push(await through(failing, inputs[name] ?? {}));
            }
            const plans = answering(
                meta,
                async () => await Promise.resolve({ steps: [planted], writes: [planted] }),
            );
            const plan = planning(background());
            if (!meta.watch && !meta.follows) {
                read.push(await through(plans, inputs[name] ?? {}, undefined, plan));
            }
        }

        // Then - none of the words left but of the failures said whole, whose words are names and sizes, and the owner reads them all on the Mac, each line charged to dev
        expect(
            read.filter((text) => leaked(text).length > 0 || /\bdoctor\b/u.test(text)),
        ).toStrictEqual([]);
        const first = read[0]?.includes('engine.untold-failure');
        expect([read.length > metas.size * 2, first]).toStrictEqual([true, true]);
        expect(explained.toSorted()).toStrictEqual([
            'machines.create machine.low-space',
            'machines.create machine.over-mac',
            'machines.delete confirmation.changed',
            'machines.delete machine.not-ours',
            'machines.delete machine.unproved',
            'machines.restart machine.no-memory',
            'machines.restart machine.two-macs',
            'machines.start machine.no-memory',
            'machines.start machine.two-macs',
        ]);
        expect([log.length > metas.size, ...new Set(charged)]).toStrictEqual([true, dev.creation]);
        expect(log.every((line) => leaked(line).length === secrets.length)).toBe(true);
    });

    test('what the machines of this Mac really answer holds no folder of it', async () => {
        // Given - dev, which may manage
        const { on } = await opened();
        const { calls } = asking(on);

        // When - it asks what reads, and starts lab
        const read = [
            await calls('machines.list'),
            await calls('machines.show', { name: 'lab' }),
            await calls('machines.start', { name: 'lab' }),
            await calls('machines.ssh', { machine: 'lab' }),
            await calls('images.list'),
            await calls('engine.status'),
        ];

        // Then - each answers, with no path in it beside the public key of the machine it enters
        const said = read.map((text) => text.replace(/"ssh-ed25519 [A-Za-z0-9+/=]+"/u, '""'));
        expect(read.filter((text) => !text.startsWith('{'))).toStrictEqual([]);
        expect(said.filter((text) => /\/|\d+\.\d+\.\d+\.\d+/u.test(text))).toStrictEqual([]);
    });
});
