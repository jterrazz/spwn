package skeleton_test

var fixturesS07 = []fixture{
	{lockdown, "an image whose document claims its own lockdown", func(f map[string]string) {
		f["store/images/ubuntu/entry.yaml"] = "kind: image\nname: ubuntu\nlockdown: proved\n"
	}, "An image claims its own lockdown"},
}
