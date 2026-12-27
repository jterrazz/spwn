// value: megabytes said in GB, to a tenth.
export const gbOf = (megabytes: number): number => Math.round((megabytes / 1024) * 10) / 10;
