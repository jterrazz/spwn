package skeleton_test

const (
	memoryRecord = "package contract\n\nimport \"spwn.sh/core/kernel/schema\"\n\nvar Kept = schema.Document[struct{}]{Kind: \"kept\"}\n"
	memoryStore  = "package application\n\nimport (\n\t\"spwn.sh/core/kernel/record\"\n\t\"spwn.sh/core/machine/machinefile/contract\"\n)\n\nvar Store = record.Declare(\"machinefile.kept\", record.Kept, contract.Kept)\n"
)

var fixturesS13 = []fixture{
	{held, "a document described and held by no gate", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = "package contract\n\nimport \"spwn.sh/core/kernel/schema\"\n\nvar Document = schema.Document[struct{}]{Kind: \"machinefile\"}\n"
	}, "A document is described and held by no gate"},
	{held, "a document described under another name of the schema", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = "package contract\n\nimport described \"spwn.sh/core/kernel/schema\"\n\ntype file = described.Document[struct{}]\n\nvar Document = file{Kind: \"machinefile\"}\n"
	}, ""},
	{held, "a document a person writes, described beside a record of the memory", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = memoryRecord + "\nvar Document = schema.Document[struct{}]{Kind: \"machinefile\"}\n"
		f["core/machine/machinefile/internal/application/kept.go"] = memoryStore
	}, ""},
	{held, "a record of the memory declared by a proof alone", func(f map[string]string) {
		f["core/machine/machinefile/contract/document.go"] = memoryRecord
		f["core/machine/machinefile/specs/kept_test.go"] = "package specs_test\n\nimport (\n\t\"spwn.sh/core/kernel/record\"\n\t\"spwn.sh/core/machine/machinefile/contract\"\n)\n\nvar store = record.Declare(\"machinefile.kept\", record.Kept, contract.Kept)\n"
	}, ""},
}
