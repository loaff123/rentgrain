import {solve} from './core.mjs'
self.onmessage=({data})=>{
  try{self.postMessage({result:solve(data)})}
  catch{self.postMessage({error:true})}
}
