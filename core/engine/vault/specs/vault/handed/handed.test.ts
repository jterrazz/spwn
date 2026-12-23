import { planning } from '../../../../../kernel/call/call.ts';
import { undoneOf } from '../../../../../kernel/call/undone.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    background,
    recordedOutput,
    recordedTarget,
    recording,
} from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import { presenting } from '../../../../device/contract/presented.ts';
import type { Mac } from '../__setup__/mac.ts';
import { ask, asked, code, handed, list, must, newMac, typed } from '../__setup__/mac.ts';

const context = background();
const here = given(context);
const decoder = new TextDecoder();
const clear = decoder.decode(typed);
const secret = 'deploy-token';
const grant = { secret, to: 'build' };
const revoke = { from: 'build', secret };
const file = '/dev/shm/spwn-next/deploy-token';

async function kept(): Promise<Mac> {
    const mac = newMac();
    await must(mac, 'vault.add', { name: secret });
    return mac;
}

async function granted(): Promise<Mac> {
    const mac = await kept();
    await must(mac, 'vault.grant', grant);
    return mac;
}

function holds(mac: Mac): Uint8Array | undefined {
    return mac.guests.holds.get(`build/${secret}`);
}

// value: the machines an answer of a call says it left, as the command that ends 1 reads them.
function leftOf(mac: Mac, name: string, answer: unknown): string {
    const meta = mac.vault.calls.find((one) => one.meta().name === name)?.meta();
    return undoneOf(meta?.undone, answer)?.message ?? '';
}

describe('handed', () => {
    test('a machine that runs holds the value once its owner accepted, and never before', async () => {
        // Given - a machine that runs, and an owner who has not answered
        const mac = await kept();
        const before: unknown[] = [];
        mac.presence.holding = async () => {
            before.push(holds(mac));
            await Promise.resolve();
        };

        // When - he accepts
        const answer = await must(mac, 'vault.grant', grant);
        const listing = await list(mac);

        // Then - it holds the value, and he is told where a program reads it
        expect([before, holds(mac)]).toStrictEqual([[undefined], typed]);
        expect(answer).toStrictEqual({
            note: 'build holds it in its memory now, and again each time Spwn starts it',
            secret,
            to: 'build',
            use: `DEPLOY_TOKEN="$(cat ${file})" your-program`,
        });
        expect(listing.secrets.map((one) => [one.granted, one.file])).toStrictEqual([
            [['build'], file],
        ]);
    });

    test('a stopped machine is asked nothing, and holds the value once it started', async () => {
        // Given - build stopped
        const mac = await kept();
        mac.guests.off.add('build');

        // When - it is approved, then started twice
        const answer = await must(mac, 'vault.grant', grant);
        const quiet = mac.guests.asked.length;
        mac.guests.off.clear();
        const first = await handed(mac, 'build', secret);
        const second = await handed(mac, 'build', secret);

        // Then - each start handed it, and nothing was asked of the machine before
        expect([quiet, first, second]).toStrictEqual([0, typed, typed]);
        expect(JSON.stringify(answer)).toContain('build is stopped');
    });

    test('a machine Spwn cannot prove, one whose memory reaches a disk, one of another system and one that is silent are refused before anybody is asked', async () => {
        // Given - what is wrong with each
        const wrong: readonly ((guests: Mac['guests']) => void)[] = [
            (guests) => {
                guests.unproved.add('build');
            },
            (guests) => {
                guests.systems.set('build', 'macos');
            },
            (guests) => {
                guests.status = 73;
            },
            (guests) => {
                guests.failing = new Error(`it wrote ${clear}`);
            },
        ];

        // When - each is approved, planned and run
        const seen = [];
        const said: string[] = [];
        for (const spoil of wrong) {
            const mac = await kept();
            spoil(mac.guests);
            const plan = await ask(mac.vault.calls, planning(here), 'vault.grant', grant);
            const { error } = await asked(mac, 'vault.grant', grant);
            const listing = await list(mac);
            seen.push([
                code(plan.error),
                code(error),
                mac.presence.asked.length,
                listing.secrets[0]?.granted,
            ]);
            said.push(Bun.inspect([plan.error, error]));
        }

        // Then - each by its rule, with no sheet shown and no approval kept
        expect(seen).toStrictEqual([
            ['vault.unproved-machine', 'vault.unproved-machine', 0, []],
            ['vault.unfit-machine', 'vault.unfit-machine', 0, []],
            ['vault.unfit-machine', 'vault.unfit-machine', 0, []],
            ['vault.unreached-machine', 'vault.unreached-machine', 0, []],
        ]);
        expect(said.join('\n')).not.toContain(clear);
    });

    test('a guest swapped for another while the keychain is read is handed nothing', async () => {
        // Given - build approved, and another guest that takes its place during the read
        const mac = await granted();
        const open = mac.keychain.open.bind(mac.keychain);
        mac.keychain.open = async (at, item) => {
            mac.guests.unproved.add('build');
            return await open(at, item);
        };
        const words = mac.guests.asked.length;

        // When - it starts
        const got = await handed(mac, 'build', secret);

        // Then - no command was even run in it
        expect([got, mac.guests.asked.length]).toStrictEqual([undefined, words]);
    });

    test('the vault keeps no copy of a value it handed, whether the machine took it or not', async () => {
        // Given - build approved, and every value the keychain opens
        const mac = await granted();
        const opened: Value[] = [];
        const open = mac.keychain.open.bind(mac.keychain);
        mac.keychain.open = async (at, item) => {
            const value = await open(at, item);
            opened.push(value);
            return value;
        };

        // When - it starts well, then answers nothing
        await mac.vault.started(context, 'build');
        mac.guests.failing = new Error('gone');
        await mac.vault.started(context, 'build');

        // Then - what was opened and what each command was handed hold nothing
        const left = [...opened, ...mac.guests.inputs].map((value) => value.empty());
        expect(left).toStrictEqual([true, true, true, true, true]);
    });

    test('an approval whose value did not arrive stands, says why, and is no success', async () => {
        // Given - a machine that stops answering once the owner accepted
        const mac = await kept();
        mac.presence.holding = async () => {
            mac.guests.failing = new Error('gone');
            await Promise.resolve();
        };

        // When - it is approved, then starts again
        const answer = await must(mac, 'vault.grant', grant);
        mac.guests.failing = undefined;
        const later = await handed(mac, 'build', secret);

        // Then - the answer names what to do, and the approval served at the next start
        expect(JSON.stringify(answer)).toContain('build does not hold the value yet');
        expect(leftOf(mac, 'vault.grant', answer)).toContain('build');
        expect(later).toStrictEqual(typed);
    });

    test('a revocation and a removal delete the copy, and a new value under the name needs a new approval', async () => {
        // Given - two machines that hold the value
        const mac = await granted();
        await must(mac, 'vault.grant', { secret, to: 'web' });

        // When - one is revoked, then the secret is removed and added again
        const answer = await must(mac, 'vault.revoke', revoke);
        const one = [...mac.guests.holds.keys()];
        const removed = await must(mac, 'vault.remove', { secret });
        const none = [...mac.guests.holds.keys()];
        await must(mac, 'vault.add', { name: secret });
        const again = await handed(mac, 'web', secret);

        // Then - each copy went with its approval
        expect([one, none, again]).toStrictEqual([['web/deploy-token'], [], undefined]);
        expect(JSON.stringify(answer)).toContain('change the secret at its service');
        expect(removed).toStrictEqual({ ended: ['web'], name: secret });
    });

    test.each(['vault.revoke', 'vault.remove'])(
        'a copy that %s could not delete ends the approval all the same, and the answer says so',
        async (name) => {
            // Given - build holds the value and no longer answers
            const mac = await granted();
            mac.guests.failing = new Error('gone');

            // When - it is taken back
            const answer = await must(mac, name, name === 'vault.revoke' ? revoke : { secret });
            mac.guests.failing = undefined;
            const later = await handed(mac, 'build', secret);

            // Then - the next start hands nothing, and the command names the machine to stop
            expect(leftOf(mac, name, answer)).toContain('build');
            expect(later).toBeUndefined();
        },
    );

    test('a revocation cut before its book is written is asked again, and finds the copy', async () => {
        // Given - a memory that fails as the approval is taken out
        const mac = await granted();
        const put = mac.shelf.put.bind(mac.shelf);
        mac.shelf.put = async () => {
            await Promise.resolve();
            throw new Error('interrupted');
        };
        const cut = await asked(mac, 'vault.revoke', revoke);
        mac.shelf.put = put;

        // When - it is asked again
        const second = await asked(mac, 'vault.revoke', revoke);

        // Then - the first said it failed, the second ended it
        expect([cut.error === undefined, second.error, holds(mac)]).toStrictEqual([
            false,
            undefined,
            undefined,
        ]);
    });

    test('a start hands nothing for another device, for a locked keychain or for a machine never approved, and nobody is asked', async () => {
        // Given - build approved, its owner asked once
        const mac = await granted();
        const far = presenting(context, 'ssh-ed25519 AAAA');

        // When - each starts
        mac.guests.forget('build');
        const words = mac.guests.asked.length;
        const said = [
            await mac.vault.started(far, 'build'),
            await mac.vault.started(context, 'web'),
        ];
        mac.keychain.locked = true;
        said.push(await mac.vault.started(context, 'build'));

        // Then - the locked keychain alone is told, in words that name no secret
        expect(said.slice(0, 2)).toStrictEqual([undefined, undefined]);
        expect(said[2]).toContain('keychain is locked');
        expect(said[2]).not.toContain(secret);
        expect([mac.guests.asked.length, holds(mac), mac.presence.asked.length]).toStrictEqual([
            words,
            undefined,
            1,
        ]);
    });

    test('a machine that started while its owner was asked holds the value once he accepts', async () => {
        // Given - build stopped as the question opens
        const mac = await kept();
        mac.guests.off.add('build');
        mac.presence.holding = async () => {
            mac.guests.off.clear();
            await Promise.resolve();
        };

        // When - he accepts, after it started
        const answer = await must(mac, 'vault.grant', grant);

        // Then - it was handed there, and the answer says so
        expect(holds(mac)).toStrictEqual(typed);
        expect(JSON.stringify(answer)).toContain('build holds it in its memory now');
    });

    test('a start never waits for a question of another machine, and the value follows its answer', async () => {
        // Given - build approved, and web's question left open
        const mac = await granted();
        mac.guests.forget('build');
        const answered = Promise.withResolvers<undefined>();
        const opened = Promise.withResolvers<undefined>();
        mac.presence.holding = async () => {
            opened.resolve(undefined);
            await answered.promise;
        };
        const other = must(mac, 'vault.grant', { secret, to: 'web' });
        await opened.promise;

        // When - build starts, then the owner answers
        const said = await mac.vault.started(context, 'build');
        const before = holds(mac);
        answered.resolve(undefined);
        await other;
        await list(mac);
        await mac.vault.unnamed(context, 'nobody@20261130T000000Z');

        // Then - the start was told why, and build holds the value
        expect([said, before]).toStrictEqual([
            'a question of the vault waits for your answer at this Mac',
            undefined,
        ]);
        expect(holds(mac)).toStrictEqual(typed);
    });

    test('a start hands a secret without marking the act that asked it, so its line keeps its words', async () => {
        // Given - build approved, and the act of its start
        const mac = await granted();
        const act = recording(here, 'machines.start');

        // When - the vault hands what it was granted
        await mac.vault.started(act, 'build');

        // Then - that act names no secret, and says nothing of one
        expect([recordedOutput(act), recordedTarget(act)]).toStrictEqual(['', undefined]);
        expect(holds(mac)).toStrictEqual(typed);
    });

    test('the value is in no word of a command, no plan, no answer, no sheet, no failure and no row', async () => {
        // Given - the whole life of a secret, its commands ending well, then badly
        const mac = await kept();
        const said: unknown[] = [];
        for (const status of [0, 75, 76]) {
            for (const [name, input] of [
                ['vault.grant', grant],
                ['vault.list', {}],
                ['vault.revoke', revoke],
            ] as const) {
                const plan = await ask(mac.vault.calls, planning(here), name, input);
                const act = recording(here, name, true);
                mac.presence.holding = async () => {
                    mac.guests.status = status;
                    await Promise.resolve();
                };
                const ran = await ask(mac.vault.calls, act, name, input);
                said.push(plan, ran, recordedOutput(act), held(ran.error)?.said());
            }
            said.push(await mac.vault.started(context, 'build'));
            mac.guests.status = 0;
        }
        const rows = await mac.shelf.all(context);

        // When - all that was said, run and kept is read, by eye, as text and as base64
        const all = Bun.inspect(
            [
                said,
                mac.guests.asked,
                mac.presence.asked,
                rows.map((row) => decoder.decode(row.document)),
            ],
            { depth: 20 },
        );

        // Then - the commands ran, and none of it holds the value
        const forms = [
            clear,
            clear.slice(0, 12),
            Buffer.from(typed).toString('base64'),
            Buffer.from(typed).toString('hex'),
        ];
        expect(mac.guests.asked.length).toBeGreaterThan(6);
        expect(forms.filter((form) => all.includes(form))).toStrictEqual([]);
    });
});
