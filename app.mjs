import {samples} from './samples.mjs'
import {amount,money,validate,MAX} from './data.mjs'
import {inspect,sheet} from './report.mjs'

const el=id=>document.getElementById(id)
const text=(id,s)=>el(id).textContent=s
const dialog=document.querySelector('dialog')
const letters='ABCDEF'
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const tenant=i=>'T'+(i+1)
const cash=x=>(x<0?'−':'')+'$'+amount(Math.abs(x))
let zh=false,key='terrace',custom,p,z,view,worker
const t=(en,cn)=>zh?cn:en
const names={
  terrace:['Four housemates','四人合租'],budget:['Budget conflict','预算冲突'],gap:['One-cent gap','一分之差'],
  penny:['Rounding trap','取整难题'],short:['Rent shortfall','总预算不足'],custom:['My household','我的方案']
}
function labels(){
  document.documentElement.lang=zh?'zh-Hans':'en'
  document.title=t('RentGrain · Room and rent planner','RentGrain · 合租分房分租')
  el('lang').lang=zh?'en':'zh-Hans'
  const copy={
    lang:['简体中文','English'],local:['Runs on this device','在本机计算'],title:['Split the rent, room by room','分房间，算租金'],
    intro:['One room each. Every payment stays within budget.','每人一间，付款不超过个人预算。'],
    edit:['Edit household','编辑合租信息'],allocation:['Room assignments','房间分配'],tie:['Tied plans','并列方案'],
    cardHint:['Select a tenant to test a payment. The bars show how much of each budget is used.','选择租客试算金额。进度条表示租金占个人预算的比例。'],
    compare:['Would anyone switch?','换房能划算多少？'],
    hint:['Each cell shows the change in net value if that tenant took the room at its listed price.','每个数字表示该租客按标价换到相应房间后的净收益变化。'],
    legend:['Own = assigned room. Zero means a tie. Positive numbers show a preferred room, even if it costs too much.','“本房”是已分配房间，零表示两者相同。正数表示更喜欢该房间，哪怕超出预算。'],
    test:['Try payment','试算'],prompt:['Proposed payment ($)','希望支付的金额（元）'],
    save:['Plan CSV','付款表 CSV'],report:['Full report JSON','完整报告 JSON'],source:['Inputs JSON','输入 JSON'],
    how:['How the split works','分配原理'],
    model:['Net value is your valuation minus the price. Envy is your largest possible gain from switching, counting all rooms. First minimise the worst envy across tenants, then maximise the lowest net value. Each tied assignment gets one price example. Offers keep rooms and worst envy fixed but can lower the minimum net value. CSV always uses the selected plan. The JSON report includes private valuations and any trial results.','净收益等于个人估值减房价。嫉妒值是换到任何其他房间能得到的最大正收益。先让全体最大嫉妒值最低，再让最低净收益尽可能高。每种并列分房展示一组价格。试算固定房间和最大嫉妒值，可能降低最低净收益。CSV 始终导出所选正式方案，JSON 报告包含私人估值和试算。'],
    footer:['Use one rental period throughout. Illustrative cases only. Edits are lost on reload. Review together before agreeing.','请统一租期单位。示例仅供演示，刷新后编辑内容丢失。请共同复核后再决定。'],
    dialogtitle:['Household inputs','合租信息'],total:['Total rent ($)','总租金（元）'],count:['Tenants','租客人数'],
    instructions:['Enter each spending limit and how that person would divide the full rent across rooms. Every row of room values must sum to the rent. Use up to two decimals.','填写每人预算上限和对每间房的估值。每人的房间估值合计必须等于总租金，最多两位小数。'],
    run:['Calculate split','计算方案']
  }
  for(const [id,pair] of Object.entries(copy))text(id,t(...pair))
  el('sample').setAttribute('aria-label',t('Household example','合租案例'))
  el('cancel').setAttribute('aria-label',t('Cancel','取消'))
  el('sample').replaceChildren(...Object.keys(names).filter(k=>k!=='custom'||custom).map(k=>new Option(t(...names[k]),k)))
  el('sample').value=key
}
function load(k){
  key=k;p=k==='custom'?custom:samples[k]
  labels()
  z=view=null
  el('work').hidden=true
  text('status',t('Calculating…','计算中…'))
  worker?.terminate()
  const fail=()=>text('status',t('Calculation failed. Reload or change the inputs.','计算失败，请刷新或调整输入。'))
  worker=new Worker('./worker.mjs',{type:'module'})
  worker.onerror=fail
  worker.onmessage=({data,target})=>{
    if(target!==worker)return
    if(data.error){fail();return}
    z=data.result
    text('status','')
    view=k==='gap'?inspect(p,z,0,2,30001):inspect(p,z)
    render()
  }
  worker.postMessage(p)
}
function render(){
  el('work').hidden=false
  const none=!!z.shortfall
  const stats=[[t('Total rent','总租金'),cash(p.rent)],[t('Tenants','租客人数'),p.caps.length],
    [t('Lowest net value','最低净收益'),none?'—':cash(z.floor)],[t('Worst envy','最大嫉妒值'),none?'—':cash(z.envy)]]
  el('metrics').innerHTML=stats.map(([label,v])=>'<div><span>'+label+'</span><strong>'+v+'</strong></div>').join('')
  let note
  if(none)note=t('Budgets fall short by '+cash(z.shortfall)+'. No payment plan is possible.','总预算还差 '+cash(z.shortfall)+'，无法生成付款方案。')
  else if(!z.envy)note=t('No tenant gains by switching rooms at these prices.','按这组价格，任何人换房都不会增加净收益。')
  else if(z.uplift===null)note=t('No whole-cent split eliminates envy, even without caps.','即使取消预算限制，按分计价仍无法消除嫉妒。')
  else note=t('Zero envy would require raising every limit by a common allowance of at least '+cash(z.uplift)+'. This is a hypothetical test only.','若统一上调预算上限，至少增加 '+cash(z.uplift)+' 才能消除嫉妒。仅为假设检验。')
  if(z.envy&&z.continuousAtCaps)note+=t(' Fractional cents would work within budget.',' 允许不足一分的金额即可在预算内消除嫉妒。')
  if(z.floor<0)note+=t(' Someone pays more than their own valuation.',' 有人的租金高于自己的估值。')
  text('message',note)
  el('message').className=none||z.envy||z.floor<0?'warn':''
  el('plan').hidden=el('save').disabled=none
  if(none){for(const id of ['cards','gains','offers','limits','option'])el(id).replaceChildren();return}
  el('option').replaceChildren(...z.choices.map((_,i)=>new Option((i+1)+' / '+z.choices.length,i)))
  el('option').value=view.index
  draw()
}
const shades=['#d5e6d4','#f6dbaf','#d3e2ec','#efc9ba','#ded9ee','#e4e2bc']
function room(r){
  const mirror=r%2?'translate(110 0) scale(-1 1)':''
  const bed=r%3===0?32:42
  return '<div class="blueprint" style="--shade:'+shades[r]+'"><b>'+letters[r]+'</b>'+
    '<svg viewBox="0 0 110 84" aria-hidden="true"><g transform="'+mirror+'" stroke="currentColor" stroke-width="1.4" fill="none">'+
    '<path d="M25 78H6V6H104V78H49" stroke-width="3"/><path d="M25 78V54A24 24 0 0 1 49 78M62 4H92V8H62Z"/>'+
    '<rect x="11" y="11" width="'+bed+'" height="54" rx="2" fill="#ffffff6e"/><rect x="16" y="14" width="'+(bed-10)+'" height="9" rx="2"/>'+
    '<path d="M11 28h'+bed+'M11 32h'+bed+'M63 11h36v15H63ZM74 26v5q7 6 14 0v-5M69 64h30v9H69ZM84 64v9"/>'+
    '<circle cx="93" cy="51" r="6"/><path d="M93 57V45M87 51H99"/></g></svg></div>'
}
function draw(){
  const {allocation:a,person}=view,n=p.caps.length
  el('cards').style.setProperty('--n',n<=4?n:3)
  el('cards').innerHTML=a.people.map(({room:r,price},i)=>
    '<button data-i="'+i+'" aria-pressed="'+(i===person)+'">'+room(r)+'<div class="info"><div><b>'+tenant(i)+'</b><strong>'+cash(price)+'</strong></div>'+
    '<div class="bar"><span style="width:'+(p.caps[i]?100*price/p.caps[i]:0)+'%"></span></div><small>'+t('Limit','预算')+' '+cash(p.caps[i])+'</small></div></button>').join('')
  el('gains').innerHTML='<table aria-labelledby="compare"><thead><tr><th scope="col">'+t('Room','房间')+'</th>'+seq(n,i=>'<th scope="col">'+letters[i]+'</th>')+'</tr></thead><tbody>'+
    a.people.map(({room,gains},i)=>'<tr class="'+(person===i?'selected':'')+'"><th scope="row">'+tenant(i)+'</th>'+
    gains.map((v,j)=>j===room?'<td class="own">'+t('Own','本房')+'</td>':'<td class="'+(v>0?'warn':v?'':'tie')+'">'+(v>0?'+':v<0?'−':'')+amount(Math.abs(v))+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
  const gains=el('gains')
  gains.tabIndex=gains.scrollWidth>gains.clientWidth?0:-1
  const r=a.rooms[person]
  text('tenant',tenant(person)+t(' · Room ',' · 房间 ')+letters[r])
  const range=pair=>[...new Set(pair.map(c=>cash(c.prices[r])))].join(' – ')
  el('limits').innerHTML=[[t('Net value','净收益'),cash(a.people[person].surplus)],[t('Both goals fixed','两项目标均保持'),range(view.strict)],
    [t('Only worst envy fixed','仅保持最大嫉妒值'),range(view.relaxed)]].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')+
    '<p>'+t('Endpoints only. Some cents between them may be impossible. Each trial finds the highest possible minimum net value at that payment. It may be lower than in the plan.','仅显示端点，中间可能有不可行的金额。试算在指定金额下最大化最低净收益，仍可能低于原方案。')+'</p>'
  el('price').value=amount(view.cents??a.prices[r])
  offers()
}
function offers(){
  const {allocation:a,person,cents,offers:rows}=view
  const exact=rows[0]?.prices[a.rooms[person]]===cents
  el('offers').innerHTML=!rows.length?'':(exact?t('Feasible trial','试算可行'):t('Unavailable. Nearest feasible payments','金额不可行，最接近的可行金额'))+
    rows.map(c=>'<div>'+c.people.map(({price},i)=>(i===person?'<b>':'')+tenant(i)+' '+cash(price)+(i===person?'</b>':'')).join(' · ')+'<br>'+t('Lowest net value ','最低净收益 ')+cash(c.floor)+'</div>').join('')+
    t('CSV keeps the original plan.','CSV 保留原付款方案。')
}
el('cards').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const i=Number(b.dataset.i)
  view=inspect(p,z,view.index,i);draw()
  el('cards').children[i].focus({preventScroll:true})
}
el('option').onchange=e=>{view=inspect(p,z,Number(e.target.value),view.person);draw()}
el('price').oninput=()=>{view={...view,cents:null,offers:[]};offers()}
el('try').onsubmit=e=>{
  e.preventDefault()
  try{
    view=inspect(p,z,view.index,view.person,money(el('price').value))
    offers()
  }catch{text('offers',t('Enter 0 to ','请输入 0 至 ')+amount(p.rent)+t(' with up to two decimal places.','，最多两位小数。'))}
}
el('lang').onclick=()=>{
  const draft=el('price').value
  zh=!zh;labels()
  if(z){render();el('price').value=draft}
}
el('sample').onchange=e=>load(e.target.value)
el('cancel').onclick=()=>dialog.close()
function fields(){
  const n=+el('size').value
  const input=(i,j)=>'<label>'+(j<0?t('Limit','预算'):letters[j])+'<input id="v'+i+'_'+j+'" required inputmode="decimal" maxlength="10"></label>'
  el('rows').innerHTML=seq(n,i=>'<fieldset><legend>'+tenant(i)+' <span id="sum'+i+'"></span></legend>'+input(i,-1)+seq(n,j=>input(i,j))+'</fieldset>')
}
function update(){
  text('error','')
  const n=+el('size').value
  for(let i=0;i<n;i++){
    try{
      let left=money(el('rent').value)
      for(let j=0;j<n;j++)left-=money(el('v'+i+'_'+j).value)
      text('sum'+i,left?t('Remaining ','还需分配 ')+cash(left):'✓')
    }catch{text('sum'+i,'')}
  }
}
el('edit').onclick=()=>{
  el('rent').value=amount(p.rent)
  el('size').value=p.caps.length
  fields()
  p.caps.forEach((v,i)=>{
    el('v'+i+'_-1').value=amount(v)
    p.values[i].forEach((x,j)=>el('v'+i+'_'+j).value=amount(x))
  })
  update();dialog.showModal()
}
el('size').onchange=()=>{
  const draft=new Map([...el('rows').querySelectorAll('input')].map(x=>[x.id,x.value]))
  fields()
  for(const input of el('rows').querySelectorAll('input'))input.value=draft.get(input.id)??'0'
  update()
}
el('editor').oninput=e=>{if(e.target!==el('size'))update()}
el('editor').onsubmit=e=>{
  e.preventDefault()
  try{
    const n=+el('size').value,rent=money(el('rent').value),caps=[],values=[]
    if(!rent||rent>MAX)throw Error('rent')
    for(let i=0;i<n;i++){
      const get=j=>money(el('v'+i+'_'+j).value)
      caps.push(get(-1))
      values.push(Array.from({length:n},(_,j)=>get(j)))
      if(caps[i]>rent||values[i].reduce((s,x)=>s+x)!==rent){
        text('error',tenant(i)+t(' needs a limit at or below rent and room values adding to rent.',' 的预算不能超过总租金，房间估值之和必须等于总租金。'))
        return
      }
    }
    const draft={rent,caps,values}
    validate(draft);custom=draft;dialog.close();load('custom')
  }catch{text('error',t('Use nonnegative amounts up to 1000000.00 with at most two decimals. Rent must be positive.','请输入不超过 1000000.00 的非负金额，最多两位小数。租金必须为正。'))}
}
function download(name,content,type='application/json'){
  const a=document.createElement('a')
  a.download='rentgrain-'+name
  a.href=URL.createObjectURL(new Blob([content],{type}))
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
const json=o=>JSON.stringify(o,null,2)+'\n'
el('source').onclick=()=>download('input.json',json(p))
el('report').onclick=()=>download('report.json',json({input:p,solution:z,view}))
el('save').onclick=()=>download('payments.csv',sheet(p,view.allocation),'text/csv')
load('terrace')
