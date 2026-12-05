import { bind, bindFollow, bindPlan, bindWatch } from '../../../call/call.ts';
import type { Handler, Input } from '../../../call/call.ts';
import { keys, marshalMap } from '../../../call/json.ts';
import { failed, refused } from '../../../failure/failure.ts';
import { Mode } from '../../../failure/mode.ts';
import { wire } from '../../../schema/schema.ts';

type Listen = { readonly rank: number; readonly who: string };

// value: what greet answers, in the order Go writes it: its text, then who heard it.
export type Greeting = { readonly text: string; readonly heard: null | readonly Listen[] };

const listen = wire.document('Listen', { rank: wire.number(), who: wire.text() });

export const greeting = wire.document('Greeting', { heard: wire.list(listen), text: wire.text() });

// value: a watch that answers once and listens until its context ends, and whether it ended.
export function listeningWatch(): { readonly ended: () => boolean; readonly watch: Handler } {
    let ended = false;
    const watch = bindWatch(
        {
            answers: greeting,
            errors: [],
            example: 'specimen listen',
            inputs: {},
            mark: 'reads',
            name: 'specimen.listen',
            summary: 'Listen until asked to stop.',
        },
        async (context, _input, each: (document: Greeting) => void) => {
            each({ text: 'listening', heard: null });
            await new Promise((resolve) => {
                context.signal.addEventListener('abort', resolve, { once: true });
            });
            ended = true;
        },
    );
    return { ended: () => ended, watch };
}

type Count = { readonly seen: number };

const count = wire.document('Count', { seen: wire.number() });

const named = wire.document('', { name: wire.text() });

export const nobody = new Mode({
    code: 'specimen.nobody',
    repair: 'name someone',
    type: refused,
    when: 'the name is empty',
});

const deep = new Mode({
    code: 'specimen.deep',
    repair: 'dig deeper',
    type: failed,
    when: 'the well is dry',
});

export const greetInputs = {
    name: { help: 'who is greeted', how: 'argument' },
    voice: { help: 'how it is said', how: 'flag' },
} as const;

export const burnInputs = { name: { help: 'what is burnt', how: 'argument' } } as const;

export const greet = bind(
    {
        answers: greeting,
        errors: [nobody],
        example: 'specimen greet ada --voice loud',
        inputs: greetInputs,
        mark: 'reads',
        name: 'specimen.greet',
        summary: 'Greet someone.',
    },
    async (_context, input): Promise<Greeting> => {
        if (input.name === '') {
            throw nobody.of(input.name);
        }
        return { text: `hello ${input.name}${input.voice}`, heard: [{ rank: 1, who: input.name }] };
    },
);

export const greetHelp = `demo specimen greet <name> [--voice <voice>] [--json]

Greet someone.

Inputs
  <name>: who is greeted
  --voice: how it is said

Example
  demo specimen greet ada --voice loud

Errors
  specimen.nobody (refused, exit 2): the name is empty
    repair: name someone
`;

export const burn = bind(
    {
        answers: named,
        confirm: (input) => ({ consequence: `${input.name} and every copy of it` }),
        errors: [],
        example: 'specimen burn letter --yes',
        inputs: burnInputs,
        mark: 'confirm',
        name: 'specimen.burn',
        summary: 'Burn something.',
    },
    async (_context, input) => ({ name: input.name }),
);

export const tally = bindWatch(
    {
        answers: count,
        errors: [],
        example: 'specimen tally',
        inputs: {},
        mark: 'reads',
        name: 'specimen.tally',
        summary: 'Count, and say so each time.',
    },
    async (_context, _input, each: (document: Count) => void) => {
        each({ seen: 1 });
        each({ seen: 2 });
    },
);

export const tail = bindFollow(
    {
        answers: count,
        errors: [],
        example: 'specimen tail --follow',
        inputs: { follow: { help: 'keep answering', how: 'switch' } },
        mark: 'reads',
        name: 'specimen.tail',
        summary: 'Count once, and on while it follows.',
    },
    async (_context, input, each: (document: Count) => void) => {
        each({ seen: 1 });
        if (input.follow === 'true') {
            each({ seen: 2 });
        }
    },
);

export const shred = bindPlan(
    {
        answers: named,
        confirm: (input) => ({ consequence: input.name }),
        errors: [],
        example: 'specimen shred letter --yes',
        inputs: burnInputs,
        mark: 'plans',
        name: 'specimen.shred',
        summary: 'Shred something.',
    },
    async (_context, input) => ({ name: input.name }),
    async (_context, input) => ({ steps: [`shred ${input.name}`], writes: [] }),
);

export const erase = bind(
    {
        answers: named,
        confirm: (input) => ({ consequence: `${input.name} and what it held` }),
        errors: [],
        example: 'specimen erase letter --confirm letter',
        inputs: burnInputs,
        mark: 'confirm',
        name: 'specimen.erase',
        names: 'name',
        summary: 'Erase something, once its name is typed again.',
    },
    async (_context, input) => ({ name: input.name }),
);

export const refreshInputs = {
    name: { help: 'what is refreshed; everything when it is left out', how: 'argument-optional' },
} as const;

// value: a call confirmed by the name it may leave out: the thing named, typed again, or, none named, the machine's
// name (plan amendment 150 (b)); bound when asked, so a binding that refuses it fails the proof that asks it alone.
export const refresh = (): Handler =>
    bind(
        {
            answers: named,
            confirm: (input) => ({
                consequence:
                    input.name === '' ? 'everything is refreshed' : `${input.name} is refreshed`,
            }),
            errors: [],
            example: 'specimen refresh letter --on dev --confirm letter',
            inputs: refreshInputs,
            mark: 'confirm',
            name: 'specimen.refresh',
            names: 'name',
            summary: 'Refresh one thing, or everything on the machine.',
        },
        async (_context, input) => ({ name: input.name }),
    );

export const tidyInputs = {
    name: { help: 'what is tidied', how: 'argument' },
    remove: { help: 'also erase what is no longer listed', how: 'switch' },
} as const;

export const tidy = bind(
    {
        answers: wire.document('', { name: wire.text(), remove: wire.text() }),
        confirm: (input) => ({ consequence: `${input.name} is tidied` }),
        erases: 'remove',
        errors: [],
        example: 'specimen tidy letter --on dev --yes',
        inputs: tidyInputs,
        mark: 'confirm',
        name: 'specimen.tidy',
        summary: 'Tidy something, and erase what it no longer lists when asked.',
    },
    async (_context, input) => input,
);

export const empty = bind(
    {
        answers: greeting,
        confirm: (input) => ({ consequence: `the water of ${input.name}` }),
        errors: [],
        example: 'specimen empty ada --yes',
        inputs: greetInputs,
        mark: 'confirm',
        name: 'specimen.empty',
        summary: 'Empty the well.',
    },
    async (_context, input): Promise<Greeting> => ({ text: `emptied ${input.name}`, heard: null }),
);

export const drink = bind(
    {
        answers: greeting,
        errors: [deep],
        example: 'specimen drink ada',
        inputs: greetInputs,
        mark: 'reads',
        name: 'specimen.drink',
        summary: 'Drink from the well.',
    },
    async (_context, input): Promise<Greeting> => {
        const rain = nobody.of('rain');
        throw deep.because(input.name, new Error(`asked twice: ${rain.message}`, { cause: rain }));
    },
);

export const status = bind(
    {
        answers: greeting,
        errors: [],
        example: 'status',
        inputs: {},
        mark: 'reads',
        name: 'engine.status',
        summary: 'Say the state.',
    },
    async (): Promise<Greeting> => await Promise.resolve({ text: 'open', heard: null }),
);

const machine: Input = {
    argument: false,
    help: 'the machine',
    many: false,
    name: 'machine',
    on: true,
    optional: false,
    rest: false,
    short: '',
    switch: false,
};

// value: the input as the core hands it on, read into a map, its key `machine` deleted, written again as Go writes a
// map.
function stripped(raw: string): string {
    const fields = new Map((keys(raw) ?? []).map(({ key, raw: value }) => [key, value]));
    fields.delete('machine');
    return marshalMap(fields);
}

// value: the call as the core hands it on a machine, with the machine it acts on as its first input.
export function machined(handler: Handler): Handler {
    return {
        invoke: async (context, raw, each) => await handler.invoke(context, stripped(raw), each),
        meta: () => {
            const meta = handler.meta();
            return { ...meta, inputs: [machine, ...meta.inputs] };
        },
    };
}
