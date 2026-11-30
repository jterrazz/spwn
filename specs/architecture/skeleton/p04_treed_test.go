package skeleton_test

var fixturesP04 = []fixture{
	{treed, "a key of an entry the kernel writes and the package does not read", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Entry struct {\n\tLabel string `json:\"label\"`\n\tPage  string `json:\"page\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationEntry = {\n    readonly label: string;\n};\n"
	}, "The desktop reads a tree the kernel does not write"},
	{treed, "a place the package reads and the kernel does not write", func(f map[string]string) {
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationPlace = {\n    readonly entry: string;\n};\n"
	}, ""},
	{treed, "a way back the kernel may leave out and the package always reads", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Back struct {\n\tLabel string `json:\"label\"`\n\tPage  string `json:\"page,omitempty\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationBack = {\n    readonly label: string;\n    readonly page: string;\n};\n"
	}, "The desktop reads a key the kernel may leave out"},
	{treed, "a count of what waits the package reads as a text", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Waiting struct {\n\tInbox    int `json:\"inbox\"`\n\tSettings int `json:\"settings\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationWaiting = {\n    readonly inbox: string;\n    readonly settings: number;\n};\n"
	}, "The desktop reads a key as another type"},
	{treed, "an inbox whose waits the package does not read", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Inbox struct {\n\tNeeds []Entry `json:\"needs\"`\n\tWaits []Entry `json:\"waits\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type NavigationInbox = {\n    readonly needs: readonly string[];\n};\n"
	}, ""},
	{treed, "a navigation that reads a key beside the three spaces the kernel does not write", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Navigation struct {\n\tAgent   []Group `json:\"agent\"`\n\tMachine []Group `json:\"machine\"`\n\tOS      []Group `json:\"os\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type Navigation = Readonly<Record<Space, readonly string[]>> & {\n    readonly inbox?: number;\n};\n"
	}, ""},
	{treed, "a listed page whose reading the package does not read", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Listed struct {\n\tPage    string `json:\"page\"`\n\tReading *Line  `json:\"reading,omitempty\"`\n\tTitle   string `json:\"title\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type ListedPage = {\n    readonly page: string;\n    readonly title: string;\n};\n"
	}, "The desktop lists a page without what it reads"},
	{treed, "a reading whose state the package always reads", func(f map[string]string) {
		f["core/kernel/page/navigation.go"] = "package page\n\ntype Line struct {\n\tSays  string `json:\"says\"`\n\tState *Stamp `json:\"state,omitempty\"`\n}\n"
		f["core/extension/package/src/index.ts"] += "\nexport type PageLine = {\n    readonly says: string;\n    readonly state: Stamp;\n};\n"
	}, ""},
}
