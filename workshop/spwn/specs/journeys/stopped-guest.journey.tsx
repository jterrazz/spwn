import { machines } from './__setup__/machine.words';

export default machines
    .journey('Inspect a stopped guest without borrowing host readings')
    .given('guestIsStopped')
    .expect('seesReading', 'Stopped')
    .expect('noDeviceLoad')
    .capture('stopped')
    .when('inspectsMachine')
    .expect('inspectedOnce');
