package main

import (
	"fmt"
	"os"
	"time"
)

// value: the least a program in Go can be, to read the floor of its size, its start and its memory.
func main() {
	if len(os.Args) > 1 && os.Args[1] == "stay" {
		time.Sleep(10 * time.Minute)
	}
	fmt.Println("hello")
}
