import { failed, refused } from '../failure/failure.ts';
import { Mode } from '../failure/mode.ts';

export const unfit = new Mode({
    code: 'record.unfit',
    repair: 'write the document its store describes: the refusal above says which key is wrong',
    type: refused,
    when: 'the document does not fit the description of its store, so it is not written',
});

export const damaged = new Mode({
    code: 'record.damaged',
    repair: 'print the memory to read the document, then report it: the store owes a step that reads it. To go on without the record named above, ask `memory reset --record <record> --plan` whether it can be dropped alone, and what that would lose',
    type: failed,
    when: 'a document kept in the store no longer fits its description, so it is not read and nothing is written over it',
});

export const held = new Mode({
    code: 'record.held',
    repair: 'pick a key no document is kept at',
    type: refused,
    when: 'a document is kept at that key already, so nothing was moved onto it',
});
