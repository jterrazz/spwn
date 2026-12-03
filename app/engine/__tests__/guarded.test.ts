import { told } from '@spwn/core/engine/engine';
import type { Handler } from '@spwn/core/kernel/call/call';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { failed } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { hold } from '@spwn/core/kernel/secret/value';

import { guarded, One } from '../guarded.ts';
import { kept } from './__setup__/ground.ts';
import { clear, drawer, drawn, screenedOut, shapes, unknown } from './__setup__/shapes.ts';
import type { Drawn } from './__setup__/shapes.ts';
import { act, settled } from './__setup__/specimens.ts';
import { carrying, holding, holds, surfaces } from './__setup__/surfaces.ts';

// value: the rounds the property runs, each with secrets of every family drawn anew, and the seed they are drawn from.
const rounds = 64;
const seed = 2026;

// value: every secret the property holds as a value: one of each shape the screen names, then each round's secrets
// of every family no shape names, those the screen would catch left out.
function secrets(): readonly Drawn[] {
    const draw = drawer(seed);
    const encoder = new TextEncoder();
    const all = shapes(draw).map((one) => drawn(one.family, encoder.encode(one.words)));
    for (let round = 0; round < rounds; round += 1) {
        all.push(...unknown(draw).filter((one) => !screenedOut(one.text)));
    }
    return all;
}

// invariant: the one property of a secret the engine holds: a call that holds it as a `Value` and puts it in its
// failure, the cause of it, a failure that cause holds, its answer, a watch's documents, a slip of the code, or the
// refusal of the keychain the engine opens, whose `security` says the value back on its errors, whole or in pieces,
// leaves no byte of it on the wire, in what is read back on the other side, in what a face is handed, in the engine's
// log, in the journal, or in the notice told of an act that ended, every act told as one that ran long.
describe('guarded', () => {
    test('testNoSecretHeldAsAValueCrossesTheEngine', async () => {
        // Given - each secret held as a value by every call, asked through the engine as it serves
        const found: string[] = [];
        for (const [at, one] of secrets().entries()) {
            const carried = await surfaces(holding(hold('vault:deploy-token', one.plain)));
            const where = carrying(carried, one.text);
            const control =
                where.length === 0
                    ? {}
                    : await surfaces(holding(hold('vault:deploy-token', undefined)));
            if (where.length > 0 && !holds(Object.values(control).join('\n'), one.text)) {
                const named = `${one.family} ${JSON.stringify(one.text)}`;
                found.push(
                    `seed ${String(seed)}, draw ${String(at)}, ${named}: ${where.join(', ')}`,
                );
            }
        }

        // Then - no surface carries a byte of any of them
        expect(found).toStrictEqual([]);
    });

    test('a secret of any shape the screen names, in clear in a failure, its cause chain or a stack, crosses on no surface', async () => {
        // Given - every shape the screen names, in clear in every way a failure carries words
        const found: string[] = [];
        for (const one of shapes(drawer(seed + 1))) {
            const where = carrying(await surfaces(clear(one.words)), one.plain);
            if (where.length > 0) {
                found.push(`${one.family}: ${where.join(', ')}`);
            }
        }

        // Then - the screen withheld each one on every surface
        expect(found).toStrictEqual([]);
    });

    test('a code a handler not made by bind carries, holding a shape the screen names, reaches neither the log nor a notice', async () => {
        // Given - a handler written by hand that fails with a code holding each shape, an act that ran long
        const found: string[] = [];
        for (const one of shapes(drawer(seed + 2))) {
            const mode = new Mode({
                code: one.words,
                repair: 'ask it again',
                type: failed,
                when: 'the tool refused',
            });
            const base = act('by-hand', async () => await Promise.resolve({}));
            const byHand: Handler = {
                invoke: async () => {
                    await Promise.resolve();
                    throw mode.of('the tool refused');
                },
                meta: () => base.meta(),
            };
            const log = kept();
            const notices: string[] = [];
            const [handler] = guarded(new One(), background(), {
                calls: [byHand],
                ended: (name, took, error) => {
                    notices.push(JSON.stringify(told(name, 3_600_000 + took, error)));
                },
                log,
                now: () => 0,
            });
            const asking = given(background());
            await settled(handler?.invoke(asking, '{}'));
            const where = carrying(
                { "the engine's log": log.lines(), 'the notices': notices.join('\n') },
                one.plain,
            );
            if (where.length > 0) {
                found.push(`${one.family}: ${where.join(', ')}`);
            }
        }

        // Then - neither carries a byte of any of them
        expect(found).toStrictEqual([]);
    });
});
