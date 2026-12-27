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
    repair: 'ask `spwn memory reset --record <record> --plan`, <record> being the one named above, whether it can be set aside alone, and what is lost with it; when it cannot, `spwn doctor` says what can be done',
    type: failed,
    when: 'a document kept in the store no longer fits its description, so it is not read and nothing is written over it',
});

export const held = new Mode({
    code: 'record.held',
    repair: 'pick a key no document is kept at',
    type: refused,
    when: 'a document is kept at that key already, so nothing was moved onto it',
});
