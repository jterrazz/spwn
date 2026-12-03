import { notFound } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const noExtension = new Mode({
    code: 'engine.no-extension',
    repair: 'run `extensions list` to read the names',
    type: notFound,
    when: 'this build holds no extension of that name',
});
