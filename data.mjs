export const MAX=100000000
const valid=(x,m)=>Number.isSafeInteger(x)&&x>=0&&x<=m
export function validate(p){
  if(!p||Object.keys(p).sort().join()!=='caps,rent,values')throw Error('fields')
  const {rent,caps,values}=p
  if(!valid(rent,MAX)||!rent)throw Error('rent')
  const n=caps?.length
  if(!Array.isArray(caps)||n<2||n>6||!Array.isArray(values)||values.length!==n)throw Error('size')
  for(let i=0;i<n;i++){
    if(!valid(caps[i],rent))throw Error('caps')
    const v=values[i]
    if(!Array.isArray(v)||v.length!==n)throw Error('size')
    let total=0
    for(let j=0;j<n;j++){
      if(!valid(v[j],rent))throw Error('values')
      total+=v[j]
    }
    if(total!==rent)throw Error('sum')
  }
  return n
}
export function parse(s){
  if(typeof s!=='string'||s.length>8192)throw Error('size')
  // Only the three literal field names can be strings in this schema.
  if(s.split('"').length!==7||s.includes('\\')||/[.eE]/.test(s.replace(/"values"|"rent"|"caps"/g,'')))throw Error('fields')
  const p=JSON.parse(s,(k,v,ctx)=>{
    if(typeof v==='number'&&ctx?.source&&!/^\d+$/.test(ctx.source))throw Error('integer')
    return v
  })
  validate(p)
  return p
}
export function money(s){
  if(!/^\d{1,7}(\.\d{1,2})?$/.test(s))throw Error('money')
  const [a,b='']=s.split('.')
  return Number(a)*100+Number(b.padEnd(2,'0'))
}
export function amount(v){return (v/100).toFixed(2)}
