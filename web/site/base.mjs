// Static site output shared by the standalone editor and game previews.
import {mkdirSync,writeFileSync} from 'node:fs'
import {dirname,resolve,relative} from 'node:path'
const root=resolve('docs')
export function file(name,value){
 const output=resolve(root,name)
 if(relative(root,output).startsWith('..'))throw new RangeError('Site path leaves the build directory.')
 mkdirSync(dirname(output),{recursive:true})
 writeFileSync(output,value)
}
