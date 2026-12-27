import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {solve,audit,quote,endpoints,permutations} from './core.mjs'
import {samples} from './samples.mjs'
import {validate,parse,money,amount} from './data.mjs'
import {integer,close,box,sum} from './integer.mjs'
import {build,sheet} from './report.mjs'
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
let state=7935041
const rng=m=>Math.floor((state=Math.imul(state,1664525)+1013904223>>>0)*m/2**32)
const json=f=>JSON.parse(read(f,'utf8'))
const {budget,gap,terrace,penny,short}=samples
test('damage and replay',()=>{
  for(const [name,p] of Object.entries(samples)){
    assert.deepEqual(parse(read('examples/'+name+'.json','utf8')),p)
    assert.deepEqual(build(p),json('evidence/'+name+'.json'))
  }
  const check=name=>spawnSync(process.execPath,['cli.mjs','verify','examples/gap.json','evidence/'+name+'.json'],{encoding:'utf8'})
  assert.equal(check('quote').status,0)
  const r=check('rejected')
  assert.equal(r.status,1)
  assert.match(r.stderr,/report mismatch/)
})
test('basic input gates',()=>{
  for(const bad of [null,{},[],{...budget,caps:[0]}, {...budget,caps:[null,0]},
    {...gap,rent:1e9},{...gap,rent:0},{...gap,caps:[100000,1,3]},
    {...budget,values:[[1,1],[0,100000]]},{...budget,values:[[1.2,99998.8],[100000,0]]},
    {...budget,other:1},{...budget,caps:[0,,]}])assert.throws(()=>validate(bad))
  const text=JSON.stringify(gap)
  for(const s of [text.replace('90000','9e4'),text.replace('90000','90000.00000000000001'),
    text.replace('{','{"rent":1,'),text+' '.repeat(8192)])assert.throws(()=>parse(s))
  for(const x of [' 5','1.000','0x10','1e4','2.','-2','', '1,000'])assert.throws(()=>money(x))
  for(const x of [0,25,100,99999999,100000000])assert.equal(money(amount(x)),x)
})
test('caps bind at 600 each',()=>{
  const z=solve(budget)
  assert.deepEqual([z.envy,z.floor,z.uplift,z.choices.length],[40000,-20000,20000,2])
  assert(!z.continuousAtCaps&&z.continuousWithoutCaps)
  assert.throws(()=>audit(budget,z.witness))
  assert.equal(audit(budget,z.witness,z.uplift).envy,0)
})
test('shortfall has no allocation',()=>{
  const z=build(short)
  assert.equal(z.solution.shortfall,3000)
  assert.equal(z.view.allocation,null)
  assert.throws(()=>build(short,0,0,1))
})
test('integer obstruction even with unlimited budgets',()=>{
  const z=solve(penny)
  assert(z.continuousAtCaps)
  assert.equal(z.envy,1)
  assert.equal(z.uplift,null)
})
test('balance and caps cannot be bypassed',()=>{
  for(const c of [{rooms:[0,0],prices:[50000,50000]},{rooms:[0,1],prices:[50000,50001]},
      {rooms:[1,0],prices:[70000,30000]}, {rooms:[0,1],prices:[50000.5,49999.5]}])
    assert.throws(()=>audit(budget,c))
  assert.throws(()=>build(terrace,2))
  assert.throws(()=>build(terrace,0,4))
  assert.throws(()=>build(terrace,0,0,120001))
  assert.match(sheet(terrace,solve(terrace).choices[1]),/T1,B,303.75/)
})
test('odd cent inside price extremes',()=>{
  const v=build(gap,0,2,30001).view
  assert.deepEqual(v.offers.map(t=>t.prices[2]),[30000,30002])
  assert.deepEqual(v.relaxed.map(t=>t.prices[2]),[20000,40000])
  assert.deepEqual(v.strict.map(t=>t.prices[2]),[40000,40000])
})
test('stalled lift needs a downward move and a rigid pair',()=>{
  const d=[[0,0,100],[0,0,100],[100,100,0]],stats={branches:0}
  assert.deepEqual(integer(d,[0,0,0],[10,10,1],4,stats),[2,2,0])
  assert(stats.branches>0)
  assert.equal(integer(d,[0,0,1],[10,10,1],4),null)
  assert.equal(close([[0,1],[-2,0]]),null)
})
test('3000 exhaustive boxes, arbitrary slack, ties, huge offsets and disconnected blocks',()=>{
  for(let k=0;k<3000;k++){
    const n=2+rng(5),base=seq(n,()=>rng(5)+(k%2?10000000:0))
    const low=base.map(x=>x-rng(2)),high=base.map(x=>x+rng(3))
    const d=seq(n,i=>seq(n,j=>i===j?0:base[i]-base[j]+(k%3&&i%2!==j%2?10:rng(4))))
    const valid=x=>x.every((a,i)=>a>=low[i]&&a<=high[i]&&x.every((b,j)=>a-b<=d[i][j]))
    const totals=new Set()
    function enumerate(x){
      const i=x.length
      if(i===n){if(valid(x))totals.add(sum(x));return}
      for(let v=low[i];v<=high[i];v++)enumerate([...x,v])
    }
    enumerate([])
    const c=close(d)
    for(let s=sum(low)-1;s<=sum(high)+1;s++){
      const x=integer(c,low,high,s)
      assert.equal(!!x,totals.has(s))
      if(x)assert(valid(x)&&sum(x)===s)
      assert.equal(!!box(c,low,high,s),s>=Math.min(...totals)&&s<=Math.max(...totals))
    }
  }
})
function splits(n,r){
  if(n===1)return [[r]]
  return seq(r+1,i=>splits(n-1,r-i).map(a=>[i,...a])).flat()
}
test('every quote and both endpoints vs every payment on 90 small inputs',()=>{
  for(let k=0;k<90;k++){
    const n=2+rng(3),rent=1+rng(9),grid=splits(n,rent)
    const p={rent,caps:grid[rng(grid.length)].map(v=>Math.min(rent,v+rng(5))),values:seq(n,()=>grid[rng(grid.length)])}
    const z=solve(p)
    z.choices.forEach(({rooms},index)=>{
      const valid=grid.filter(prices=>rooms.every((r,i)=>prices[r]<=p.caps[i])&&audit(p,{rooms,prices}).envy===z.envy)
      for(let i=0;i<n;i++){
        const r=rooms[i]
        for(const strict of [true,false]){
          const a=valid.filter(prices=>!strict||audit(p,{rooms,prices}).floor===z.floor).map(x=>x[r])
          assert.deepEqual(endpoints(p,z,index,i,strict).map(x=>x.prices[r]),[Math.min(...a),Math.max(...a)])
        }
        const a=valid.map(x=>x[r])
        for(let t=0;t<=rent;t++){
          const target=[...new Set([Math.max(...a.filter(x=>x<=t)),Math.min(...a.filter(x=>x>=t))].filter(Number.isFinite))]
          assert.deepEqual(quote(p,z,index,i,t).map(c=>{
            assert.equal(audit(p,c).envy,z.envy)
            const best=Math.max(...valid.filter(x=>x[r]===c.prices[r]).map(prices=>audit(p,{rooms,prices}).floor))
            assert.equal(audit(p,c).floor,best)
            if(c.prices[r]===z.choices[index].prices[r])assert.deepEqual(c,z.choices[index])
            return c.prices[r]
          }),target)
        }
      }
    })
  }
})
test('fractional feasibility on 70 small inputs, rational grids of denominator 1 through n',()=>{
  for(let k=0;k<70;k++){
    const n=2+rng(2),rent=1+rng(7),grid=splits(n,rent)
    const p={rent,caps:seq(n,()=>rng(rent+1)),values:seq(n,()=>grid[rng(grid.length)])}
    const z=solve(p)
    let free=false,limited=false
    for(let scale=1;scale<=n;scale++)for(const rooms of permutations(n))for(const x of splits(n,rent*scale)){
      if(rooms.every((r,i)=>x.every((v,j)=>scale*(p.values[i][r]-p.values[i][j])>=x[r]-v))){
        free=true
        if(rooms.every((r,i)=>x[r]<=p.caps[i]*scale))limited=true
      }
    }
    assert.deepEqual([z.continuousAtCaps,z.continuousWithoutCaps],[limited,free])
  }
})

test('replay rejects a shadow field and an almost-integral price',()=>{
  const valid=read('evidence/quote.json','utf8')
  for(const input of [valid.replace('30001','30001.000000000000001'),valid.replace('{','{"solution":null,')]){
    const r=spawnSync(process.execPath,['cli.mjs','verify','examples/gap.json','-'],{encoding:'utf8',input})
    assert.equal(r.status,1)
    assert.match(r.stderr,/^(integer|duplicate field)/)
  }
})
