extends TestCase


func test_main_scene_shows_the_hero() -> bool:
	var path: String = ProjectSettings.get_setting("application/run/main_scene")
	var scene: Node = (load(path) as PackedScene).instantiate()
	tree.root.add_child(scene)
	await tree.process_frame

	var camera := tree.root.get_camera_3d()
	var hero := scene.get_node("HeroStandIn") as Node3D
	check(camera != null, "the scene has a current camera")
	if camera != null:
		check(camera.is_position_in_frustum(hero.global_position), "the hero is in view")
		check(not camera.is_position_behind(hero.global_position), "the hero is in front of the camera")

	scene.queue_free()
	await tree.process_frame
	return true


func test_hero_stands_on_solid_ground() -> bool:
	var path: String = ProjectSettings.get_setting("application/run/main_scene")
	var scene: Node = (load(path) as PackedScene).instantiate()
	tree.root.add_child(scene)
	await tree.physics_frame
	await tree.physics_frame

	var hero := scene.get_node("HeroStandIn") as Node3D
	var from := hero.global_position
	var query := PhysicsRayQueryParameters3D.create(from, from + Vector3.DOWN * 5.0)
	var hit := hero.get_world_3d().direct_space_state.intersect_ray(query)
	check(not hit.is_empty(), "there is ground under the hero")
	if not hit.is_empty():
		check(absf(hit["position"].y) < 0.01, "the ground is at height zero")

	scene.queue_free()
	await tree.process_frame
	return true
