import { machines } from './__setup__/machine.words';

export default machines
    .journey('Inspect a device with fresh readings')
    .expect('seesReading', '34%')
    .expect('seesReading', '40 GB of 64 GB')
    .capture('device')
    .when('inspectsMachine')
    .expect('inspectedOnce');
