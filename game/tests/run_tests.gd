## Runs every test in res://tests and exits with 1 when one fails.
##
## A test file is named test_*.gd and extends TestCase. Each method that starts
## with "test_" is a test. It may use await, and must end with "return true", so
## that a test stopped halfway by a script error counts as a failure.
extends SceneTree

const TESTS_DIR := "res://tests"
const TIMEOUT_SECONDS := 60.0


func _initialize() -> void:
	create_timer(TIMEOUT_SECONDS, true, false, true).timeout.connect(_on_timeout)
	await process_frame
	var passed := 0
	var failed := 0
	for file in DirAccess.get_files_at(TESTS_DIR):
		if not file.begins_with("test_") or file.get_extension() != "gd":
			continue
		var script := load(TESTS_DIR.path_join(file)) as GDScript
		if script == null or not script.can_instantiate():
			printerr("FAIL %s: does not compile" % file)
			failed += 1
			continue
		for method in script.get_script_method_list():
			var name: String = method["name"]
			if not name.begins_with("test_"):
				continue
			var test: TestCase = script.new()
			test.tree = self
			var finished: Variant = await test.call(name)
			if finished != true:
				test.failures.append("stopped before the end")
			for failure in test.failures:
				printerr("FAIL %s %s: %s" % [file, name, failure])
			if test.failures.is_empty():
				passed += 1
			else:
				failed += 1
	print("Results: %d passed, %d failed" % [passed, failed])
	quit(0 if failed == 0 and passed > 0 else 1)


func _on_timeout() -> void:
	printerr("FAIL: tests did not finish within %d seconds" % TIMEOUT_SECONDS)
	quit(1)
