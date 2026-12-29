// Build from local sources only. A deployment is assembled in a fresh checkout.
import { buildMurmuration } from '../web/murmuration/build.mjs'
import { buildIsland } from '../web/island/build.mjs'
import { buildCharacter } from '../web/character/build.mjs'
import { buildLighting } from '../web/lighting/build.mjs'
import { buildWheel } from '../web/wheel/build.mjs'
import { buildStudio } from '../web/studio/build.mjs'
import { buildStudioOffline } from '../web/studio/offline/build.mjs'
import { gameProjects } from './game-projects.mjs'
import { buildHome } from './pages-home.mjs'
import { manual } from '../web/manual/build.mjs'
import { fieldGuide } from '../web/field-guide/build.mjs'
import { compare } from '../web/compare/build.mjs'
import { file } from '../web/site/base.mjs'
import { host } from '../web/site/shell.mjs'
import { chapters } from '../web/manual/catalog.mjs'

await buildIsland()
await buildLighting()
await buildCharacter()
await buildWheel()
await buildMurmuration()
await buildStudio()
await buildStudioOffline()
await buildHome()
gameProjects()
manual()
fieldGuide()
compare()
const routes = [
  '',
  'island/',
  'wheel/',
  'murmuration/',
  'lighting/',
  'character/',
  'guide/',
  'techniques/',
  'compare/',
  'studio/start.html',
  'studio/',
  'studio/play.html',
  'studio/rollback.html',
  ...chapters.map(chapter => 'guide/' + chapter.id + '.html'),
]
file(
  'sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    routes.map(path => '  <url><loc>' + host + path + '</loc></url>').join('\n') +
    '\n</urlset>\n',
)
console.log('Engine site', routes.length, 'routes')
