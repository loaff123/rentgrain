import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {samples} from './samples.mjs'
import {build,sheet} from './report.mjs'
import {parse} from './data.mjs'
const read=path=>readFileSync(path==='-'?0:path,'utf8')
const integer=s=>{
  if(!/^\d+$/.test(s))throw Error('integer')
  return Number(s)
}
try{
  const [cmd,path,arg,b,c]=process.argv.slice(2)
  if(!['demo','solve','verify','csv','quote'].includes(cmd))throw Error('command')
  const p=cmd==='demo'?samples.budget:parse(read(path))
  if(cmd==='verify'){
    const raw=read(arg)
    const report=JSON.parse(raw,(key,value,ctx)=>{
      if(typeof value==='number'&&(!Number.isSafeInteger(value)||!/^(-?[1-9]\d*|0)$/.test(ctx.source)))throw Error('integer')
      return value
    })
    // A valid report has only numeric, null and Boolean leaves.
    if(raw.split(':').length!==JSON.stringify(report).split(':').length)throw Error('duplicate field')
    const {index,person,cents}=report.view
    if(!isDeepStrictEqual(report,build(p,index,person,cents)))throw Error('report mismatch')
    console.log('Verified by replay')
  }else if(cmd==='csv'){
    const r=build(p,arg===undefined?0:integer(arg)-1)
    if(!r.view.allocation)throw Error('shortfall')
    process.stdout.write(sheet(p,r.view.allocation))
  }else{
    const result=cmd==='quote'?build(p,integer(arg)-1,integer(b)-1,integer(c)):build(p)
    console.log(JSON.stringify(result,null,2))
  }
}catch(e){
  console.error(e.message)
  console.error('node cli.mjs demo | solve input.json | csv input.json [option] | quote input.json option tenant cents | verify input.json report.json')
  process.exitCode=1
}
