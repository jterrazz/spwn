package skeleton_test

var fixturesD02 = []fixture{
	{emptiness, "code in a brick declared empty", func(f map[string]string) {
		f["primitives/flow/contract/run.go"] = "package contract\n"
	}, "Code enters an outline"},
	{emptiness, "a brick declared living with no code", func(f map[string]string) {
		f["primitives/flow/brick.yaml"] = brick("flow", "living")
	}, ""},
	{emptiness, "an outline of an extension that holds a layer", func(f map[string]string) {
		f["extensions/awake/internal/domain/guard.go"] = "package domain\n"
	}, ""},
	{emptiness, "a face declared living with no code", func(f map[string]string) {
		delete(f, "app/cli/main.go")
		delete(f, envelopeFile)
	}, ""},
	{emptiness, "Rust in a brick declared empty", func(f map[string]string) {
		f["primitives/flow/main.rs"] = "fn main() {}\n"
	}, ""},
}
