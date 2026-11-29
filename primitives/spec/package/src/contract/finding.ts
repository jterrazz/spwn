/** A folder of specifications, as the caller lists it: its name and the files it holds. */
export interface Folder {
    files: string[];
    name: string;
}

/** One thing a folder gets wrong: the rule it breaks, and what repairs it. */
export interface Finding {
    folder: string;
    repair: string;
    rule: string;
}
