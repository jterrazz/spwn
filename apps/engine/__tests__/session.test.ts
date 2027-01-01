import type { Dialled } from '@spwn/core/kernel/command/lines';

import { most } from '../door.ts';
import { dev, lab } from './support/doored.ts';
import { Far, hostKey, sessioned } from './support/sessioned.ts';

const encoder = new TextEncoder();
const login = encoder.encode('a signature of its host key');

// value: every byte a machine read of its connection until it ended.
async function rest(machine: Dialled): Promise<Buffer> {
    const held: Uint8Array[] = [];
    for (let chunk = await machine.read(); chunk !== undefined; chunk = await machine.read()) {
        held.push(chunk);
    }
    return Buffer.concat(held);
}

// value: a connection that wrote its first line, and the answer to it.
async function asked(machine: Dialled, line = 'box'): Promise<string> {
    machine.write(encoder.encode(`${line}\n`));
    return Buffer.from((await machine.read()) ?? []).toString();
}

const ticks = async (): Promise<void> => {
    await Bun.sleep(5);
};

// value: what a connection left open says of itself.
async function quiet(): Promise<string> {
    await Bun.sleep(100);
    return 'stands';
}

// value: everything a machine reads of a new connection, once it wrote a line on it.
async function told(on: ReturnType<typeof sessioned>, line: string): Promise<string> {
    const machine = on.engine();
    machine.write(encoder.encode(line));
    return Buffer.from((await machine.read()) ?? []).toString();
}

// value: a machine whose command in another was cut, its login signed before or not yet, and a fresh connection to the agent.
async function wasCut(signed: boolean) {
    const on = sessioned(new Far([login]));
    const machine = on.pipe();
    machine.write(encoder.encode('box\n'));
    await machine.read();
    await machine.read();
    on.agent();
    const [signs] = on.signed;
    const before = signed && (await signs?.(hostKey, login, true));
    on.cut();
    await machine.read();
    await Bun.sleep(5);
    on.agent();
    return { before, on, signs: on.signed.at(-1) };
}

describe('session', () => {
    test('a machine the gate refuses reads why, and nothing was read of the other nor dialled', async () => {
        // Given - a gate that is shut
        const on = sessioned();
        on.gate.open = false;

        // When - dev opens a session
        const machine = on.pipe();
        const said = await asked(machine);
        const after = await rest(machine);

        // Then - it reads the refusal and the end, and the journal holds it for the other machine
        expect(said).toContain('"code":"specimen.inner"');
        expect(after).toHaveLength(0);
        expect([on.ran, on.dialled, on.far.carries]).toStrictEqual([[], [], 0]);
        expect(on.kept).toStrictEqual(['dev machines.ssh box specimen.inner']);
    });

    test('a session carries every byte both ways, whatever they are, and ends with the other side', async () => {
        // Given - a machine that answers a megabyte of every byte there is
        const bytes = Uint8Array.from({ length: 65_536 }, (_, at) => (at * 7) % 256);
        const on = sessioned(new Far(Array.from({ length: 16 }, () => bytes)));

        // When - dev opens a session and sends as much, its first bytes with its first line
        const machine = on.pipe();
        machine.write(Buffer.concat([encoder.encode('box\n'), bytes]));
        for (let at = 1; at < 16; at += 1) {
            machine.write(bytes);
        }
        const opening = Buffer.from((await machine.read()) ?? []).toString();
        while (on.far.all().length < 1_048_576) {
            await ticks();
        }
        on.far.stream.push(null);
        const came = await rest(machine);

        // Then - both sides hold the same megabyte, after one empty line
        const whole = Buffer.concat(Array.from({ length: 16 }, () => bytes));
        expect(opening).toBe('{}\n');
        expect(came.equals(whole)).toBe(true);
        expect(on.far.all().equals(whole)).toBe(true);
        expect(on.dialled).toStrictEqual(['192.168.64.9']);
    });

    test('a session is one line of the journal, which names the machine that asked and the other', async () => {
        // Given - a door that lets it
        const on = sessioned();

        // When - dev opens one, and leaves
        const machine = on.pipe();
        await asked(machine);
        machine.close();
        await ticks();

        // Then - one line says it
        expect(on.kept).toStrictEqual(['dev machines.ssh box done']);
        expect(on.far.ended).toBe(true);
    });

    test('a session is cut at once when what let it is over', async () => {
        // Given - a session under way
        const on = sessioned();
        const machine = on.pipe();
        await asked(machine);

        const during = on.far.carries;

        // When - the gate takes it back
        on.cut();
        const after = await rest(machine);
        await ticks();

        // Then - both sides ended, and its door carries a session no more
        expect(after).toHaveLength(0);
        expect(on.far.stream.destroyed).toBe(true);
        expect([during, on.far.carries]).toStrictEqual([1, 0]);
    });

    test('a machine that reads slowly holds back the other, and the engine keeps one piece of it', async () => {
        // Given - a machine that says a hundred pieces, to one that takes none
        const pieces = Array.from({ length: 100 }, () => new Uint8Array(65_536));
        const on = sessioned(new Far(pieces));
        const stuck = Promise.withResolvers<undefined>();
        const machine = on.pipe(dev, async () => {
            await stuck.promise;
        });
        await asked(machine);

        // When - a while goes by
        await Bun.sleep(30);
        const { taken } = on.far;
        stuck.resolve(undefined);

        // Then - no more than what the two buffers hold was read of the other
        expect(taken).toBeLessThan(6);
    });

    test.each(['127.0.0.1', '::1', 'localhost', ''])(
        'a session is never dialled at %j, which is no machine',
        async (address) => {
            // Given - a machine said to be there
            const on = sessioned(new Far(), address);

            // When - dev opens a session
            const said = await asked(on.pipe());

            // Then - it is refused, and nothing was dialled
            expect(said).toContain('"code":"engine.unreached"');
            expect(on.dialled).toStrictEqual([]);
        },
    );

    test.each([
        ['a line longer than any', 'b'.repeat(300)],
        ['nothing in time', ''],
    ])('a connection that says %s is closed unanswered', async (_what, words) => {
        // Given - a door
        const on = sessioned();

        // When - dev says it
        const machine = on.pipe();
        machine.write(encoder.encode(words));
        const said = await rest(machine);

        // Then - it reads the end alone
        expect(said).toHaveLength(0);
        expect([on.ran, on.dialled]).toStrictEqual([[], []]);
    });

    test.each([
        ['what it does there', 'machines.exec box'],
        ['more words than a machine', 'box -v'],
        ['no machine', ''],
    ])('a connection that says %s reads that it is no name of a machine', async (_what, words) => {
        // Given - a door
        const on = sessioned();

        // When - dev says it
        const machine = on.pipe();
        const said = await asked(machine, words);
        const after = await rest(machine);

        // Then - it reads why, then the end, and nothing ran
        expect(said).toContain('"code":"machine.bad-name"');
        expect(after).toHaveLength(0);
        expect([on.ran, on.dialled]).toStrictEqual([[], []]);
    });

    test('a machine opens no more sessions at once than it may watch', async () => {
        // Given - as many sessions of dev as it may open
        const on = sessioned();
        for (let at = 0; at < most.watches; at += 1) {
            await asked(on.pipe());
        }

        // When - dev opens one more, and lab its first
        const said = [await asked(on.pipe()), await asked(on.pipe(lab))];

        // Then - dev is refused, and lab is not
        expect(said[0]).toContain('"failure"');
        expect(said[1]).toBe('{}\n');
    });

    const signature = encoder.encode('the signature of the key of box');

    test('the agent signs for a session that is open, whose host key signed in it, and for nothing else', async () => {
        // Given - a session of dev in which box signed
        const on = sessioned(new Far([signature]));
        const machine = on.pipe();
        await asked(machine);
        await machine.read();
        on.agent();
        on.agent(lab);
        await ticks();
        const [ofDev, ofLab] = on.signed;

        // When - its login is asked, then by another machine, for another key, another signature and none
        const signs = [
            await ofDev?.(hostKey, signature),
            await ofLab?.(hostKey, signature),
            await ofDev?.(hostKey.replace('A', 'B'), signature),
            await ofDev?.(hostKey, encoder.encode('another signature')),
            await ofDev?.(hostKey, new Uint8Array()),
        ];

        // Then - the first alone stands, and both machines are held to logins that name their host and its user
        expect(signs).toStrictEqual([true, false, false, false, false]);
        expect(on.users).toStrictEqual(['admin', 'admin']);
    });

    test('the agent signs one login for each session, however many connections ask it', async () => {
        // Given - a session of dev in which box signed, and two connections to the agent
        const on = sessioned(new Far([signature]));
        const machine = on.pipe();
        await asked(machine);
        await machine.read();
        on.agent();
        on.agent();
        await ticks();
        const [first, second] = on.signed;

        // When - both bind it, then both ask its login at once, and one binds it again
        const signs = [
            await first?.(hostKey, signature),
            await second?.(hostKey, signature),
            ...(await Promise.all([
                first?.(hostKey, signature, true),
                second?.(hostKey, signature, true),
            ])),
            await first?.(hostKey, signature),
        ];

        // Then - one login is signed
        expect(signs).toStrictEqual([true, true, true, false, false]);
    });

    test('the agent asks the gate at each signature, and signs nothing once the session ended', async () => {
        // Given - a session of dev in which box signed, and its agent
        const on = sessioned(new Far([signature]));
        const machine = on.pipe();
        await asked(machine);
        await machine.read();
        on.agent();
        await ticks();
        const [stands] = on.signed;

        // When - the gate shuts, opens again, then the session ends
        on.gate.open = false;
        const shut = await stands?.(hostKey, signature).catch(() => 'refused');
        on.gate.open = true;
        const open = await stands?.(hostKey, signature);
        machine.close();
        await ticks();
        const over = await stands?.(hostKey, signature);

        // Then - it signs while both hold, and only the session is a line of the journal
        expect([shut, open, over]).toStrictEqual(['refused', true, false]);
        expect(on.kept).toStrictEqual(['dev machines.ssh box done']);
    });

    test('the agent signs nothing for a session that ended while the gate judged its login', async () => {
        // Given - a session of dev in which box signed, whose login the gate is judging
        const on = sessioned(new Far([signature]));
        const machine = on.pipe();
        await asked(machine);
        await machine.read();
        on.agent();
        await ticks();
        const judging = Promise.withResolvers<undefined>();
        on.gate.judging = judging.promise;
        const signs = on.signed[0]?.(hostKey, signature, true);

        // When - the session ends, then the gate lets it go on
        machine.close();
        await ticks();
        judging.resolve(undefined);

        // Then - it is not signed
        await expect(signs).resolves.toBe(false);
    });

    test('a connection to the agent ends at once past the bytes one holds, and after the time a login takes', async () => {
        // Given - two connections to the agent
        const on = sessioned();
        const [idle, loud] = [on.agent(), on.agent()];

        // When - one says nothing, the other too much
        loud.write(new Uint8Array(70_000));
        const first = await Promise.race([rest(loud), rest(idle), quiet()]);
        const late = await Promise.race([rest(idle), quiet()]);

        // Then - the loud one is closed long before the time the idle one is closed after
        expect(first).toHaveLength(0);
        expect(late).toBe('stands');
        await expect(rest(idle)).resolves.toHaveLength(0);
    });

    test('what a machine sends to the agent is counted with the rest, whatever connections it opens', async () => {
        // Given - ten connections of dev to the agent
        const on = sessioned();
        const opened = Array.from({ length: 10 }, () => on.agent());

        // When - each brings as much as one may hold
        const ends = async (one: (typeof opened)[number]): Promise<string> => {
            one.write(new Uint8Array(60_000));
            await rest(one);
            return 'cut';
        };
        const said = await Promise.all(
            opened.map(async (one) => await Promise.race([ends(one), quiet()])),
        );

        // Then - those past the bytes of a machine are closed
        expect(said.filter((how) => how === 'cut')).toHaveLength(2);
    });

    // invariant: a command that was cut is asked again only to learn why: the second asking is answered or refused, and
    // starts, opens and signs nothing, whatever the gate says by then.
    test.each([
        ['signed for, then let', { open: true, says: '"machine":"box"', signed: true }],
        ['not signed for yet, then let', { open: true, says: '"machine":"box"', signed: false }],
        ['refused', { open: false, says: '"code":"specimen.inner"', signed: true }],
    ])('a cut command %s as it is asked again opens and signs nothing', async (_, row) => {
        // Given - a command of dev in box, then cut
        const { open, says, signed } = row;
        const { before, on, signs } = await wasCut(signed);
        on.gate.open = open;

        // When - dev asks the same words again, then its agent for a signature
        const said = await told(on, '{"call":"machines.exec","input":{"machine":"box"}}\n');
        const after = await signs?.(hostKey, login, true);

        // Then - it reads the answer, box was dialled once in all, and nothing was signed since the cut
        expect(said).toContain(says);
        expect([before, after]).toStrictEqual([signed, false]);
        expect(on.dialled).toHaveLength(1);
        expect([on.far.carries, on.far.stream.destroyed]).toStrictEqual([0, true]);
    });
});
