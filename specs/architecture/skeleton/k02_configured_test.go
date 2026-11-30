package skeleton_test

var fixturesK02 = []fixture{
	{configured, "a configuration key named like a key of a Machinefile", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "configuration: [signins]\n"
	}, "A configuration key takes the name of a Machinefile key"},
	{configured, "a configuration key named like a setting of the store", func(f map[string]string) {
		f["extensions/accounts/extension.yaml"] += "configuration: [timezone]\n"
	}, ""},
}
