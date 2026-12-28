import { readFileSync as read, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { github, veyra } from '../site/shell.mjs'
import { effects } from '../lighting/catalog.mjs'
import { promptFor } from '../lighting/prompts.mjs'
import { pilotPrompts } from '../character/prompts.mjs'

function examples() {
  const entries = new Map()
  const lines=read('web/field-guide/activities.txt','utf8').trim().split(/\r?\n/)
  const instructions=new Set()
  for (const line of lines) {
    const [key,example,instruction,...rest]=line.split('|')
    const prompt=Object.hasOwn(effects,key) ? promptFor(key)
      : key==='spring-arm' ? pilotPrompts.camera.text : instruction
    if(!example?.trim() || !prompt?.trim() || rest.length || entries.has(key) || instructions.has(prompt))
      throw Error('Check example and agent task for '+key)
    entries.set(key,{example,prompt})
    instructions.add(prompt)
  }
  return entries
}

const subjects = {
  light:'The Sun Room',
  materials:'Materials',
  illumination:'Light and image',
  geometry:'Geometry and worlds',
  motion:'Animation and camera',
  flat:'2D graphics',
  physics:'Physics',
  gameplay:'Rules and AI',
  sound:'Sound and input',
  networking:'Multiplayer',
  rendering:'Frame performance',
  systems:'Data and threads',
  release:'Testing and delivery'
}

const aliases = {
  noise:'procedural noise texture tileable value noise',
  shadows:'shadow soft',
  grade:'color grading colour grading toning',
  normal:'normal map bump mapping relief',
  roughness:'roughness map',
  occlusion:'ssao ao ambient occlusion',
  environment:'hdri hdr environment map skybox cubemap',
  reflection:'mirror reflections planar floor',
  scattering:'sss subsurface amber wax skin',
  particles:'dust specks particle system vfx',
  shafts:'volumetric lighting god rays fog',
  focus:'dof bokeh blur',
  blur:'motion vectors motion blur',
  bloom:'glow',
  'alpha-test':'transparent',
  glb:'animation file import character models 3d',
  tick:'framerate physics frame rate fps',
  taa:'ghosting shimmer temporal accumulation',
  ccd:'tunnelling tunnel wall',
  voxel:'voxel voxels',
  'shadow-map':'lighting'
}

export function linkCatalogue({base,language:lang}) {
  const local=(slug)=>base+'guide/'+slug+'.html'
  const manual=(slug)=>veyra+'guide/'+slug+'.html'
  const scene=(slug)=>veyra+'d/'+slug+'/'
  const source=(file)=>github+'/blob/main/packages/engine/'+file
  const demo=(title,path,picture='')=>({kind:'scene',title,path,picture})
  const doc=(title,path)=>({kind:'guide',title,path})
  return {
    read:{kind:'read'},
    sun:{kind:'pair'},
    render:doc('Keep a moving scene sharp',local('rendering')),
    'native-guide':doc('WebAssembly and imports',manual('wasm')),
    'math-guide':doc('Numeric rules',manual('numbers')),
    'relay-guide':doc('Local and network calls',manual('relay')),
    parallel:doc('Parallel work',manual('parallel')),
    kernels:doc('Veyra kernels',manual('parallel')),
    frames:doc('Frame explorer',veyra+'benchmarks/frames.html'),
    camera:demo('Try the camera in Kite Post',base+'character/?lesson=camera'),
    wheel:demo('Play Mimo & the Moonwheel',base+'wheel/'),
    island:demo('Cala Luma',base+'island/','cala.jpg'),
    light:demo('The Sun Room',base+'lighting/?preset=blue','blue.webp'),
    studio:demo('Studio',base+'studio/index.html#orchard'),
    tiles:demo('Level editor',base+'studio/index.html#chart'),
    play:demo('Five sparks',base+'studio/start.html#sparks'),
    arcade:demo('Fizz Riot',veyra+'arcade/?map=5'),
    bridge:demo('Paper Bridge',scene('bridge')),
    islet:demo('North Head',scene('islet')),
    islands:demo('Skyloam',scene('islands')),
    coral:demo('Fractals',scene('coral')),
    parallax:demo('Depth Studio',scene('parallax')),
    chess:demo('Chess',scene('chess')),
    maze:demo('Floor Minus One',scene('maze')),
    rollback:demo('Lantern Circuit',base+'studio/rollback.html'),
    link:demo('Data channel',scene('link')),
    neural:demo('Learning by example',scene('draw')),
    audio:demo('Wave editor',scene('sound')),
    wind:demo('Wind tunnel',scene('wind')),
    attention:demo('Attention',scene('attention')),
    editor:demo('Game editor',base+'studio/play.html#sparks'),
    rpc:demo('RPC',veyra+'rpc/'),
    meet:demo('WebRTC',veyra+'meet/'),
    physics:doc('Physics source',source('physics/physics.vey')),
    mesh:doc('Portable meshes',source('mesh/README.md')),
    terrain:doc('Terrain adapter',source('terrain.mjs')),
    controller:doc('Stage source',source('kernels/stage.vey')),
    drawing:doc('Draw in Studio',local('game-drawing')),
    assets:doc('Import artwork',local('assets')),
    prefabs:doc('Reusable groups',local('prefabs')),
    test:doc('Replay a jump',local('playtesting')),
    compare:doc('Compare recordings',local('compare')),
    export:doc('Platform builds',local('ports')),
    game:doc('Game loop',local('game-runtime')),
    native:doc('Native player',local('desktop')),
    tools:doc('Inspect a recording',local('studio')),
    motion:doc('Animation curves',local('motion')),
    offline:doc('Offline Studio',local('studio-offline')),
    random:doc('Random streams',manual('random')),
    voxels:doc('Voxel operations',manual('voxels')),
    volume:doc('Density fields',manual('volume')),
    gpu:doc('Compute kernels',manual('gpu')),
    storage:doc('Data layouts',manual('storage')),
    lists:doc('Collections',manual('collections')),
    network:doc('Binary protocols',manual('network')),
    tracing:doc('Veyra debugger',manual('debugging')),
    sounds:doc('Sound in Veyra',manual('sound')),
    agent:doc('Agent tools',local('agents'))
  }
}

function evidence(){
  const root='web/covers/light/'
  const index=JSON.parse(read(root+'index.json'))
  if(index.effects.length!==Object.keys(effects).length||index.preset!=='honey'||index.time!==.5||index.quality!=='cinema')throw Error('Refresh the scene references.')
  for(const entry of index.effects){
    if(!effects[entry.id]||entry.on.sha256===entry.off.sha256||entry.changed<=0)throw Error(entry.id)
    for(const mode of ['on','off']){
      const f=entry[mode]
      if(f.file!==entry.id+'-'+mode+'.webp')throw Error(f.file)
      const data=read(root+f.file)
      if(createHash('sha256').update(data).digest('hex')!==f.sha256||data.length!==f.bytes)throw Error('Mismatched image '+f.file)
    }
  }
}

export function catalogue(context) {
  const {base,language}=context
  const links=linkCatalogue(context)
  const activities=examples()
  const topics=[]
  const ids=new Set()
  const files=readdirSync('web/field-guide/topics')
  for(const f of files)if(!Object.hasOwn(subjects,f.replace('.txt','')))throw Error('Register '+f)
  for(const [section,title] of Object.entries(subjects)){
    if(!files.includes(section+'.txt'))continue
    const source=read('web/field-guide/topics/'+section+'.txt','utf8').trim()
    const lines=source.split(/\r?\n/).map(line=>line.split('|'))
    for(const row of lines){
      const [id,en,related,show,meaning,hint]=row
      if(row.length!==6||row.some(v=>!v.trim())||!Object.hasOwn(links,show)||
        ids.has(id)|| !/^[a-z][a-z0-9-]*$/.test(id))throw Error('Check topic '+id)
      ids.add(id)
      if(!activities.has(id)) throw Error('Missing example for '+id)
      const entry={
        section,group:title,id,en,name:en,
        meaning,hint,keys:aliases[id]||'', ...activities.get(id),
        related:related.split(','),
        link:links[show]
      }
      if(show==='sun'){
        const details=effects[id]
        if(!details || details.name!==entry.name) throw Error('Effect name drifted '+id)
        entry.details={method:details.method,scope:details.scope,cost:details.cost}
        entry.link={kind:'pair',title:'Adjust the effect',path:base+'lighting/?effect='+id+'&compare=1&amount=100&split=50&preset=honey&quality=cinema&t=0.5'}
      }
      topics.push(entry)
    }
  }
  for(const key of Object.keys(effects)){
    if(!topics.some(x=>x.id===key&&x.details))throw Error('Missing effect '+key)
  }
  for (const {id, related, link} of topics) {
    if (related.includes(id) || related.some(key => !ids.has(key)) ||
        related.length !== new Set(related).size) throw Error('Check related topics for ' + id)
    if (link.path && !link.path.startsWith(base) && !link.path.startsWith(veyra) &&
        !link.path.startsWith(github + '/')) throw Error('Use a Veyra example for ' + id)
  }
  for (const id of activities.keys()) if (!ids.has(id)) throw Error('Orphan example '+id)
  evidence()
  return topics
}
