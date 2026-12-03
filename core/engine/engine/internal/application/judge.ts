import { api } from '../../../../extension/display.ts';
import { badAPI } from '../../contract/judge.ts';
import type { Verdict } from '../../contract/judge.ts';

const whole = /^[+-]?\d+$/u;

// value: the largest number a face may say it speaks, as the oracle reads it: a whole number of 64 bits.
const most = 2n ** 63n - 1n;

// value: the number a face says it speaks, read whole and exactly, as Go's `strconv.Atoi` reads it; none when it is
// none, or out of the 64 bits a number of the oracle holds.
function spoken(said: string): bigint | undefined {
    if (!whole.test(said)) {
        return undefined;
    }
    const read = BigInt(said.startsWith('+') ? said.slice(1) : said);
    return read > most || read < -most - 1n ? undefined : read;
}

// invariant: the engine judges whether a face can read it, by the extension API the face says it speaks: the same one
// is compatible; another is incompatible, in the engine's own sentence, which names the older side and what to update;
// a number that is none, or below zero, is refused. The number is compared whole, so one past 2^53 is newer, never
// rounded to another.
export function judge(input: { readonly api: string }): Verdict {
    const speaks = spoken(input.api);
    if (speaks === undefined || speaks < 0n) {
        throw badAPI.of(input.api);
    }
    const ours = BigInt(api);
    if (speaks === ours) {
        return { compatible: true };
    }
    return speaks < ours
        ? {
              compatible: false,
              says: `This app speaks extension API ${String(speaks)}, older than the ${String(api)} the engine speaks. Nothing is read until they match: update the app.`,
          }
        : {
              compatible: false,
              says: `The engine speaks extension API ${String(api)}, older than the ${String(speaks)} this app speaks. Nothing is read until they match: update Spwn.`,
          };
}
