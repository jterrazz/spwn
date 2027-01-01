// invariant: a machine that acted is always said as one, so one named as its owner, or as Spwn, reads as neither.
export const markedMachine = (name: string): string => `machine ${name}`;
