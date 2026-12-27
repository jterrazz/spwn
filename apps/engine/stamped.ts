const daySeconds = 86_400;

function two(value: number): string {
    return String(value).padStart(2, '0');
}

// value: the day of the civil calendar a count of days since 1970-01-01 is, as its year, its month and its day.
function civil(days: number): readonly [number, number, number] {
    const shifted = days + 719_468;
    const era = Math.floor(shifted / 146_097);
    const ofEra = shifted - era * 146_097;
    const yearOfEra = Math.floor(
        (ofEra -
            Math.floor(ofEra / 1460) +
            Math.floor(ofEra / 36_524) -
            Math.floor(ofEra / 146_096)) /
            365,
    );
    const ofYear =
        ofEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
    const shiftedMonth = Math.floor((5 * ofYear + 2) / 153);
    const day = ofYear - Math.floor((153 * shiftedMonth + 2) / 5) + 1;
    const month = shiftedMonth < 10 ? shiftedMonth + 3 : shiftedMonth - 9;
    return [yearOfEra + era * 400 + (month <= 2 ? 1 : 0), month, day];
}

// value: a time of the wall, in milliseconds since the epoch, written to the second in UTC as the engine's log and
// status write it, `2026-12-02T04:25:03Z`, read from the number alone.
export function stamped(at: number): string {
    const seconds = Math.floor(at / 1000);
    const days = Math.floor(seconds / daySeconds);
    const inDay = seconds - days * daySeconds;
    const [year, month, day] = civil(days);
    const clock = [Math.floor(inDay / 3600), Math.floor((inDay % 3600) / 60), inDay % 60];
    return `${String(year).padStart(4, '0')}-${two(month)}-${two(day)}T${clock.map(two).join(':')}Z`;
}
