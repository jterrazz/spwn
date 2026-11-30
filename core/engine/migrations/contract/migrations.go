package contract

import "spwn.sh/core/kernel/failure"

var Owed = failure.Mode{
	Code:   "migrations.owed",
	Type:   failure.Refused,
	When:   "a kept store's shape has no step that brings the memory to it, so the program is not composed",
	Repair: "write the step that brings the documents of that store to its shape, naming the store with the print above",
}
