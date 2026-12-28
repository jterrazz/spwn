import { bind, bindFollow } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { hidden } from '../../../../../kernel/secret/hidden.ts';
import { assertForgot } from '../../../__tests__/device/answers.ts';
import { clock } from '../../../__tests__/device/fake.ts';
import { Key } from '../../../__tests__/device/key.ts';
import { device } from '../../../__tests__/device/lines.ts';
import {
    ask,
    asked,
    blob,
    code,
    families,
    list,
    newMac,
    paired,
    thrown,
} from '../../../__tests__/device/mac.ts';
import { compose } from '../../../composition.ts';
import type { Row } from '../../../contract/device.ts';
import { channelOff, hereOnly, noKey, unknown, unpaired } from '../../../contract/modes.ts';
import { admittedFor, presenting } from '../../../contract/presented.ts';

const context = background();
const encoder = new TextEncoder();

// value: a call a far device may ask, answering `answered` and keeping the device it was admitted for.
function probe(
    name: string,
    far: boolean,
    reached: Row[],
    here?: (input: { readonly destination: string; readonly source: string }) => boolean,
): Handler {
    const inputs = { destination: { how: 'flag' }, source: { how: 'flag', path: true } } as const;
    return bind(
        {
            answers: wire.text(),
            errors: [],
            example: name,
            far,
            here: here ?? ((): boolean => false),
            inputs,
            mark: 'reads',
            name,
            summary: 'a probe',
        },
        async (ctx) => {
            const admitted = admittedFor(ctx);
            if (admitted !== undefined) {
                reached.push(admitted);
            }
            return await Promise.resolve('answered');
        },
    );
}

const texts = wire.map(wire.text());
const lines = wire.document('Lines', { lines: wire.list(texts) });

// value: a declaration of a proof that takes nothing and answers the lines of a journal.
function read(name: string) {
    return {
        answers: lines,
        errors: [],
        example: name,
        inputs: {},
        mark: 'reads',
        name,
        summary: 'a probe',
    } as const;
}

describe('door', () => {
    test('no answer and no stream of any call tells another device the name of a secret, and each line stays', async () => {
        // Given - a phone, a call declared to name a secret, and lines of it that a list and a follow hand out
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone, 'machines');
        const line = { call: 'vault.grant', outcome: 'done', output: 'token', target: 'build' };
        const held = { lines: [line] };
        const answer = async () => await Promise.resolve(held);
        const behind = mac.brick.door([
            bind({ ...read('vault.grant'), secret: true }, answer),
            bind({ ...read('machines.list'), far: true }, answer),
            bindFollow({ ...read('machines.follow'), far: true }, async (_context, _in, each) => {
                each(await answer());
            }),
        ]);

        // When - the phone asks the list, and follows
        const told: unknown[] = [];
        const far = presenting(context, phone);
        for (const name of ['machines.list', 'machines.follow']) {
            const handler = behind.find((one) => one.meta().name === name);
            const out = await handler?.invoke(far, '{}', (document) => {
                told.push(document);
            });
            told.push(out);
        }

        // Then - both hold the line, its outcome, and the sentence in place of each name
        const said = { lines: [{ ...line, output: hidden, target: hidden }] };
        expect(told).toStrictEqual([said, said, undefined]);
    });

    test('testTheLinkIsAnsweredByTheKeyAndTheBookAlone', async () => {
        // Given - a Mac, its signature of a hello, and a Mac with no device key
        const mac = newMac();
        const own = await mac.key.public(context);
        const [line, signature] = await mac.brick.sign(context, encoder.encode('a hello'));
        const other = await new Key().public(context);
        const cases: readonly (readonly [string, string, boolean])[] = [
            [own, 'a hello', true],
            [own, 'another hello', false],
            [other, 'a hello', false],
            [device(), 'a hello', false],
            ['ecdsa-sha2-nistp256 AAAA', 'a hello', false],
        ];
        const bare = compose({ clock, families: () => families, shelf: inProcess() });

        // When - each line is asked whether it proves a message, a mini is paired and named, and the bare Mac signs
        const proved = cases.map(([one, message]) =>
            mac.brick.proves(one, encoder.encode(message), signature),
        );
        const mini = await new Key().public(context);
        await paired(mac, 'mini', mini);
        const named = await mac.brick.named(context, 'mini');
        const laptop = await thrown(async () => await mac.brick.named(context, 'laptop'));
        const unsigned = await thrown(
            async () => await bare.sign(context, encoder.encode('a hello')),
        );

        // Then - this Mac signs with its own key, a signature proves its message for that key alone, and no key signs nothing
        expect(line).toBe(own);
        expect(proved).toStrictEqual(cases.map((one) => one[2]));
        expect([named.name, named.fingerprint !== '', laptop, unsigned]).toStrictEqual([
            'mini',
            true,
            unknown.code,
            noKey.code,
        ]);
    });

    test('testNoDeviceReachesAPathOfTheMacThatAnswers', async () => {
        // Given - a phone paired for the machines, and a far call whose input may name a path of the Mac that answers
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone, 'machines');
        const reached: Row[] = [];
        const behind = mac.brick.door([
            probe('machines.cp', true, reached, (input) => input.source.startsWith('/proof/')),
        ]);
        const far = presenting(given(context), phone);

        // When - the phone asks it with a path of this Mac, then with none
        const path = await ask(behind, far, 'machines.cp', {
            destination: 'build:~/',
            source: '/proof/someone/.zshrc',
        });
        const reachedFirst = reached.length;
        const none = await ask(behind, far, 'machines.cp', {
            destination: 'build:~/b',
            source: 'build:~/a',
        });

        // Then - the path is refused before the handler runs, and the call naming none is answered
        const told = path.error instanceof Error ? path.error.message : '';
        expect([
            code(path.error),
            told.includes('a path of the Mac that answers'),
            reachedFirst,
        ]).toStrictEqual([hereOnly.code, true, 0]);
        expect([none.error, none.out, reached.length]).toStrictEqual([undefined, 'answered', 1]);
    });

    test('testNoDeviceReadsOrChangesWhatThisMacTrusts', async () => {
        // Given - a phone paired for the devices and the machines, and a tablet for every channel
        const mac = newMac();
        const phone = device();
        const tablet = device();
        await paired(mac, 'phone', phone, 'devices,machines');
        await paired(mac, 'tablet', tablet);
        const behind = mac.brick.door(mac.brick.calls);
        const far = presenting(given(context), phone);
        const calls: readonly (readonly [string, unknown])[] = [
            ['devices.list', {}],
            ['devices.show', { device: 'tablet' }],
            ['devices.pair', { key: device(), name: 'laptop' }],
            ['devices.forget', { device: 'tablet' }],
        ];

        // When - the phone asks every call of the book, then the tablet is forgotten at this Mac
        const codes: string[] = [];
        for (const [name, input] of calls) {
            const { error } = await ask(behind, far, name, input);
            codes.push(code(error));
        }
        const listing = await list(mac);
        const reasons = mac.presence.reasons.length;
        const forgot = await asked(mac, 'devices.forget', { device: 'tablet' });
        const admitted = await thrown(
            async () => await mac.brick.admit(context, tablet, 'machines'),
        );

        // Then - each far call is refused here only, nothing changed, and the forgetting at this Mac lands
        expect(codes).toStrictEqual([hereOnly.code, hereOnly.code, hereOnly.code, hereOnly.code]);
        expect([listing.devices.length, reasons]).toStrictEqual([2, 2]);
        assertForgot(forgot.out);
        expect([forgot.error, forgot.out.name, admitted]).toStrictEqual([
            undefined,
            'tablet',
            unpaired.code,
        ]);
    });

    test('testAKeyThisMacDidNotPairIsRefusedOnEveryCall', async () => {
        // Given - a phone paired for the machines, and far calls, a local one, and the book's own calls behind the door
        const mac = newMac();
        const phone = device();
        await paired(mac, 'phone', phone, 'machines');
        const reached: Row[] = [];
        const behind = mac.brick.door([
            probe('machines.list', true, reached),
            probe('needs.list', true, reached),
            probe('machines.reset', false, reached),
            ...mac.brick.calls,
        ]);
        const strangers = [undefined, device(), `ssh-ed25519 ${blob(phone)}AA==`];

        // When - every call is asked with no key, a key never paired and no key at all, then by the phone
        const refused: string[] = [];
        for (const handler of behind) {
            const { name } = handler.meta();
            for (const stranger of strangers) {
                const ctx = stranger === undefined ? context : presenting(context, stranger);
                const { error } = await ask(behind, ctx, name, {});
                const said = code(error);
                refused.push(
                    said === unpaired.code ? '' : `${name} by ${String(stranger)}: ${said}`,
                );
            }
        }
        const off = await ask(behind, presenting(context, phone), 'needs.list', {});
        const local = await ask(behind, presenting(context, phone), 'machines.reset', {});
        const before = reached.length;
        const renamed = `${phone.split(' ')[0] ?? ''} ${blob(phone)} mini-of-someone-else`;
        const answered = await ask(behind, presenting(context, renamed), 'machines.list', {});

        // Then - every stranger is refused, the phone off its channel and here-only, and on it by the book's name
        expect(refused.filter((one) => one !== '')).toStrictEqual([]);
        expect([code(off.error), code(local.error), before]).toStrictEqual([
            channelOff.code,
            hereOnly.code,
            0,
        ]);
        expect([answered.error, answered.out, reached.map((one) => one.name)]).toStrictEqual([
            undefined,
            'answered',
            ['phone'],
        ]);
    });
});
