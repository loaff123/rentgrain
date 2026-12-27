// Closed difference system d[i][j] bounds x[i] - x[j].
export function close(matrix){
  const d=matrix.map(row=>row.slice()),n=d.length
  for(let k=0;k<n;k++){
    for(let i=0;i<n;i++){
      const a=d[i][k]
      for(let j=0;j<n;j++)d[i][j]=Math.min(d[i][j],a+d[k][j])
      if(d[i][i]<0)return null
    }
  }
  return d
}
export const sum=a=>a.reduce((s,x)=>s+x,0)

export function box(d,lower,upper,total){
  const n=d.length,lo=lower.slice(),hi=upper.slice()
  for(let i=0;i<n;i++){
    for(let j=0;j<n;j++){
      lo[i]=Math.max(lo[i],lower[j]-d[j][i])
      hi[i]=Math.min(hi[i],upper[j]+d[i][j])
    }
    if(lo[i]>hi[i])return null
  }
  if(sum(lo)>total||sum(hi)<total)return null
  return {lo,hi}
}

// Call only on closed matrices with finite integral bounds.
// Lift the least point to a layer just below the total. If unit moves
// stall, fix one coordinate of a rigid group within the proximity bound.
export function integer(d,lower,upper,total,stats){
  const range=box(d,lower,upper,total)
  if(!range)return null
  const {lo,hi}=range,n=lo.length
  let gap=total-sum(lo)
  if(!gap)return lo
  if(sum(hi)===total)return hi
  const x=lo.slice()
  let active=n
  while(gap>=active){
    const delta=Math.floor(gap/active)
    active=0
    for(let i=0;i<n;i++){
      const take=Math.min(delta,hi[i]-x[i])
      x[i]+=take
      gap-=take
      if(x[i]<hi[i])active++
    }
  }
  while(gap){
    let next=-1,block=-1
    for(let i=0;i<n;i++){
      if(x[i]===hi[i])continue
      let can=true
      for(let j=0;j<n;j++)if(i!==j&&x[i]-x[j]===d[i][j]){
        can=false
        if(d[i][j]+d[j][i]===0)block=i
      }
      if(can){next=i;break}
    }
    if(next>=0){x[next]++;gap--;continue}
    if(block<0)throw Error('closure invariant')
    if(stats)stats.branches++
    // A closest same-total solution differs by fewer than 3n unit levels.
    for(let step=0;step<=3*n;step++){
      for(const sign of step?[1,-1]:[1]){
        const v=x[block]+sign*step
        if(v<lo[block]||v>hi[block])continue
        const a=lo.slice(),b=hi.slice()
        a[block]=b[block]=v
        const result=integer(d,a,b,total,stats)
        if(result)return result
      }
    }
    return null
  }
  return x
}
