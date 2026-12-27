import {solve,quote,endpoints,audit} from './core.mjs'
import {amount} from './data.mjs'

export function inspect(p,z,index=0,person=0,cents=null){
  if(!Number.isInteger(index)||index<0||!Number.isInteger(person)||person<0||person>=p.caps.length)throw Error('selection')
  if(z.shortfall){
    if(index||person||cents!==null)throw Error('shortfall')
    return {index,person,cents,allocation:null}
  }
  const choice=z.choices[index]
  if(!choice)throw Error('selection')
  const explain=c=>({...c,...audit(p,c)})
  const strict=endpoints(p,z,index,person).map(explain)
  const relaxed=endpoints(p,z,index,person,false).map(explain)
  const offers=cents===null?[]:quote(p,z,index,person,cents).map(explain)
  return {index,person,cents,allocation:explain(choice),strict,relaxed,offers}
}
export function build(p,index,person,cents){
  const solution=solve(p)
  return {input:p,solution,view:inspect(p,solution,index,person,cents)}
}
export function sheet(p,choice){
  const {people}=audit(p,choice)
  return ['tenant,room,payment',...people.map(({room,price},i)=>
    ['T'+(i+1),String.fromCharCode(65+room),amount(price)].join(','))].join('\n')+'\n'
}
