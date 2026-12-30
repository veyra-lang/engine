export const tracks = [
  [
    'Start a project',
    [
      [
        'studio',
        'Build a 3D platformer',
        'Run Orchard. Reshape the level and give the first light a bonus.',
        'studio/index.html#orchard',
      ],
      [
        'game-editor',
        'Make a 2D game',
        'Add one light to a board, test every tap and export the result.',
        'studio/play.html#sparks',
      ],
      [
        'command-line',
        'Start from a terminal',
        'Create a game with one command. Playtest, film and export it.',
      ],
      [
        'agents',
        'Work with an agent',
        'Give your assistant a recording and find the first tick affected by a change.',
      ],
      [
        'tiles',
        'Draw a level',
        'Bridge two islands. Use the same buttons as a player to check the route.',
        'studio/index.html#chart',
      ],
    ],
  ],
  [
    'Create a world',
    [
      [
        'island',
        'Build a harbour',
        'Dig a canal, lay a bridge and follow Zest to the lighthouse.',
        'island/',
        'cala.jpg',
      ],
      [
        'character',
        'Fly the Stamp Rally',
        'Fly 50 deliveries, change a flight rule and replay the same takeoff.',
        'character/?campaign=1',
        'character.jpg',
      ],
      [
        'wheel',
        'Balance on a wheel',
        'Cross 50 islands, ride a tailwind and tune the speed limit on a floating bridge.',
        'wheel/',
        'wheel.jpg',
      ],
      [
        'lighting',
        'Light an observatory',
        'Move one light and study reflections on stone, brass and amber.',
        'lighting/',
        'honey.webp',
      ],
      [
        'rendering',
        'Keep a scene sharp',
        'Control pixel density and shadow cost while a camera moves.',
        'lighting/?effect=shadows&compare=1',
        'blue.webp',
      ],
    ],
  ],
  [
    'Shape a game',
    [
      [
        'assets',
        'Bring your artwork',
        'Import a sprite or an animated GLB and replace an existing character.',
      ],
      [
        'motion',
        'Animate a lift',
        'Place keys, shape a curve and check the position at a particular tick.',
      ],
      [
        'physics3',
        'Stack crates and swing a gate',
        'Drop, push and join solid bodies in 3D, from JavaScript or Veyra rules.',
      ],
      [
        'nav',
        'Find a way and lead a crowd',
        'Plan paths around walls and moving crates, and steer hundreds of walkers with one field.',
      ],
      ['prefabs', 'Reuse a group', 'Edit a row of linked hills without losing local adjustments.'],
      [
        'game-drawing',
        'Draw a puzzle',
        'Paint a playable board, rotate a mirror and export a frame.',
        'studio/play.html#prism',
      ],
      [
        'offscreen',
        'Draw in a worker',
        'Keep a full flock in flight while the page handles the controls. Recover if the worker cannot draw.',
        'murmuration/',
        'flight.jpg',
      ],
      [
        'gamepad',
        'Add a gamepad',
        'Keep quick taps, tune a drifting stick and pause when the controller disconnects.',
      ],
      [
        'game-runtime',
        'Write the game loop',
        'Connect Veyra rules to buttons, a fixed clock, events and a display.',
      ],
    ],
  ],
  [
    'Test and share',
    [
      [
        'playtesting',
        'Test the last jump',
        'Find out how early or late a player can press jump and still land.',
        'studio/index.html#orchard',
      ],
      [
        'compare',
        'Compare two runs',
        'Pin the inputs and find the earliest difference between two rule sets.',
      ],
      [
        'rollback',
        'Handle late input',
        'Rewind a race, insert a delayed move and replay the missing ticks.',
        'studio/rollback.html',
      ],
      [
        'desktop',
        'Run a desktop game',
        'Build a native player, run a recording and export a frame.',
      ],
      [
        'ports',
        'Choose your targets',
        'Package a browser game, a desktop executable or a mobile project. Check a Steam depot or a native plugin.',
      ],
      [
        'studio-offline',
        'Take Studio offline',
        'Keep an editor and saved projects available without a connection.',
        'studio/start.html',
      ],
    ],
  ],
]
export const aliases = {
  studio:
    'undo redo levels player movement controller physics collision platform platformer gravity jump orchard',
  'game-editor': 'undo redo gamepad controller keyboard mouse touch inputs 2d board logic template',
  agents: 'replay input timing protocol mcp agent assistant prompts score sweep',
  'command-line':
    'cli terminal command new template run playtest verify build record screenshot video mp4 shot headless bot',
  tiles: 'map editor route pathfinding tilemap floor level design undo collision pilot',
  island: 'undo redo terrain painting village bridge navigation sky modelling world builder',
  character:
    'gamepad controller joystick animator physics collision gliding camera clipping pilot sky glider kite post stamp rally seal route crosswind spring touch wing',
  wheel:
    'gamepad controller joystick balance rolling physics collision jump touch skin costume outfit wheel cheese sound charm tailwind island map bridge brake gear parasol',
  lighting:
    'occlusion ao ssao shadows ambient hdr hdri reflection light shadows metal material roughness maps shaders brass particles image',
  rendering:
    'sharp blurry blur image resolution shadows pixel density fps perf profiling antialiasing canvas shader webgl',
  assets: 'image png texture mesh animation glb gltf model import texture sprite rig',
  motion:
    'motion movement animation animation curve easing physics interpolation timeline keyframe lift platform',
  physics3:
    '3d physics rigid body collision box sphere capsule joint hinge rope spring motor ragdoll stack friction gravity raycast sensor kinematic',
  nav: 'navigation pathfinding path finding a* astar dijkstra navmesh grid flow field crowd enemy ai obstacle steering waypoint',
  prefabs: 'group inheritance template override undo level design',
  'game-drawing': 'image pixel drawing sprite text paint 2d layers visual ui undo',
  offscreen:
    'Murmuration offscreen canvas worker thread webgl wasm fallback draw birds flock simulation',
  gamepad:
    'controller joystick trigger thumbstick drift analogue analog stick menu calibration deadzone unplug',
  'game-runtime': 'gamepad controller input keyboard events clock replay physics time step fixed',
  playtesting: 'replay agent testing controller timing keyboard input recording sweep undo',
  compare: 'replay regression scores recording timing first difference compare run rewind test',
  rollback:
    'network multiplayer netcode rollback online latency prediction delay simulation replay',
  desktop: 'native application windows linux macos mac metal quartz profiling performance frame',
  ports:
    'build export distribution deploy release compile game android ios phone steam mobile apk simulator windows linux macos web unreal abi c++',
  'studio-offline':
    'installation service worker offline app cache restore download install standalone browser',
}
export const chapters = tracks.flatMap(([section, items]) =>
  items.map(([id, title, summary, launch, cover]) => ({
    section,
    id,
    title,
    summary,
    launch,
    cover,
  })),
)
export const companion = {
  gamepad: [
    'Keep menu presses out of play',
    'Use the lower button to start the ride and jump. If I hold it to start, wait until I release and press it again before jumping.',
  ],
  island: [
    'Dig a canal and leave a crossing',
    'Draw a canal across Cala Luma’s square. Add a crossing and check that Zest can still reach the lighthouse. Make the whole edit reversible.',
  ],
  lighting: [
    'Soften the shadows',
    'Add soft contact shading under the pedestal in the Sun Room. Leave the sunlit floor alone. Compare both views at 0.5 seconds.',
  ],
  character: [
    'Move the last seal',
    'In Pencil sketch, move the last seal a little to the right. Show me a full stamp and a flight that just misses it.',
  ],
  wheel: [
    'Change the rind',
    'Give the wheel a red wax rind with a little white flower on one side. Keep the tread the same and replay all 50 courses.',
  ],
  rollback: [
    'Handle a late turn',
    'Deliver one turn six ticks late in Lantern Circuit. Replay from the last agreed state and check both final scores against an on-time run.',
  ],
  ports: [
    'Test a release',
    'Build Five Sparks for the web and as C11 source from the same Studio export. Reproduce the final score on both and list the files a player needs.',
  ],
  tiles: [
    'Test a crossing',
    'In Two shores, lay a one-tile-wide bridge between the islands. Check the route, undo the stroke and verify that the original gap returns.',
  ],
}
