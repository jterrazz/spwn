// value: a door that stays shut until its machine or Spwn starts again: waiting changes nothing of why.
export class ShutError extends Error {
    override name = 'ShutError';
}
