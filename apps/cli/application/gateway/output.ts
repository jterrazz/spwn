import type { Answer } from './engine.ts';

// value: a refusal as the command line tells it, whoever gave it: its code, which a program matches; its type; what it
// is about; its sentence and its repair, word for word as their owner wrote them; what caused it, a refusal itself or
// words; and the status the command exits with.
export type Refusal = {
    readonly because?: Refusal;
    readonly cause: string;
    readonly code: string;
    readonly exit: number;
    readonly repair: string;
    readonly subject: string;
    readonly type: string;
    readonly when: string;
};

// value: one sentence the command line says by itself, from its list of messages: its id, its words, its status.
export type Message = {
    readonly exit: number;
    readonly id: string;
    // value: what brings it right, said apart from the sentence, as a failure's repair is; empty when none is written.
    readonly repair?: string;
    readonly says: string;
};

// value: where a command writes, for the reader it has: drawn for a person or a pipe, or written as data. An answer
// that names machines not done comes with the refusal its command ends with, which is told with it and never again.
export type Output = {
    readonly answer: (answer: Answer, undone?: Refusal) => void;
    readonly refuse: (refusal: Refusal) => void;
};

// value: a stream the command line writes to.
export type Writer = { readonly write: (text: string) => void };
