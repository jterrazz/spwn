import { runnerContract } from '../__setup__/contract.ts';
import { installed, Places, realSystem } from '../__setup__/installed.ts';

const places = new Places();

afterEach(() => {
    places.end();
});

describe('runner', () => {
    runnerContract('testTheDoorRunsAProgramAsTheContractSays', (programs) => ({
        place: installed(places, programs),
        runner: realSystem().programs,
    }));
});
