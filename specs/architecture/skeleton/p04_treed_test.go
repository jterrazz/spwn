package skeleton_test

var fixturesP04 = []fixture{
	{treed, "a key of an entry the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Entry struct {\n\tLabel string `json:\"label\"`\n\tPage  string `json:\"page\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationEntry = {\n    readonly label: string;\n};\n"
	}, "core/extension/package/src/index.ts: `NavigationEntry` reads the keys [label], and `Entry` of core/kernel/page writes [label page]", "The desktop reads a tree the kernel does not write"},
	{treed, "a place the package reads and the kernel does not write", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationPlace = {\n    readonly entry: string;\n};\n"
	}, "core/extension/package/src/index.ts: `NavigationPlace` reads the keys [entry], and `Place` of core/kernel/page writes []", ""},
	{treed, "a way back the kernel may leave out and the package always reads", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Back struct {\n\tLabel string `json:\"label\"`\n\tPage  string `json:\"page,omitempty\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationBack = {\n    readonly label: string;\n    readonly page: string;\n};\n"
	}, "core/extension/package/src/index.ts: `NavigationBack` reads `page` as required string, and `Back` of core/kernel/page writes it as optional string", "The desktop reads a key the kernel may leave out"},
	{treed, "a count of what waits the package reads as a text", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Waiting struct {\n\tInbox    int `json:\"inbox\"`\n\tSettings int `json:\"settings\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationWaiting = {\n    readonly inbox: string;\n    readonly settings: number;\n};\n"
	}, "core/extension/package/src/index.ts: `NavigationWaiting` reads `inbox` as required string, and `Waiting` of core/kernel/page writes it as required number", "The desktop reads a key as another type"},
	{treed, "an inbox whose waits the package does not read", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Inbox struct {\n\tNeeds []Entry `json:\"needs\"`\n\tWaits []Entry `json:\"waits\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationInbox = {\n    readonly needs: readonly string[];\n};\n"
	}, "core/extension/package/src/index.ts: `NavigationInbox` reads the keys [needs], and `Inbox` of core/kernel/page writes [needs waits]", ""},
	{treed, "a navigation that reads a key beside the three spaces the kernel does not write", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Navigation struct {\n\tAgent   []Group `json:\"agent\"`\n\tMachine []Group `json:\"machine\"`\n\tOS      []Group `json:\"os\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type Navigation = Readonly<Record<Space, readonly string[]>> & {\n    readonly inbox?: number;\n};\n"
	}, "core/extension/package/src/index.ts: `Navigation` reads the keys [agent inbox machine os], and `Navigation` of core/kernel/page writes [agent machine os]", ""},
}
