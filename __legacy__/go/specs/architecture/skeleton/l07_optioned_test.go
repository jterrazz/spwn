package skeleton_test

var fixturesL07 = []fixture{
	{optioned, "a brick whose question is asked of a call it does not declare", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    names: [machines.delete]\n"
	}, ""},
	{optioned, "a read that asks before it runs", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    confirms: [machines.list]\n"
	}, "A read asks a question"},
	{optioned, "a watch that changes something", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    plans: [machines.list]\n    watches: [machines.list]\n"
	}, ""},
	{optioned, "a call for every machine that no paired Mac reaches", func(f map[string]string) {
		f["core/machine/machine/brick.yaml"] += "    fans: [machines.list]\n"
	}, ""},
}
