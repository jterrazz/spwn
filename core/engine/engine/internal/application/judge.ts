import { api } from '../../../../extension/display.ts';
import { badAPI } from '../../contract/judge.ts';
import type { Verdict } from '../../contract/judge.ts';

const whole = /^[+-]?\d+$/u;

// invariant: the engine judges whether a face can read it, by the extension API the face says it speaks: the same one
// is compatible; another is incompatible, in the engine's own sentence, which names the older side and what to update;
// a number that is none is refused.
export function judge(input: { readonly api: string }): Verdict {
    const speaks = whole.test(input.api) ? Number(input.api) : Number.NaN;
    if (!Number.isSafeInteger(speaks) || speaks < 0) {
        throw badAPI.of(input.api);
    }
    if (speaks === api) {
        return { compatible: true };
    }
    return speaks < api
        ? {
              compatible: false,
              says: `This app speaks extension API ${String(speaks)}, older than the ${String(api)} the engine speaks. Nothing is read until they match: update the app.`,
          }
        : {
              compatible: false,
              says: `The engine speaks extension API ${String(api)}, older than the ${String(speaks)} this app speaks. Nothing is read until they match: update Spwn.`,
          };
}
