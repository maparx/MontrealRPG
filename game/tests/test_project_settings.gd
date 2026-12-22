extends TestCase


func test_browser_build_uses_the_supported_renderer() -> bool:
	var method: Variant = ProjectSettings.get_setting("rendering/renderer/rendering_method.web")
	check_equal(method, "gl_compatibility", "browsers only support the Compatibility renderer")
	return true
