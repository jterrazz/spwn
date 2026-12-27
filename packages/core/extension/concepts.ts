import type { Fresh } from '../kernel/call/declaration.ts';
import type { Context } from '../kernel/confirmation/context.ts';
import type { Machine } from './machine.ts';

// value: a read that answers what is wrong on a machine, each finding with its repair. It changes nothing. What it found
// is kept, and read again behind whoever asks what the machine needs. `fresh` names the acts and the reads that may
// change it, and how old it may be in seconds: every act and four minutes when it says nothing. One that starts no
// program and opens no connection says `most: 0`, and is read each time. `settledBy` names the acts that change what it
// finds on the machine they name alone, by their whole names: it is read again there before such an act answers, and
// `read` is told those `acts`, so it asks again only what they touched and answers the whole; with none told, it asks
// everything. A read whose answer about that machine changed counts as one of them.
export type Check = {
    readonly fresh?: Fresh;
    readonly name: string;
    readonly read: (
        context: Context,
        machine: Machine,
        acts?: readonly string[],
    ) => Promise<readonly Finding[]>;
    readonly settledBy?: readonly string[];
};

export type Finding = {
    readonly says: string;
    readonly repair: string;
};

// value: what the core does again for a machine, at every beat of its clock. An extension never reads the time: it
// is told it, and answers for what is due.
export type Job = {
    readonly name: string;
    readonly run: (context: Context, machine: Machine, at: Date) => Promise<void>;
    // value: the seconds at least between two runs of the job on one machine, 60 at the least: the engine wakes for
    // nothing sooner, and an extension that asks for less is refused.
    readonly every: number;
    // value: what the machine and its owner get for being read again and again, one line. A job with no answer to that
    // is refused.
    readonly why: string;
    // value: a job that acts on its machine, run as an act and never as a reading, for at most `bound` seconds; none
    // saying it reads, its guest commands given the reading's time and the whole job 30 s at most.
    readonly acts?: { readonly bound: number };
};

// value: a history the core keeps for the extension, one per machine: the documents it was told to remember, in
// their order, and never more than it keeps. Its description says in one line what it keeps. One that keeps a single
// document is the last word on something that stands, so an ordinary reset leaves it; a longer one fills again.
// value: `owes` reads that last document and says, in a few words, what Spwn still has to take back outside its memory,
// or nothing. A fresh start is refused while anything is owed, since this document alone knows how to take it back.
export type History = {
    readonly name: string;
    readonly description: string;
    readonly keeps: number;
    readonly owes?: (document: string) => string | undefined;
};

// value: a kind of store entry the extension owns: its name, the entries it ships under `store/<kind>/`, each file by
// its path below that folder, and what makes a document one of them.
export type Kind = {
    readonly name: string;
    readonly shipped: ReadonlyMap<string, Uint8Array>;
    readonly accepts: (document: string) => Error | undefined;
};
