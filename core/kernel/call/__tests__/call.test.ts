import { background } from '../../confirmation/context.ts';
import { refused } from '../../failure/failure.ts';
import { from, Mode, unexpected } from '../../failure/mode.ts';
import { wire } from '../../schema/schema.ts';
import {
    ask,
    badInput,
    bind,
    bindPlan,
    brick,
    isPlanning,
    planning,
    reading,
    Router,
    undeclared,
    verb,
} from '../call.ts';
import type { Acts, Confirms, Handler, Input, Inputs, Plan, Reads } from '../call.ts';

const greetInputs = {
    name: { help: 'who is greeted', how: 'argument' },
    voice: { help: 'how loud', how: 'flag' },
} as const satisfies Inputs;

const greeting = wire.document('greeting', { text: wire.text() });

type Greeting = { readonly text: string };

const nobody = new Mode({
    code: 'specimen.nobody',
    repair: 'name someone',
    type: refused,
    when: 'no name was given',
});

const greet: Reads<typeof greetInputs, Greeting> = {
    answers: greeting,
    errors: [nobody],
    example: 'specimen greet ada',
    inputs: greetInputs,
    mark: 'reads',
    name: 'specimen.greet',
    summary: 'Greet someone.',
};

function greeter(fail?: Error): Handler {
    return bind(greet, async (_ctx, input) => {
        if (fail !== undefined) {
            throw fail;
        }
        return { text: `hello ${input.name}` };
    });
}

// value: an input as the core derives it, every mark it does not name false.
function derived(named: Partial<Input> & { readonly name: string }): Input {
    return {
        argument: false,
        help: '',
        many: false,
        on: false,
        optional: false,
        rest: false,
        short: '',
        switch: false,
        ...named,
    };
}

const nothing = async (): Promise<Greeting> => ({ text: '' });

const confirm = (): { consequence: string } => ({ consequence: 'it' });

const plan = async (): Promise<Plan> => ({ steps: [], writes: [] });

const base = {
    answers: greeting,
    errors: [],
    example: 'specimen turn',
    name: 'specimen.turn',
    summary: 'Turn.',
} as const;

// value: whether a declaration of these inputs is bound, or refused when the program is composed.
function binds(inputs: Inputs): boolean {
    try {
        bind({ ...base, inputs, mark: 'reads' }, nothing);
        return true;
    } catch {
        return false;
    }
}

async function codeOf(handler: Handler, raw: string): Promise<string> {
    try {
        await handler.invoke(background(), raw);
        return '';
    } catch (error) {
        return from(error).mode.code;
    }
}

describe('call', () => {
    test('a conditional yes follows the decoded argument, including a folded key', async () => {
        // Given - a local act with a single argument and two choices requiring consent
        const inputs = { name: { how: 'argument' } } as const;
        const yesFor = ['red', 'amber'];
        const handler = bind({ ...base, inputs, mark: 'confirm', confirm, yesFor }, nothing);

        // When - the same input is supplied with and without a case variation
        const codes = await Promise.all(
            ['{"name":"red"}', '{"NAME":"amber"}', '{"name":"green"}'].map(
                async (raw) => await codeOf(handler, raw),
            ),
        );

        // Then - only the declared choices require a yes
        expect(codes).toStrictEqual(['confirmation.needed', 'confirmation.needed', '']);
        expect(handler.meta().yesFor).toStrictEqual(yesFor);
    });

    test('a conditional yes cannot weaken a typed word or depend on an ambiguous input', () => {
        // Given - a declaration asking for a yes on one value
        const inputs = { name: { how: 'argument' } } as const;
        const choice = { ...base, inputs, mark: 'confirm', confirm, yesFor: ['red'] } as const;

        // When - each attempted combination is bound
        const invalid = [
            { ...choice, names: 'name' },
            { ...choice, word: 'erase' },
            { ...choice, erases: 'all', inputs: { all: { how: 'switch' } } },
            { ...choice, inputs: greetInputs },
            { ...choice, inputs: {} },
            { ...choice, inputs: { name: { how: 'flag' } } },
            { ...choice, inputs: { name: { how: 'argument-optional' } } },
            { ...choice, inputs: { name: { how: 'words' } } },
            { ...choice, yesFor: [] },
            { ...choice, yesFor: [''] },
        ] as const;

        // Then - composition refuses each before any call could run
        for (const declaration of invalid) {
            expect(() => bind(declaration, nothing)).toThrow('conditional yes');
        }
    });

    test('testTheInputsAreDerivedFromTheInputType', () => {
        // Given - the call greet, declared with an argument and a flag
        const meta = greeter().meta();

        // Then - its inputs, its brick and its verb are derived from the declaration
        expect(meta.inputs).toStrictEqual([
            derived({ argument: true, help: 'who is greeted', name: 'name' }),
            derived({ help: 'how loud', name: 'voice' }),
        ]);
        expect([brick(meta), verb(meta)]).toStrictEqual(['specimen', 'greet']);
    });

    test('testACallAnswersItsOutput', async () => {
        // Given - greet, asked for ada
        const answered = await greeter().invoke(background(), '{"name":"ada"}');

        // Then - it answers its document
        expect(answered).toStrictEqual({ text: 'hello ada' });
    });

    test('testACallIsLocalUnlessItsDeclarationMarksItFar', () => {
        // Given - greet as declared, and greet marked far

        // Then - only the one marked far is reached from afar
        expect([
            greeter().meta().far,
            bind({ ...greet, far: true }, nothing).meta().far,
        ]).toStrictEqual([false, true]);
    });

    test('testACallFailsOnlyByAModeItDeclares', async () => {
        // Given - greet failing by a declared mode, an undeclared one, a plain error, and asked with an unknown input
        const cases = [
            ['a declared failure passes', '{"name":""}', nobody.of('')],
            ['an undeclared failure is named', '{}', unexpected.of('')],
            ['a plain error is named', '{}', new Error('boom')],
            ['an unknown input is refused', '{"colour":"red"}', undefined],
        ] as const;

        // Then - each fails by its declared code, or as undeclared, or as bad input
        const got = await Promise.all(
            cases.map(async ([name, raw, fail]) => [name, await codeOf(greeter(fail), raw)]),
        );
        expect(got).toStrictEqual([
            ['a declared failure passes', nobody.code],
            ['an undeclared failure is named', undeclared.code],
            ['a plain error is named', undeclared.code],
            ['an unknown input is refused', badInput.code],
        ]);
    });

    test('testALetterOfAFlagIsDerivedAndHeldAtComposition', () => {
        // Given - a flag written by a letter, and letters no command can read
        const lettered = {
            machine: { help: 'where', how: 'flag', short: 'm' },
        } as const satisfies Inputs;
        const unbound: readonly (readonly [string, Inputs])[] = [
            ['an argument written by a letter', { machine: { how: 'argument', short: 'm' } }],
            ['a flag written by two letters', { machine: { how: 'flag', short: 'mm' } }],
            ['a flag written by a capital', { machine: { how: 'flag', short: 'M' } }],
            ['a flag written by the letter of the help', { machine: { how: 'flag', short: 'h' } }],
            [
                'two flags written by one letter',
                { machine: { how: 'flag', short: 'm' }, mode: { how: 'flag', short: 'm' } },
            ],
        ];

        // Then - the letter is derived, and every other letter is refused at composition
        expect(
            bind({ ...base, inputs: lettered, mark: 'reads' }, nothing).meta().inputs,
        ).toStrictEqual([derived({ help: 'where', name: 'machine', short: 'm' })]);
        expect(unbound.filter(([, inputs]) => binds(inputs)).map(([says]) => says)).toStrictEqual(
            [],
        );
    });

    test('testAFlagHeldByAPointerTellsGivenEmptyFromNotGiven', async () => {
        // Given - a flag that may be left out, asked without it, given empty, and given a team
        const edited = {
            name: { how: 'argument' },
            team: { held: 'optional', how: 'flag' },
        } as const satisfies Inputs;
        const got: (null | string)[] = [];
        const edit = bind(
            { ...base, inputs: edited, mark: 'reads', name: 'specimen.edit' },
            async (_ctx, input) => {
                got.push(input.team);
                return { text: '' };
            },
        );
        for (const raw of [
            '{"name":"neo"}',
            '{"name":"neo","team":""}',
            '{"name":"neo","team":"core"}',
        ]) {
            await edit.invoke(background(), raw);
        }
        const unbound: readonly (readonly [string, Inputs])[] = [
            ['an argument held by a pointer', { name: { held: 'optional', how: 'argument' } }],
            ['a switch held by a pointer', { all: { held: 'optional', how: 'switch' } }],
            [
                'an argument that may be left out held by a pointer',
                { name: { held: 'optional', how: 'argument-optional' } },
            ],
        ];

        // Then - not given is null, given empty is the empty text, and no other input may be left out so
        expect(edit.meta().inputs).toStrictEqual([
            derived({ argument: true, name: 'name' }),
            derived({ name: 'team' }),
        ]);
        expect(got).toStrictEqual([null, '', 'core']);
        expect(unbound.filter(([, inputs]) => binds(inputs)).map(([says]) => says)).toStrictEqual(
            [],
        );
    });

    test('testASwitchAndTheWordsAreDerivedAndHeldAtComposition', () => {
        // Given - an argument, the words and a switch, and words with an argument after them
        const held = {
            part: { how: 'argument' },
            for: { how: 'words' },
            lid: { how: 'switch' },
        } as const satisfies Inputs;

        // Then - each is derived, and an argument after the words is refused at composition
        expect(bind({ ...base, inputs: held, mark: 'reads' }, nothing).meta().inputs).toStrictEqual(
            [
                derived({ argument: true, name: 'part' }),
                derived({ argument: true, name: 'for', rest: true }),
                derived({ name: 'lid', switch: true }),
            ],
        );
        expect(binds({ for: { how: 'words' }, part: { how: 'argument' } })).toBe(false);
    });

    test('testTheMachineACallActsOnIsDerivedAndHeldAtComposition', () => {
        // Given - a call that acts on a machine, and two machines, and a machine written by a letter
        const placed = {
            machine: { help: 'the machine', how: 'on' },
            name: { how: 'argument' },
        } as const satisfies Inputs;

        // Then - the machine is derived, and the others are refused at composition
        expect(
            bind({ ...base, inputs: placed, mark: 'reads' }, nothing).meta().inputs,
        ).toStrictEqual([
            derived({ help: 'the machine', name: 'machine', on: true }),
            derived({ argument: true, name: 'name' }),
        ]);
        expect([
            binds({ machine: { how: 'on' }, other: { how: 'on' } }),
            binds({ machine: { how: 'on', short: 'o' } }),
        ]).toStrictEqual([false, false]);
    });

    test('testAPlanReadsWhatIsThroughACallWithNoPlan', async () => {
        // Given - a router that lists greet, a context that plans, and one that reads inside it
        const router = new Router();
        router.list(greeter());
        const plans = planning(background());
        let planned = '';
        try {
            await ask(plans, router, greet, { name: 'ada', voice: '' });
        } catch (error) {
            planned = from(error).mode.code;
        }
        const read = await ask(reading(plans), router, greet, { name: 'ada', voice: '' });

        // Then - asked while planning, greet is refused; asked while reading, it answers
        expect(planned).toBe(badInput.code);
        expect(read).toStrictEqual({ text: 'hello ada' });
        expect(isPlanning(reading(plans))).toBe(false);
    });

    test('testADeclarationNothingCanBeDerivedFromIsRefusedAtComposition', () => {
        // Given - an input held by a number

        // Then - it is refused, by the compiler and at composition
        // @ts-expect-error -- an input is held by text, an optional text or a list of texts, never a number
        expect(binds({ times: { held: 'number', how: 'flag' } })).toBe(false);
    });

    test('testOnlyTheLastArgumentsMayBeLeftOut', () => {
        // Given - an argument that may be left out after one that may not, and the other way round
        const copied = {
            from: { how: 'argument' },
            to: { how: 'argument-optional' },
        } as const satisfies Inputs;

        // Then - the first is derived, the second refused at composition
        expect(
            bind({ ...base, inputs: copied, mark: 'reads' }, nothing).meta().inputs,
        ).toStrictEqual([
            derived({ argument: true, name: 'from' }),
            derived({ argument: true, name: 'to', optional: true }),
        ]);
        expect(binds({ from: { how: 'argument-optional' }, to: { how: 'argument' } })).toBe(false);
    });

    test('an input written twice in any case is refused before anything reads it', async () => {
        // Given - greet asked with one input written twice, in one case and in two, and once in another case
        const cases = [
            '{"name":"ada","NAME":"eve"}',
            '{"name":"ada","name":"eve"}',
            '{"voice":"x","name":"a","Voice":"y"}',
        ];

        const codes = await Promise.all(cases.map(async (raw) => await codeOf(greeter(), raw)));
        const answered = await greeter().invoke(background(), '{"Name":"ada"}');

        // Then - each written twice is bad input; one key in another case is read as the input
        expect(codes).toStrictEqual([badInput.code, badInput.code, badInput.code]);
        expect(answered).toStrictEqual({ text: 'hello ada' });
    });

    test('an input that is no text says so in words of its own', async () => {
        // Given - greet asked with a number for its name, and with no document
        const refusals = await Promise.all(
            ['{"name":1}', '[]', '{"name":"a","NAME":"b"}'].map(
                async (raw) =>
                    await greeter()
                        .invoke(background(), raw)
                        .then(() => '')
                        .catch((error: unknown) => from(error).message),
            ),
        );

        // Then - the cause names the input and never its value
        expect(refusals).toStrictEqual([
            'call.bad-input: specimen.greet: json: the input name holds a number, not text',
            'call.bad-input: specimen.greet: json: the input is an array, not a document',
            'call.bad-input: specimen.greet: json: the key "NAME" writes an input written before',
        ]);
    });

    test('a declaration that changes a machine says so by its mark', () => {
        // Given - declarations that act with no mark, or a mark they do not keep
        const placed = { source: { how: 'argument', path: true } } as const;
        const unbound = [
            // @ts-expect-error -- a declaration says what it changes: no mark is no declaration
            (): unknown => bind({ ...base, inputs: {} }, nothing),
            // @ts-expect-error -- a call marked as confirmed says what it destroys
            (): unknown => bind({ ...base, inputs: {}, mark: 'confirm' }, nothing),
            // @ts-expect-error -- a call marked as a read confirms nothing
            (): unknown => bind({ ...base, confirm, inputs: {}, mark: 'reads' }, nothing),
            // @ts-expect-error -- a call marked as planned is bound with its plan
            (): unknown => bind({ ...base, inputs: {}, mark: 'plans' }, nothing),
            // @ts-expect-error -- an input that is a path of the Mac that answers is declared with `here`
            (): unknown => bind({ ...base, inputs: placed, mark: 'reads' }, nothing),
            // @ts-expect-error -- a call marked as acting asks no word: it confirms nothing
            (): unknown => bind({ ...base, confirm, inputs: {}, mark: 'acts' }, nothing),
            // @ts-expect-error -- a plan is bound to a call marked as planned, never to a read
            (): unknown => bindPlan({ ...base, inputs: {}, mark: 'reads' }, nothing, plan),
        ];

        // Then - the compiler refuses each, and so does composition
        const bound = unbound.filter((binding) => {
            try {
                binding();
                return true;
            } catch {
                return false;
            }
        });
        expect(bound).toStrictEqual([]);
        const here = bind(
            {
                ...base,
                here: (input) => input.source.startsWith('/'),
                inputs: placed,
                mark: 'reads',
            },
            nothing,
        );
        expect([
            here.meta().here?.('{"source":"/tmp"}'),
            here.meta().here?.('{"source":"dev:/tmp"}'),
        ]).toStrictEqual([true, false]);
        const acting: Acts<Record<never, never>, Greeting> = { ...base, inputs: {}, mark: 'acts' };
        const confirming: Confirms<Record<never, never>, Greeting> = {
            ...base,
            confirm,
            inputs: {},
            mark: 'confirm',
        };
        const marks = [bind(acting, nothing).meta(), bind(confirming, nothing).meta()];
        expect(marks.map((meta) => [meta.acts, meta.confirms])).toStrictEqual([
            [true, false],
            [false, true],
        ]);
    });
});
