import { expect, test } from 'vitest';
import { isUnserved, servedOf } from '../../../../application/fleet/read.ts';
import {fixtureFleet} from '../fleet.ts';
import {clock,value} from './bench.ts';

test('a single Mac with the fields of the installed extensions and no settings',()=>{
// Given - the read-only Mac at first launch
const fleet=fixtureFleet({timer:clock(),variant:'real'});
const devices=value(fleet.devices);
// Then - the live documents lack a file and levels, even with samples, files and a journal
expect(devices.map(one=>[one.id,one.machines])).toEqual([['This Mac',[]]]);
expect(isUnserved(value(fleet.machinefile('This Mac')).file)).toBe(true);
expect(value(fleet.extensions).map(one=>[one.id,isUnserved(one.levels)])).toEqual(['accounts','activity','awake','automations','ports','servers','storage'].map(id=>[id,true]));
expect(value(fleet.library)).toHaveLength(149);
expect(value(fleet.library).filter(one=>one.kind==='plugin')).toHaveLength(114);
expect(servedOf(value(fleet.usage('This Mac','cpu','1h')))?.bars).toHaveLength(60);
expect(servedOf(value(fleet.network('This Mac')))?.ports).toHaveLength(33);
expect(servedOf(value(fleet.journal))?.[0]?.who).toBe('machines.create');
expect(servedOf(value(fleet.health))?.[0]?.checks).toEqual([]);
});
