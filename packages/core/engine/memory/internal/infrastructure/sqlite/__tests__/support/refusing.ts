import type { Database } from 'bun:sqlite';

import { disk } from '../../driver.ts';
import type { Driver } from '../../driver.ts';

// value: the driver of the disk whose connection opened to write refuses, as a full disk would, every statement that
// begins with the words given, and runs every other one as it is.
export function refusing(words: string): Driver {
    return {
        open: (place, name, how) => {
            const database = disk.open(place, name, how);
            if (how !== 'write') {
                return database;
            }
            const run = database.run.bind(database);
            const refused: Database['run'] = (sql, ...bindings) => {
                if (sql.startsWith(words)) {
                    throw new Error(`refused: ${words}`);
                }
                return run(sql, ...bindings);
            };
            database.run = refused;
            return database;
        },
    };
}
