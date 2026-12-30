import {build} from 'esbuild'
import {file} from '../web/site/base.mjs'
import {siteFiles,src} from '../web/site/shell.mjs'
import {home} from '../web/site/home.mjs'
export async function buildHome() {
  siteFiles()
  file('assets/home.js',src('site/home-client.mjs'))
  file('assets/jump.js',src('site/jump.mjs'))
  file('assets/bench.js',src('site/bench-client.mjs'))
  const bundle=await build({stdin:{resolveDir:process.cwd(),contents:"import {termHelp} from './web/site/term-help.mjs';termHelp()"},bundle:true,format:'iife',platform:'browser',minify:true,write:false,target:'es2022'})
  file('assets/help.js',bundle.outputFiles[0].contents)
  home()
}
