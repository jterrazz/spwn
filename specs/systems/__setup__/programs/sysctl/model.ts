import { said, unproven } from '../../program.ts';
import type { Hardware, Model, Respond } from '../../program.ts';

// value: the size of a page of a Mac's memory, in bytes.

const page = 16_384;

function read(value: (hardware: Hardware) => string): Respond {
    return (state) => {
        const { hardware } = state;
        if (hardware.kernel !== 'Darwin' || hardware.processors < 1) {
            return [unproven, state];
        }
        return [said({ stdout: `${value(hardware)}\n` }), state];
    };
}

// value: `sysctl -n` of what a meter of a Mac reads, as far as a case has said what it holds: the count of its
// processors; its load, its three averages between braces; and its memory, one value a line: all of it in bytes, the
// size of a page, then the pages free, speculative, backed by a file and purgeable. The state's available memory is
// its free pages, every other count zero. A kernel that is not a Mac's is unproven. It reads nothing of a machine.

export function model(): Model {
    return {
        claims: [
            { answer: read((hardware) => String(hardware.processors)), shape: '-n hw.ncpu' },
            {
                answer: read(
                    (hardware) => `{ ${hardware.load.map((each) => each.toFixed(2)).join(' ')} }`,
                ),
                shape: '-n vm.loadavg',
            },
            {
                answer: read(
                    (hardware) =>
                        `${hardware.memory.total}\n${page}\n${Math.trunc(hardware.memory.available / page)}\n0\n0\n0`,
                ),
                shape: '-n hw.memsize hw.pagesize vm.page_free_count vm.page_speculative_count vm.page_pageable_external_count vm.page_purgeable_count',
            },
        ],
        program: 'sysctl',
    };
}
