import type {
    Measure,
    Operation,
    OperationStep,
    Page,
} from '../../../application/operations/state.ts';
import { refusedOf } from './refused.ts';

function text(value: object, key: string): string | undefined {
    const held: unknown = Reflect.get(value, key);
    return typeof held === 'string' ? held : undefined;
}

function number(value: object, key: string): number | undefined {
    const held: unknown = Reflect.get(value, key);
    return typeof held === 'number' && Number.isFinite(held) ? held : undefined;
}

function isObject(value: unknown): value is object {
    return typeof value === 'object' && value !== null;
}

// value: a value of the wire as a measure, or none when it is not one of the three the window reads.
function measureOf(value: unknown): Measure | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const kind = text(value, 'kind');
    const [done, total] = [number(value, 'done'), number(value, 'total')];
    if (kind === 'percent') {
        const [figure, size] = [number(value, 'value'), number(value, 'size')];
        return figure === undefined
            ? undefined
            : { kind, value: figure, ...(size === undefined ? {} : { size }) };
    }
    if (kind === 'bytes' && done !== undefined) {
        return { done, kind, ...(total === undefined ? {} : { total }) };
    }
    return kind === 'count' && done !== undefined && total !== undefined
        ? { done, kind, total }
        : undefined;
}

// invariant: a page is an address of the web over https and nothing else, or the step shows none.
function pageOf(value: unknown): Page | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const [address, code] = [text(value, 'address'), text(value, 'code')];
    return address === undefined || URL.parse(address)?.protocol !== 'https:'
        ? undefined
        : { address, ...(code === undefined ? {} : { code }) };
}

function stepOf(value: unknown): OperationStep | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const [name, state] = [text(value, 'name'), text(value, 'state')];
    if (name === undefined || state === undefined) {
        return undefined;
    }
    const measure = measureOf(Reflect.get(value, 'measure'));
    const shown = pageOf(Reflect.get(value, 'shown'));
    return {
        name,
        state,
        ...(measure === undefined ? {} : { measure }),
        ...(shown === undefined ? {} : { shown }),
    };
}

function stepsOf(value: unknown): readonly OperationStep[] | undefined {
    if (!Array.isArray(value)) {
        return undefined;
    }
    const read = value.map((one) => stepOf(one));
    return read.every((one) => one !== undefined) ? read : undefined;
}

function targetOf(value: unknown): Operation['target'] | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const [kind, name] = [text(value, 'kind'), text(value, 'name')];
    return kind === undefined || name === undefined ? undefined : { kind, name };
}

// value: the fields of an operation that are words, read together.
type Words = Pick<Operation, 'call' | 'id' | 'label' | 'state'>;

const partOf = (value: object): Pick<Operation, 'part'> => {
    const part = text(value, 'part');
    return part === undefined ? {} : { part };
};

function wordsOf(value: object): undefined | Words {
    const [id, call, label, state] = ['id', 'call', 'label', 'state'].map((key) =>
        text(value, key),
    );
    return id === undefined || call === undefined || label === undefined || state === undefined
        ? undefined
        : { call, id, label, state };
}

// invariant: an operation is read from the wire field by field, and one that lacks any field it must hold is no
// invariant: operation: the window draws nothing of it rather than half of it; a field it does not know is passed over.
export function operationOf(value: unknown): Operation | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const words = wordsOf(value);
    const started = number(value, 'started');
    const cancellable: unknown = Reflect.get(value, 'cancellable');
    const target = targetOf(Reflect.get(value, 'target'));
    const steps = stepsOf(Reflect.get(value, 'steps'));
    if (
        words === undefined ||
        started === undefined ||
        typeof cancellable !== 'boolean' ||
        target === undefined ||
        steps === undefined
    ) {
        return undefined;
    }
    const [ended, failure, said] = [
        number(value, 'ended'),
        text(value, 'failure'),
        text(value, 'said'),
    ];
    return {
        ...words,
        ...partOf(value),
        by: text(value, 'by') ?? 'owner',
        cancellable,
        started,
        steps,
        target,
        ...(ended === undefined ? {} : { ended }),
        ...(failure === undefined ? {} : { failure }),
        ...(said === undefined ? {} : { said: refusedOf({ when: said }).why }),
    };
}
