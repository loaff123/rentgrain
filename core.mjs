import {close,box,integer,sum} from './integer.mjs'
import {validate} from './data.mjs'

export function permutations(n){
  const out=[]
  function visit(a){
    if(a.length===n){out.push(a);return}
    for(let i=0;i<n;i++)if(!a.includes(i))visit(a.concat(i))
  }
  visit([])
  return out
}
export function audit(p,{rooms,prices},raise=0){
  const n=validate(p)
  if(!Array.isArray(rooms)||rooms.length!==n||new Set(rooms).size!==n||
    !Array.isArray(prices)||prices.length!==n||!Number.isSafeInteger(raise)||raise<0||raise>p.rent)throw Error('allocation')
  const people=[]
  for(let i=0;i<n;i++){
    const r=rooms[i],price=prices[r]
    if(!Number.isInteger(r)||r<0||r>=n||!Number.isSafeInteger(price)||price<0||
      price>p.caps[i]+raise)throw Error('allocation')
    const surplus=p.values[i][r]-price
    const gains=prices.map((c,j)=>p.values[i][j]-c-surplus)
    people.push({room:r,price,surplus,gains,envy:Math.max(...gains)})
  }
  if(sum(prices)!==p.rent)throw Error('total')
  return {people,envy:Math.max(...people.map(r=>r.envy)),floor:Math.min(...people.map(r=>r.surplus))}
}
function assignment(p,rooms){
  const n=rooms.length
  const limits=Array(n),own=Array(n),delta=Array(n)
  rooms.forEach((r,i)=>{
    limits[r]=p.caps[i]
    own[r]=p.values[i][r]
    delta[r]=p.values[i].map(v=>own[r]-v)
  })
  return {rooms,limits,own,delta,welfare:sum(own)}
}
function closure(a,envy){
  return close(a.delta.map((row,i)=>row.map((v,j)=>i===j?0:v+envy)))
}
function least(low,high,ok){
  while(low<high){
    const mid=Math.floor((low+high)/2)
    if(ok(mid))high=mid
    else low=mid+1
  }
  return low
}
const greatest=(lo,hi,ok)=>-least(-hi,-lo,v=>ok(-v))||0

export function solve(p){
  const n=validate(p),R=p.rent
  const empty=Array(n).fill(0)
  const assignments=permutations(n).map(rooms=>assignment(p,rooms))
  assignments.sort((a,b)=>b.welfare-a.welfare)
  const W=assignments[0].welfare
  const shortfall=Math.max(0,R-sum(p.caps))
  const result={shortfall,envy:null,floor:null,choices:[],uplift:null,witness:null,
    continuousAtCaps:false,continuousWithoutCaps:false}
  const zero=[]
  // A zero-envy assignment must maximise total assigned value.
  for(const a of assignments){
    if(a.welfare<W)break
    const d=closure(a,0)
    if(!d)continue
    const free=Array(n).fill(R)
    if(!box(d,empty,free,R))continue
    result.continuousWithoutCaps=true
    if(box(d,empty,a.limits,R))result.continuousAtCaps=true
    if(integer(d,empty,free,R))zero.push({a,d})
  }
  if(zero.length){
    function match(extra){
      for(const {a,d} of zero){
        const prices=integer(d,empty,a.limits.map(x=>Math.min(R,x+extra)),R)
        if(prices)return {rooms:a.rooms,prices}
      }
      return null
    }
    result.uplift=least(Math.ceil(shortfall/n),R,match)
    result.witness=match(result.uplift)
    if(audit(p,result.witness,result.uplift).envy)throw Error('uplift')
  }
  if(shortfall)return result

  function feasible(envy,all){
    const list=[]
    for(const a of assignments){
      if(W-a.welfare>n*envy)break
      const d=closure(a,envy)
      if(!d||!integer(d,empty,a.limits,R))continue
      if(!all)return true
      list.push({a,d})
    }
    return all?list:false
  }
  const envy=result.uplift===0?0:least(1,2*R,v=>feasible(v,false))
  const list=feasible(envy,true)
  const pricesAt=({a,d},f)=>integer(d,empty,a.limits.map((v,i)=>Math.min(v,a.own[i]-f)),R)
  const floor=greatest(-R,Math.floor((W-R)/n),v=>list.some(x=>pricesAt(x,v)))
  for(const x of list){
    const prices=pricesAt(x,floor)
    if(!prices)continue
    const choice={rooms:x.a.rooms,prices}
    const check=audit(p,choice)
    if(check.envy!==envy||check.floor!==floor)throw Error('score')
    result.choices.push(choice)
  }
  if(!result.choices.length)throw Error('no result')
  return {...result,envy,floor}
}

// Extremes are separately attainable. Other prices must adjust as well.
export function endpoints(p,result,index,person,protect=true){
  const n=validate(p),choice=result.choices[index]
  if(!choice||!Number.isInteger(person)||person<0||person>=n)throw Error('selection')
  const a=assignment(p,choice.rooms),d=closure(a,result.envy),r=choice.rooms[person]
  const hi=a.limits.map((v,j)=>Math.min(v,a.own[j]-(protect?result.floor:-p.rent)))
  function get(l,h){
    const low=Array(n).fill(0),high=hi.slice()
    low[r]=l;high[r]=Math.min(high[r],h)
    return integer(d,low,high,p.rent)
  }
  const min=least(0,choice.prices[r],h=>get(0,h))
  const max=greatest(choice.prices[r],hi[r],l=>get(l,hi[r]))
  return [min,max].map(x=>({rooms:a.rooms,prices:get(x,x)}))
}

// A projection on the cent grid can have holes. Search each side separately.
export function quote(p,result,index,person,cents){
  const n=validate(p),choice=result.choices[index]
  if(!choice||!Number.isInteger(person)||person<0||person>=n||
    !Number.isSafeInteger(cents)||cents<0||cents>p.rent)throw Error('quote')
  const a=assignment(p,choice.rooms),d=closure(a,result.envy),r=choice.rooms[person]
  if(cents===choice.prices[r])return [choice]
  function get(low,high,floor=-p.rent){
    const l=Array(n).fill(0),h=a.limits.map((v,j)=>Math.min(v,a.own[j]-floor))
    l[r]=low;h[r]=Math.min(h[r],high)
    return integer(d,l,h,p.rent)
  }
  function item(x){
    if(x===choice.prices[r])return choice
    const floor=greatest(-p.rent,result.floor,f=>get(x,x,f))
    return {rooms:a.rooms,prices:get(x,x,floor)}
  }
  if(get(cents,cents))return [item(cents)]
  const near=[]
  if(get(0,cents))near.push(item(greatest(0,cents,k=>get(k,cents))))
  if(get(cents,p.rent))near.push(item(least(cents,p.rent,k=>get(cents,k))))
  return near
}
