# Run by tools/peer-godot.mjs in a temporary, headless project.
extends SceneTree

func vectors(path: String) -> PackedVector3Array:
    var stream := FileAccess.open(path, FileAccess.READ)
    var raw := stream.get_buffer(stream.get_length()).to_float32_array()
    stream.close()
    var data := PackedVector3Array()
    data.resize(raw.size() / 3)
    for k in data.size():
        data[k] = Vector3(raw[3*k],raw[3*k+1],raw[3*k+2])
    return data

func shoot(tree: TriangleMesh, rays: PackedVector3Array, reps: int) -> int:
    var hits: int = 0
    for repeat_index in reps:
        for k in range(0,rays.size(),2):
            if not tree.intersect_segment(rays[k],rays[k+1]).is_empty():
                hits += 1
    return hits

func surface(label: String, rounds: int, reps: int) -> Dictionary:
    var vertices := vectors(label+'.bin')
    var rays := vectors(label+'-rays.bin')
    var tree := TriangleMesh.new()
    var builds := []
    for j in range(8):
        tree = TriangleMesh.new()
        var start := Time.get_ticks_usec()
        var ok := tree.create_from_faces(vertices)
        var elapsed := Time.get_ticks_usec() - start
        if not ok:
            quit(2)
            return {}
        if j > 0:
            builds.append(elapsed/1000.0)
    var answers := []
    for i in range(0,rays.size(),2):
        var result := tree.intersect_segment(rays[i],rays[i+1])
        if result.is_empty():
            answers.append(null)
        else:
            var p: Vector3 = result.position
            var n: Vector3 = result.normal
            answers.append([result.face_index,p.x,p.y,p.z,n.x,n.y,n.z])
    var count := shoot(tree,rays,reps)
    var times := []
    for i in rounds:
        var before := Time.get_ticks_usec()
        var total := shoot(tree,rays,reps)
        var elapsed := Time.get_ticks_usec() - before
        if total != count:
            quit(3)
            return {}
        times.append(elapsed / (1000.0 * reps * answers.size()))
    return {"answers":answers, "build":builds, "times":times}

func _initialize() -> void:
    var params: Dictionary = JSON.parse_string(FileAccess.get_file_as_string('res://parameters.json'))
    var report := {"version":Engine.get_version_info().string, "results":{}}
    for item in params.names:
        report.results[item] = surface(item, int(params.rounds), int(params.repeats))
    var output := FileAccess.open('res://results.json',FileAccess.WRITE)
    output.store_string(JSON.stringify(report,'',true,true))
    output.close()
    quit()
