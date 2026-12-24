package main

import "sample/store"

type saver interface{ Save([]byte) error }

type app struct {
	disk *store.Store
	any  saver
}

func (a app) run() {
	a.disk.Save(nil)
	a.any.Save(nil)
}

func main() {
	for _, store := range []string{"x"} {
		println(store)
	}
	app{}.run()
}
