import { background } from '../../../../../kernel/confirmation/context.ts';
import { identity } from '../../../internal/infrastructure/tart/identity.ts';
import { disk } from '../__setup__/disk.adapter.ts';

const context = background();
const folder = 'vms/vms/dev';
const marker = `${folder}/.spwn-guest`;
const image = `${folder}/disk.img`;

async function diskChanged() {
    const place = await disk();
    const { files } = place.lay(image, 'one', 0o600);
    const read = async (issue = false) => await identity(context, files, 'dev', issue);
    const issued = await read(true);
    const fresh = await read();
    const prior = await files.read(context, image, 10);
    await files.write(context, image, {
        data: new TextEncoder().encode('two'),
        mode: 0o600,
        seen: prior.seen,
    });
    const other = await read();
    const renewed = await read(true);
    place.lay(marker, '', 0o600);
    expect([
        issued.length > 0,
        issued === fresh,
        issued !== other,
        other !== renewed,
        await read(),
    ]).toStrictEqual([true, true, true, true, '']);
}

async function linked() {
    const place = await disk();
    place.lay('other', 'unrelated', 0o600).link(image, '../../other');
    const outcome = await identity(context, place.files, 'dev', true).catch(() => 'refused');
    expect([outcome, place.there(marker)]).toStrictEqual(['refused', false]);
}

describe('identity', () => {
    test('a replaced disk or marker invalidates the original guest identity', diskChanged);

    test('a link cannot provide disk identity', linked);
});
