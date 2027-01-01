extends SceneTree

func run(grid: AStarGrid2D, pairs: Array[Vector2i], reps: int) -> int:
    var sum := 0
    for repeat_index in reps:
        for j in range(0,pairs.size(),2):
            sum += grid.get_id_path(pairs[j],pairs[j+1],false).size()
    return sum

func routes(label: String, rounds: int) -> Dictionary:
    var input: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(label+'.json'))
    var n: int = int(input.n)
    var reps: int = int(input.repeats)
    var points: Array[Vector2i] = []
    for pair in input.pairs:
        for at in pair:
            points.append(Vector2i(int(at)%n,int(at)/n))
    var grid := AStarGrid2D.new()
    grid.region = Rect2i(0,0,n,n)
    grid.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_NEVER
    grid.default_compute_heuristic = AStarGrid2D.HEURISTIC_MANHATTAN
    grid.default_estimate_heuristic = AStarGrid2D.HEURISTIC_MANHATTAN
    grid.update()
    for y in n:
        for x in n:
            if input.rows[y][x]=='#':
                grid.set_point_solid(Vector2i(x,y),true)
    var results := {}
    for jumping in [false,true]:
        grid.jumping_enabled = jumping
        var paths := []
        for i in range(0,points.size(),2):
            var cells := []
            for cell in grid.get_id_path(points[i],points[i+1],false):
                cells.append(cell.y*n+cell.x)
            paths.append(cells)
        var total: int = run(grid,points,reps)
        var times := []
        for i in rounds:
            var before := Time.get_ticks_usec()
            var count: int = run(grid,points,reps)
            var elapsed := Time.get_ticks_usec()-before
            if total != count:
                quit(3)
                return {}
            times.append(elapsed/(1000.0*reps*paths.size()))
        results['jump' if jumping else 'Godot'] = {"times":times,"paths":paths}
    return results

func _initialize() -> void:
    var params: Dictionary = JSON.parse_string(FileAccess.get_file_as_string('res://parameters.json'))
    var report := {"version":Engine.get_version_info().string, "results":{}}
    for label in params.names:
        report.results[label] = routes(label,int(params.rounds))
    var output := FileAccess.open('res://results.json',FileAccess.WRITE)
    output.store_string(JSON.stringify(report,'',true,true))
    output.close()
    quit()
