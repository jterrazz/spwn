import type { Meta } from '../../call/call.ts';
import { fielded, shaped, always } from '../../schema/shape.ts';
import { wire } from '../../schema/schema.ts';
import { compare, Hello, mark, sentence } from '../channel.ts';
import type { Description } from '../channel.ts';
import {
    buildA,
    described,
    gone,
    greeting,
    hello,
    meta,
    named,
    numbered,
    replacing,
    routed,
    seeded,
} from './__setup__/build.ts';

function exchanged(metas: readonly Meta[]): ReadonlyMap<string, Description> {
    return new Map(described(metas).map((d) => [d.channel, d]));
}

function only(channel: string, held: string): Hello {
    return new Hello({
        build: { commit: '', version: '' },
        channels: new Map([[channel, held]]),
        guards: [],
        link: '',
        needs: new Map(),
        spwn: 1,
    });
}

describe('sentence', () => {
    test('testTheSentenceSaysWhereTwoBuildsDiffer', () => {
        // Given - build A, and builds that differ from it by a field, a failure, a type, a call, a channel or a guard
        const routedA = replacing(buildA(), meta('example.read', 'Read the greeting.', routed, gone));
        const secrets = replacing(
            buildA(),
            meta('vault.list', 'List.', wire.document('', { kind: wire.text(), name: wire.text() })),
        );
        const ungone = replacing(buildA(), meta('example.read', 'Read the greeting.', greeting));
        const first = buildA().slice(0, 1);
        const cases: Readonly<
            Record<string, readonly [readonly Meta[], readonly Meta[], string, string]>
        > = {
            'a call there': [
                first,
                [...first, meta('example.list', 'List.', greeting)],
                '',
                'Mac mini: Example is off between these two Macs (`example.list` is there, not here); everything else works.',
            ],
            'a channel off with what needs it': [
                buildA(),
                ungone,
                '',
                'Mac mini: Example is off between these two Macs (`example.read` fails with `example.gone` here, not there), and Notes and Shelves are off with it; everything else works.',
            ],
            'a channel that build lacks': [
                buildA(),
                buildA().slice(1),
                '',
                'Mac mini: Example, Notes and Shelves are off between these two Macs (Example: it is not in that build; Notes: it needs nothing there, `example` here; Shelves: it needs `notes` there, `example`, `notes` here); everything else works.',
            ],
            'a failure code': [
                first,
                replacing(first, meta('example.read', 'Read the greeting.', greeting)),
                '',
                'Mac mini: Example is off between these two Macs (`example.read` fails with `example.gone` here, not there); everything else works.',
            ],
            'a field here': [
                routedA.slice(0, 1),
                first,
                '',
                'Mac mini: Example is off between these two Macs (`example.read` answers `to` here, not there); everything else works.',
            ],
            'a field there': [
                first,
                routedA.slice(0, 1),
                '',
                'Mac mini: Example is off between these two Macs (`example.read` answers `to` there, not here); everything else works.',
            ],
            'a guard': [
                buildA(),
                secrets,
                '',
                'Mac mini: the link is refused: Vault differs between these two Macs (`vault.list` answers `kind` there, not here); nothing passes until both run the same Vault.',
            ],
            'a tripped channel': [
                buildA(),
                buildA(),
                'shelves',
                'Mac mini: Shelves is off between these two Macs (a message of it was not the document its mark promised); everything else works.',
            ],
            'a type': [
                first,
                replacing(first, meta('example.read', 'Read the greeting.', numbered, gone)),
                '',
                'Mac mini: Example is off between these two Macs (`example.read` answers `greeting` as number there, as text here); everything else works.',
            ],
            'the same build': [
                buildA(),
                buildA(),
                '',
                'Mac mini: everything works between these two Macs.',
            ],
        };
        const relinked = new Hello({ ...hello('0.43.0', buildA()), link: 'sha256:another' });
        const here = hello('0.42.0', buildA());

        // Then - each says the other computer, each channel off with where it differs, and that the rest works
        for (const [does, [mine, theirs, trip, says]] of Object.entries(cases)) {
            const one = hello('0.42.0', mine);
            const other = hello('0.43.0', theirs);
            const verdict = trip === '' ? compare(one, other) : compare(one, other).trip(trip);
            expect([
                does,
                sentence('Mac mini', one, other, verdict, exchanged(mine), exchanged(theirs)),
            ]).toStrictEqual([does, says]);
        }
        expect(
            sentence('Mac mini', here, relinked, compare(here, relinked), new Map(), new Map()),
        ).toBe(
            'Mac mini: the link is refused: the two builds do not say hello the same way (Spwn 0.43.0 (c0ffee0) there, 0.42.0 (c0ffee0) here); nothing passes until both run the same build.',
        );
    });

    test('testTheSentenceNamesAFieldWhereItIs', () => {
        // Given - 300 random fields, each added to the answer of one side or the other
        const random = seeded(3011);

        // Then - a field said to be there is in that build's document alone, and one said here in this one's
        for (let round = 0; round < 300; round += 1) {
            const key = `f${String(random(50))}`;
            const where = random(2) === 0 ? 'here' : 'there';
            const base = named(described(buildA()), 'example');
            const [call] = base.calls;
            if (call === undefined) {
                throw new Error('example holds no call');
            }
            const added: Description = {
                ...base,
                calls: [
                    {
                        ...call,
                        answers: shaped(call.answers.form, {
                            ...call.answers,
                            fields: [...call.answers.fields, fielded(key, shaped('text'), always)],
                        }),
                    },
                ],
            };
            const mine = where === 'here' ? added : base;
            const theirs = where === 'here' ? base : added;
            const one = only('example', mark(mine));
            const other = only('example', mark(theirs));
            const said = sentence(
                'Mac mini',
                one,
                other,
                compare(one, other),
                new Map([['example', mine]]),
                new Map([['example', theirs]]),
            );
            const elsewhere = where === 'here' ? 'there' : 'here';
            expect(said).toContain(`\`example.read\` answers \`${key}\` ${where}, not ${elsewhere}`);
        }
    });
});
