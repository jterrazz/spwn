import { heardOf, serve } from '@spwn/core/kernel/command/wire';
import {
    background,
    managerOutput,
    recording,
    recordTarget,
} from '@spwn/core/kernel/confirmation/context';
import { failed } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';
import { inProcess } from '@spwn/core/kernel/record/process';
import { compose } from '@spwn/primitives/journal';
import { isDeepStrictEqual } from 'node:util';
import { describe, expect, test } from 'vitest';

import { person, pipe, write } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { present } from '../../../presentation/presenter/presenters.ts';

const failure = new Mode({
    code: 'plugins.step-failed',
    type: failed,
    when: 'a step failed',
    repair: 'retry',
});
const time = () => new Date('2026-01-01T00:00:00Z');
const at = time().toISOString().replace('.000', '');
const metadata = {
    at,
    call: 'plugins.install',
    outcome: 'failed',
    failure: failure.code,
    sentence: 'a step failed',
};
const notice = 'Manager output withheld for safety.';

async function roundTrip(output: string, description?: string) {
    const context = recording(background(), metadata.call);
    const shelf = inProcess();
    const journal = compose(shelf, time);
    managerOutput(context, { output });
    if (description !== undefined) {
        recordTarget(context, metadata.call, description);
    }
    const { code, repair, type, when } = failure;
    const reason = new Mode({ code, repair, type, when: description ?? when });
    await journal.keep(context, metadata.call, reason.of('demo'));
    const original = await shelf.all(context);
    await compose(shelf, time).keep(background(), 'machine.start', undefined);
    const stored = await shelf.all(context);
    const bytes = new TextDecoder().decode(stored[0]?.document);
    const request = new TextEncoder().encode('{"call":"journal.show","input":{}}\n');
    let sent = false;
    let wire = '';
    await serve(
        background(),
        {
            read: async () => {
                const next = sent ? undefined : request;
                sent = true;
                return await Promise.resolve(next);
            },
            write: (data) => {
                wire += new TextDecoder().decode(data);
            },
        },
        journal.calls.filter((call) => call.meta().far),
    );
    const heard = heardOf(wire.trim());
    if (heard.kind !== 'answer') {
        throw new Error('missing remote answer');
    }
    const view = present('journal.show', heard.answer);
    if (view === undefined) {
        throw new Error('missing journal view');
    }
    return {
        bytes,
        wire,
        first: new TextDecoder().decode(original[0]?.document),
        answer: heard.answer,
        forms: [write(person, view), write(pipe, view)],
    };
}

function same(result: Awaited<ReturnType<typeof roundTrip>>, output: string): boolean {
    const expected = { ...metadata, output };
    return (
        result.first === result.bytes &&
        JSON.stringify(JSON.parse(result.bytes)) ===
            JSON.stringify({ kind: 'journal-line', ...expected }) &&
        isDeepStrictEqual(result.answer, {
            lines: [expected, { at, call: 'machine.start', outcome: 'done' }],
            damaged: [],
        })
    );
}

const lineBreaks = ['\r', '\r\n', '\n', '\u0085', '\u2028', '\u2029', '\u000B', '\f'];

async function concealed(): Promise<void> {
    // Given - a credential interrupted by formatting, colour or control codes
    const colour = '\u001B[36m';
    const reset = '\u001B[0m';
    const sample = 'short-demo';
    const cases = [
        `${colour}Authorization:${reset} Bearer ${sample}`,
        `Authorization: Bearer short-${colour}demo${reset}`,
        `?to${colour}ken${reset}=${sample}`,
        `?to\u009B31mken\u009B0m=${sample}`,
        `Author\u001B]0;title\u0007ization: Bearer ${sample}`,
        `Author\u009D0;title\u009Cization: Bearer ${sample}`,
        `Auth\u001B]8;;link\u001B\\orization: Bearer ${sample}`,
        ...lineBreaks.map((sep) => `Authorization:${sep}Bearer ${sample}`),
        `Auth\u001B(Borization: Bearer ${sample}`,
        `\u001B]0;Authorization: Bearer ${sample}\u0007`,
    ];
    const failures: number[] = [];

    // When - replay each formatted value through the journal
    for (const [index, text] of cases.entries()) {
        const result = await roundTrip(`${text}\nnext line`);
        if (
            !same(
                result,
                text.startsWith('Authorization:\n')
                    ? 'Authorization:\nBearer withheld\nnext line'
                    : notice,
            ) ||
            result.first.includes(sample) ||
            result.bytes.includes(sample) ||
            result.wire.includes(sample)
        ) {
            failures.push(index);
        }
    }

    // Then - none of the disguised credentials reaches the stored act or the remote reader
    expect(failures).toStrictEqual([]);
}

function inert(forms: readonly string[], output: string): boolean {
    const expected = Array.from(output, (c) => {
        if (c === '\n') {
            return '\n  | ';
        }
        return /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(c)
            ? String.raw`\u{${(c.codePointAt(0) ?? 0).toString(16)}}`
            : c;
    }).join('');
    return forms.every((form) => form.includes(`| ${expected}`));
}

const spaces = [
    '\t',
    '\u00A0',
    '\u1680',
    ...Array.from({ length: 11 }, (_, i) => String.fromCodePoint(0x20_00 + i)),
    '\u202F',
    '\u205F',
    '\u3000',
];
const formats = ['\u200B', '\u200C', '\u200D', '\u2060', '\uFEFF', '\u00AD', '\u202E', '\u2066'];

function variants(mark: string): string[] {
    return [
        `Auth${mark}orization: Bearer `,
        `Authorization${mark}: Bearer `,
        `Authorization:${mark}Bearer `,
        `Authorization: Bearer${mark}`,
        `?to${mark}ken=`,
        `?token${mark}=`,
        `?token=${mark}`,
    ];
}

async function unicode(): Promise<void> {
    // Given - lookalike punctuation and hidden spaces in credentials alongside harmless Unicode
    const sample = 'short-demo';
    const cases = [
        ...[...spaces, ...formats].flatMap(variants),
        'Ａｕｔｈｏｒｉｚａｔｉｏｎ: Bearer ',
        'Authorization： Ｂｅａｒｅｒ ',
        '?ｔｏｋｅｎ=',
        '？token＝',
    ];
    const failures: number[] = [];

    // When - send both kinds through the journal
    for (const [index, prefix] of cases.entries()) {
        for (const name of [prefix, `\u001B[36m${prefix}\u001B[0m`]) {
            const result = await roundTrip(`${name}${sample}\nnext line`);
            const outputs = [result.first, result.bytes, result.wire, ...result.forms];
            if (!same(result, notice) || outputs.some((text) => text.includes(sample))) {
                failures.push(index);
            }
        }
    }
    const clean = `ＡＢＣ${spaces.join('')}${formats.join('')}done`;
    const result = await roundTrip(clean);

    // Then - credentials stay hidden and harmless text survives storage and display
    expect([failures, same(result, clean), inert(result.forms, clean)]).toStrictEqual([
        [],
        true,
        true,
    ]);
}

async function characters(): Promise<void> {
    // Given - controls, separators and reserved code points occur inside manager output
    const codes = [
        ...Array.from({ length: 32 }, (_, n) => n),
        ...Array.from({ length: 33 }, (_, n) => n + 127),
        0x20_28,
        0x20_29,
        0xff_fe,
        0xff_ff,
    ];
    const failures: number[] = [];

    // When - journal two entries at the same rank and read them back
    for (const code of codes) {
        const input = `one${String.fromCodePoint(code)}two`;
        const result = await roundTrip(input);
        const escape = String.raw`\u` + code.toString(16).padStart(4, '0');
        if (!same(result, input) || !result.bytes.includes(escape) || !inert(result.forms, input)) {
            failures.push(code);
        }
    }

    // Then - each value survives both entries and prints without turning into terminal instructions
    expect(failures).toStrictEqual([]);
}

async function fixtures(): Promise<void> {
    // Given - terminal escapes, Unicode text and isolated surrogate halves
    const cases = [
        'install\u001B[2J\rover\u009B31m\u0007\t\nmachines.create done',
        '\\n\\u009b\uFEFF\u{1F9EA}\u202E',
        'x\uD800x',
        'x\uDFFFx',
    ];
    const failures: number[] = [];

    // When - store and read each entry through the journal
    for (const [index, input] of cases.entries()) {
        const result = await roundTrip(input);
        const expected = input.isWellFormed() ? input : notice;
        if (!same(result, expected) || !inert(result.forms, expected)) {
            failures.push(index);
        }
    }

    // Then - valid text survives and each broken scalar leaves a safe notice on the failed act
    expect(failures).toStrictEqual([]);
}

async function descriptions(): Promise<void> {
    // Given - credential assignments embedded in ordinary descriptions and targets
    const sample = 'short-demo';
    const cases = [
        ...[' ', ...spaces, ...formats].flatMap(variants),
        'Authorization: Basic ',
        'Authorization: Bearer ',
        '?token=',
        '&client_secret=',
        'https://bot:short-demo@host/',
        `ghp_${'a'.repeat(40)} `,
        'Ａｕｔｈｏｒｉｚａｔｉｏｎ: Bearer ',
        '？token＝',
        'Auth\u001B[36morization: Bearer ',
        '?to\u009B31mken=',
        ...lineBreaks.map((sep) => `Authorization:${sep}Bearer `),
    ];
    const expected = { at, call: 'plugins.install', outcome: 'failed', failure: failure.code };
    const failures: number[] = [];

    // When - write each failed install and read it back over the link
    for (const [index, prefix] of cases.entries()) {
        const result = await roundTrip('', prefix + sample);
        if (
            result.first !== JSON.stringify({ kind: 'journal-line', ...expected }) ||
            result.bytes !== result.first ||
            result.wire.includes(sample) ||
            !isDeepStrictEqual(result.answer, {
                lines: [expected, { at, call: 'machine.start', outcome: 'done' }],
                damaged: [],
            })
        ) {
            failures.push(index);
        }
    }

    // Then - every stored and remote act keeps the failure and drops its sensitive details
    expect(failures).toStrictEqual([]);
}

describe('journal', () => {
    test('an act a machine asked is shown in words that name it', () => {
        // Given - a start dev asked, as the journal answers it
        const line = {
            at,
            call: 'machines.start',
            outcome: 'done',
            says: 'machine dev started tmp-build',
        };

        // When - the command draws it
        const view = present('journal.show', { damaged: [], lines: [line] });

        // Then - both forms say it
        expect(view && write(person, view)).toContain('machine dev started tmp-build');
        expect(view && write(pipe, view)).toContain('machine dev started tmp-build');
    });

    test(
        'a concealed credential in a target or sentence reaches neither storage nor a remote reply',
        descriptions,
    );

    test('changes in Unicode typography cannot conceal a header or query credential', unicode);

    test('formatting cannot conceal a credential in storage or a remote reply', concealed);

    test(
        'every control, separator and forbidden BMP ending survives a rank collision, remote read and both terminal forms',
        characters,
    );

    test(
        'the CLI fixture and Unicode text round-trip, and invalid scalars retain the failed act',
        fixtures,
    );
});
