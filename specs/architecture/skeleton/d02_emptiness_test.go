package skeleton_test

var fixturesD02 = []fixture{
	{emptiness, "code in a brick declared empty", func(f map[string]string) {
		f["primitives/flow/contract/run.go"] = "package contract\n"
	}, "primitives/flow/contract/run.go: inside an outline, which holds its README and its declaration alone", "Code enters an outline"},
	{emptiness, "a brick declared living with no code", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "living")
	}, "primitives/flow: declared living, and holds no code", ""},
	{emptiness, "an outline of an extension that holds a layer", func(f map[string]string) {
		f["extensions/awake/internal/domain/guard.go"] = "package domain\n"
	}, "extensions/awake/internal/domain/guard.go: inside an outline", ""},
	{emptiness, "a face declared living with no code", func(f map[string]string) {
		delete(f, "app/cli/main.go")
		delete(f, envelopeFile)
	}, "app/cli: declared living, and holds no code", ""},
	{emptiness, "Rust in a brick declared empty", func(f map[string]string) {
		f["primitives/flow/main.rs"] = "fn main() {}\n"
	}, "primitives/flow/main.rs: inside an outline, which holds its README and its declaration alone", ""},
}
