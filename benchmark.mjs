import {solve,audit,permutations} from './core.mjs'
import {samples} from './samples.mjs'
import assert from 'node:assert/strict'
import os from 'node:os'

const seed=173652
let state=seed
const random=m=>Math.floor(m*((state=Math.imul(state,1664525)+1013904223>>>0)/2**32))
const arr=(n,f)=>Array.from({length:n},(_,i)=>f(i))
function make(n,rent){
  const caps=arr(n,()=>Math.floor((.68+random(98)/100)*rent/n))
  let gap=rent-caps.reduce((s,v)=>s+v,0)
  if(gap>0)caps[0]+=gap
  const values=arr(n,()=>{
    const cuts=[0,...arr(n-1,()=>random(rent+1)),rent].sort((a,b)=>a-b)
    return arr(n,j=>cuts[j+1]-cuts[j])
  })
  return {rent,caps,values}
}
const better=(x,y)=>!y||x.envy<y.envy||(x.envy===y.envy&&x.floor>y.floor)
function heuristic(p,local){
  const {caps,values,rent}=p,n=caps.length
  let best
  const equal=Array(n).fill(0)
  for(let left=rent;left;){
    const open=equal.filter((x,i)=>x<caps[i]).length
    const step=Math.max(1,Math.floor(left/open))
    for(let i=0;i<n&&left;i++){
      const add=Math.min(left,step,caps[i]-equal[i])
      equal[i]+=add;left-=add
    }
  }
  for(const rooms of permutations(n)){
    const prices=Array(n)
    rooms.forEach((r,i)=>prices[r]=equal[i])
    function score(){
      let envy=0,floor=rent
      for(let i=0;i<n;i++){
        const v=values[i],own=v[rooms[i]]-prices[rooms[i]]
        floor=Math.min(own,floor)
        for(let j=0;j<n;j++)envy=Math.max(envy,v[j]-prices[j]-own)
      }
      return {envy,floor}
    }
    let now=score()
    if(local){
      for(let step=2**Math.floor(Math.log2(rent));step;step=Math.floor(step/2)){
        for(;;){
          let change
          for(const x of rooms)for(let j=0;j<n;j++){
            const y=rooms[j]
            if(x===y||prices[x]<step||prices[y]+step>caps[j])continue
            prices[x]-=step;prices[y]+=step
            const t=score()
            if(better(t,now)){now=t;change=[x,y]}
            prices[x]+=step;prices[y]-=step
          }
          if(!change)break
          prices[change[0]]-=step;prices[change[1]]+=step
        }
      }
    }
    if(better(now,best))best={...now,rooms,prices}
  }
  const check=audit(p,best)
  assert.equal(check.envy,best.envy)
  assert.equal(check.floor,best.floor)
  return best
}
function time(f,limit=3000){
  const start=performance.now(),{envy,floor}=f(),ms=+(performance.now()-start).toFixed(4)
  assert(ms<=limit)
  return {envy,floor,ms}
}
function compare(input,i){
  const row={input}
  const run=[()=>row.equal=time(()=>heuristic(input,false)),()=>row.local=time(()=>heuristic(input,true)),()=>row.exact=time(()=>solve(input))]
  for(let j=0;j<3;j++)run[(j+i)%3]()
  assert(!better(row.equal,row.local)&&!better(row.local,row.exact))
  return row
}
const examples=Object.entries(samples).filter(([k])=>k!=='short').map(([name,p],i)=>({name,...compare(p,i)}))
const rows=arr(120,i=>compare(make(2+i%4,100000),i))
const summary={}
for(const k of ['equal','local','exact']){
  const times=rows.map(r=>r[k].ms).sort((a,b)=>a-b)
  const worse=rows.filter(r=>r[k].envy>r.exact.envy).length
  const weaker=rows.filter(r=>r[k].envy===r.exact.envy&&r[k].floor<r.exact.floor).length
  summary[k]={worseEnvy:worse,worseFloorOnly:weaker,tie:120-worse-weaker,
    zero:rows.filter(r=>!r[k].envy).length,medianMs:(times[59]+times[60])/2,maxMs:times.at(-1)}
}
const symmetric=(rent,row)=>({rent,caps:Array(6).fill(rent),values:Array(6).fill(row)})
const stress=[...arr(12,()=>make(6,1e8)),symmetric(99999996,Array(6).fill(16666666)),
  symmetric(1e8,[25000000,25000000,25000000,25000000,0,0]),
  {rent:1e8,caps:Array(6).fill(2e7),values:arr(6,i=>arr(6,j=>i===j||(i+1)%6===j?5e7:0))}].map(input=>{
    let z
    const scores=time(()=>z=solve(input),10000)
    return {...scores,count:z.choices.length,continuous:z.continuousAtCaps,input}
  })
console.log(JSON.stringify({seed,node:process.version,cpu:os.cpus()[0].model,peakKiB:process.resourceUsage().maxRSS,summary,examples,stress,rows}))
