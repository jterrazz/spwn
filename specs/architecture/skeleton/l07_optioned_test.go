package skeleton_test

var fixturesL07 = []fixture{
	{optioned, "a brick whose question is asked of a call it does not declare", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    names: [machines.delete]\n"
	}, "core/machine/machine/brick.yaml: says machines.delete asks a name typed, and does not declare it", ""},
	{optioned, "a read that asks before it runs", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    confirms: [machines.list]\n"
	}, "core/machine/machine/brick.yaml: machines.list asks before it runs and is not under `plans`: what asks changes something", "A read asks a question"},
	{optioned, "a watch that changes something", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    plans: [machines.list]\n    watches: [machines.list]\n"
	}, "core/machine/machine/brick.yaml: machines.list answers again at each change and is under `plans`: a watch changes nothing", ""},
	{optioned, "a call for every machine that no paired Mac reaches", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    fans: [machines.list]\n"
	}, "core/machine/machine/brick.yaml: machines.list answers for every machine and is not under `far`: every machine is the ones of the paired Macs too", ""},
}
