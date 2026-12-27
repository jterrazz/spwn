import { background } from '../../../../../../../kernel/confirmation/context.ts';
import { dial } from '../../dial.ts';
import { answer } from '../../door.ts';
import { guest } from '../../guest.ts';
import { book, Held, outcome, pair } from '../__setup__/held.ts';

// value: a dial to a far Mac's door and a dial to a guest, run in a program of its own whose home holds the owner's
// keys and whose environment names his agent: it says `done` once both dials ended, with whether the far Mac was
// reached and the guest refused.

const context = background();
const [mini, studio] = [new Held(), new Held()];
const door = { key: mini.key, recognize: book(studio) };

const [near, far] = await pair();
const answered = outcome(answer(door, context, far));
const way = await dial(context, near, studio.key, mini.fingerprint);
way.close();
await answered;

const [guestNear, guestFar] = await pair();
const refused = outcome(answer(door, context, guestFar));
const shell = await outcome(
    guest(context, guestNear, studio.key, {
        fingerprint: `SHA256:${'A'.repeat(43)}`,
        user: 'admin',
    }),
);
guestFar.destroy();
await refused;

console.log(`done ${way.line === mini.line ? 'reached' : 'missed'} ${shell instanceof Error ? 'refused' : 'opened'}`);
