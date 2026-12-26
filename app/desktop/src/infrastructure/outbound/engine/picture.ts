import type { Picture } from '../../../application/gateway/shell.ts';
import type { Fact } from './fact.ts';
import { isObject, numberOf, textOf } from './fleet/asked.ts';
import { fleetOf } from './fleet/listed.ts';

type Held = NonNullable<Fact['held']>;

// invariant: the one read kept on this Mac. The words of a need and the ports of a machine may be private: never kept.
const DRAWN = 'machines.list';
// value: the most characters a picture takes, some four hundred machines; a longer one is not kept.
const MOST = 65_536;

function readOf(text: string | undefined, build: string, now: number): Held | undefined {
    if (text === undefined || text.length > MOST) {
        return undefined;
    }
    let value: unknown;
    try {
        value = JSON.parse(text);
    } catch {
        return undefined;
    }
    const at = numberOf(value, 'at');
    const machines = fleetOf(value);
    return isObject(value) &&
        textOf(value, 'build') === build &&
        at !== undefined &&
        at <= now &&
        machines !== undefined
        ? { answer: { machines }, at }
        : undefined;
}

/** The last list of machines this build drew, or none: another build's is never drawn. */
export function pictured(
    picture: Picture | undefined,
    call: string,
    now: number,
): Held | undefined {
    return picture === undefined || call !== DRAWN
        ? undefined
        : readOf(picture.kept(), picture.build, now);
}

// invariant: written field by field, what a row draws and nothing else an engine may add to a machine one day.
function keep(picture: Picture, facts: ReadonlyMap<string, Fact>): void {
    const held = [...facts.values()].find(({ wanted }) => wanted.call === DRAWN)?.held;
    const machines = fleetOf(held?.answer);
    if (held === undefined || machines === undefined) {
        return;
    }
    const text = JSON.stringify({ at: held.at, build: picture.build, machines });
    if (text.length <= MOST && text !== picture.kept()) {
        picture.keep(text);
    }
}

/** Keeps the list of machines as last drawn once the page goes, or once the window is hidden, which it returns. */
// invariant: never per change: what is drawn is written when nobody looks any more.
export function picturing(
    picture: Picture | undefined,
    facts: ReadonlyMap<string, Fact>,
): () => void {
    if (picture === undefined) {
        return () => undefined;
    }
    const write = (): void => {
        keep(picture, facts);
    };
    const off = picture.closing(write);
    return () => {
        off();
        write();
    };
}
