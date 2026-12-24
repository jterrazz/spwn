import type { Ran } from '../../../../../extension/machine.ts';
import { asking, taking } from '../../../internal/domain/older.ts';
import type { Home } from './home.adapter.ts';

function wordsOf(home: Home, place: string): string {
    const mark = home.get(`${place}/.spwn-skill`) ?? '';
    return mark.trim().split(/\s+/u).slice(0, 4).join(' ');
}

function standing(home: Home, place: string, shared: string, plugin: string): string {
    const older = wordsOf(home, place);
    if (!older.endsWith(` ${plugin}`)) {
        return 'unsure';
    }
    if (!home.has(shared)) {
        return 'early';
    }
    return older === wordsOf(home, shared) ? 'twin' : 'unsure';
}

// value: what the shell answers of the older copy of a skill, read or taken back, on a home that holds no link and no
// copy a person changed.
export function olderAnswers(home: Home, line: string, args: readonly string[]): Ran | undefined {
    const [place = '', shared = '', plugin = ''] = args;
    const told = standing(home, place, shared, plugin);
    if (line.startsWith(`${asking}\n`)) {
        return { exit: 0, output: `${told}\n` };
    }
    if (!line.startsWith(`${taking}\n`)) {
        return undefined;
    }
    if (told === 'twin') {
        home.delete(place);
        home.delete(`${place}/.spwn-skill`);
    }
    return { exit: 0, output: '' };
}
