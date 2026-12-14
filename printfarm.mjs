// SPDX-License-Identifier: Apache-2.0
// PrintFarm | Synthetic planning records. No printer control.
const farm = {
  // Job: ID, part, material, color, net grams, units
  orders: [
    ['J41','seed tray','PETG','teal',120,2],
    ['J42','marker','PLA','white',40,3],
    ['J43','plant tag','PLA','white',45,4],
    ['J44','coaster','PETG','teal',70,2],
    ['J45','plant pot','PLA','black',90,1]
  ],
  // Spool: ID, material, color, remaining grams, already allocated, state
  stock: [
    ['T1','PETG','teal',400,130,'ready'],
    ['T2','PETG','teal',410,0,'hold'],
    ['T3','PETG','teal',180,50,'ready'],
    ['W1','PLA','white',250,80,'ready'],
    ['W2','PLA','white',230,32,'ready'],
    ['B1','PLA','black',100,0,'ready']
  ],
  // Machine: ID, approved materials for this demo, latest work order, state
  machines: [
    ['Aster',['PLA','PETG'],'M14','hold'],
    ['Birch',['PLA'],'M15','ready'],
    ['Cedar',['PLA','PETG'],'M16','ready']
  ]
}
function plan(data) {
  const free = new Map(data.stock.map(([id,,,g,res]) => [id,g-res]))
  if ([...free.values()].some(g => !Number.isSafeInteger(g) || g<0)) throw Error('Invalid free mass')
  return data.orders.map(([job,part,kind,color,g,n]) => {
    const need = Math.ceil(g*n*11/10)
    const machine = data.machines.find(([,types,,s])=>s==='ready' && types.includes(kind))
    const eligible = data.stock.filter(([,m,c,,,s])=>s==='ready' && m===kind && c===color)
      .sort(([a],[b])=>free.get(a)-free.get(b)||(a<b?-1:a>b?1:0))
    const spool = eligible.find(([id])=>free.get(id)>=need)
    const before = eligible.map(([id])=>id+'='+free.get(id)+'g').join(', ') || 'none'
    if(!machine || !spool) return {job,part,kind,color,need,before,status:machine?'SHORT':'NO_MACHINE'}
    const id = spool[0]
    free.set(id,free.get(id)-need)
    return {job,part,kind,color,need,before,status:'READY',spool:id,after:free.get(id),machine:machine[0]}
  })
}
function check(ok,msg){if(!ok) throw Error(msg)}
const rows = plan(farm)
function test(){
  const expected = [
    ['J41',264,'READY','T1',6,'Cedar'],
    ['J42',132,'READY','W1',38,'Birch'],
    ['J43',198,'READY','W2',0,'Birch'],
    ['J44',154,'SHORT',null,null,null],
    ['J45',99,'READY','B1',1,'Birch']
  ]
  const actual = rows.map(r=>[r.job,r.need,r.status,r.spool,r.after,r.machine])
  check(JSON.stringify(actual)===JSON.stringify(expected),'plan mismatch')
  check(rows[3].before==='T1=6g, T3=130g','prior allocation or hold ignored')
  const held = {...farm,machines:farm.machines.slice(0,1)}
  check(plan(held).every(r=>r.status==='NO_MACHINE'),'machine hold')
  const trial = {...farm,orders:[['X','sample','PLA','white',1,1]],stock:[['A','PLA','white',1,0,'ready'],['B','PLA','white',1,0,'ready']]}
  check(plan(trial)[0].need===2 && plan(trial)[0].status==='SHORT','round up and no pooling')
  const reorder = {...farm,stock:[...farm.stock].reverse()}
  check(JSON.stringify(plan(reorder))===JSON.stringify(rows),'stock order changed result')
  let rejected=false
  try{plan({...farm,stock:[['X','PLA','black',1,2,'ready']]})}catch(e){rejected=e.message==='Invalid free mass'}
  check(rejected,'overbooked stock')
  const released=plan({...farm,stock:farm.stock.map(s=>s[0]==='T2'?[...s.slice(0,5),'ready']:s)})
  check(released[3].spool==='T2' && released[3].after===256,'release counterfactual')
  const noEarlierOrder=plan({...farm,orders:farm.orders.slice(1)})
  check(noEarlierOrder[2].spool==='T1' && noEarlierOrder[2].after===116,'cancellation counterfactual')
  check(plan({...trial,stock:[['B','PLA','white',2,0,'ready'],['A','PLA','white',2,0,'ready']]})[0].spool==='A','tie break')
  return '13 checks passed'
}
function documents(){
  const docs = {rules:'PrintFarm shift DELTA. Synthetic allocation policy. Process jobs in listed order. Reserve 110 percent of net grams times units, rounding up once per job. Subtract existing reservations. Never combine spools. Exclude holds. Choose smallest sufficient free spool of exact material and color, then lowest ID. First compatible ready machine wins. Machines can serve successive jobs. This is an allocation plan, not a runtime schedule.'}
  for(const [id,m,c,g,res,s] of farm.stock) docs['spool-'+id]='Inventory '+id+' at shift start: '+c+' '+m+', '+g+'g remaining minus '+res+'g reserved = '+(g-res)+'g free. State '+s+'. A hold excludes this spool regardless of free mass.'
  for(const [id,types,ticket,s] of farm.machines) docs[ticket]='Maintenance '+ticket+' for '+id+': '+s+'. Demo material list: '+types.join(', ')+'. '+(s==='hold'?'Exclude from allocations until released.':'Available for sequential jobs.')
  for(const [i,r] of rows.entries()){
    const [,part,,,g,n]=farm.orders[i]
    docs['job-'+r.job]=['SHIFTDELTA'+r.job,r.job,part,r.kind,r.color,'net',g+'g x',n,'with allowance',r.need+'g.','Before allocation:',r.before+'.',r.status,r.spool?r.spool+' leaves '+r.after+'g on '+r.machine+'.':'No single ready spool fits. T2 is on hold. J41 already reserved 264g of T1.'].join(' ')
  }
  return docs
}
async function build(){
  const {mkdirSync:mkdir,writeFileSync:write,readFileSync:read,copyFileSync:copy,mkdtempSync:temp} = await import('node:fs')
  const {join,resolve}=await import('node:path')
  const {tmpdir}=await import('node:os')
  const {spawn,execFileSync}=await import('node:child_process')
  const {createInterface}=await import('node:readline')
  const {createHash}=await import('node:crypto')
  const root=temp(join(tmpdir(),'printfarm-'))
  const out=resolve('printfarm-'+root.split('printfarm-').at(-1))
  const skills=join(root,'skills'), managed=join(root,'managed'), config=join(root,'box.json')
  const mounts=join(root,'mounts.json'), audit=join(root,'audit'), boxdir=join(root,'.knolo','box')
  const image=join(out,'skills.v5'), bundle=join(out,'J44.receipt.json')
  const json=f=>JSON.parse(read(f,'utf8'))
  const save=(f,obj)=>write(f,JSON.stringify(obj,null,2)+'\n')
  mkdir(out)
  console.log('Output:',out)
  for(const p of [skills,managed,audit]) mkdir(p)
  const docs=documents()
  for(const [key,words] of Object.entries(docs)){
    mkdir(join(skills,key));write(join(skills,key,'SKILL.md'),words+'\n')
  }
  write(join(out,'README.md'),"# PrintFarm | The spool that looked free\n\nA synthetic shift with five print jobs, three machines and six spools. The question is whether J44 can run after earlier jobs have reserved stock. The shift is fictional. No hardware control, equipment guidance or real customer data.\n\n## Replay\n\nUse Node 22 from an empty directory with printfarm.mjs. Run node printfarm.mjs --test for the dependency-free checks. Run node printfarm.mjs --source-only to regenerate the text records without installing anything.\n\nFor a fresh image and receipts, run these commands in that directory.\n\n    npm install --ignore-scripts --no-audit --no-fund --save-exact @knolo/box@0.1.3 @knolo/mcp@0.2.5 @knolo/cli@6.2.12\n    node printfarm.mjs\n\nAfter installation, the workflow uses local files and stdio. The generator uses a new temporary home for Knolo. The output directory has a unique name on each run. Keep each image and receipt together. Compare pins within the same run because builds can include timestamps.\n\n## Decision to verify\n\nSearch SHIFTDELTAJ44. Two 70 g coasters require 154 g including the 10% allowance. T1 started with 270 g free, then J41 reserved 264 g. T3 has 130 g. T2 has 410 g but remains on hold. J44 therefore waits. Releasing T2 would leave 256 g after the job. Cancelling J41 instead would leave 116 g on T1. These are independent alternatives.\n\nControl query SHIFTDELTAJ43 shows that equality counts. Exactly 198 g is available on W2 and the job fits with zero left.\n\n## Review the evidence\n\nFrom inside a completed output directory, with the parent dependencies installed, run\n\n    node ../node_modules/@knolo/cli/bin/knolo.mjs receipt verify J44.receipt.json --pack skills.v5\n    node ../node_modules/@knolo/cli/bin/knolo.mjs receipt cite J44.receipt.json --pack skills.v5\n\nCompare cite.json and pin.json. The receipt establishes retrieval integrity. The allocation tests separately check the decision. The negative control changes one byte in a temporary copy and expects verification to fail.\n\n## Licensing\n\nOriginal synthetic data and code released under Apache-2.0. https://www.apache.org/licenses/LICENSE-2.0\nAI-assisted example for HiveForensics-AI/knolo-core issue 294, Lane 3.")
  save(join(out,'source.json'),{farm,rows,docs})
  copy(process.argv[1],join(out,'printfarm.mjs'))
  if(process.argv.includes('--source-only')) return
  const env={...process.env,HOME:root,USERPROFILE:root,XDG_CONFIG_HOME:join(root,'cfg')}
  const bin=tool=>resolve('node_modules','@knolo',tool,'bin',tool==='cli'?'knolo.mjs':'knolo-'+tool+'.mjs')
  const run=(tool,...args)=>execFileSync(process.execPath,[bin(tool),...args],{env,cwd:root,timeout:90000,encoding:'utf8',maxBuffer:8388608})
  const cli=(...args)=>run('cli',...args)
  const box=(cmd,...args)=>run('box',cmd,'--config',config,...args)
  box('init','--skills',skills,'--managed-skills',managed,'--agent','publisher')
  box('build')
  const share=join(root,'share')
  mkdir(share)
  box('export','--out',share,'--license','Apache-2.0')
  copy(join(share,'skills.v5'),image)
  const pin=json(join(boxdir,'pins.json')).scopes.skills
  const digest=createHash('sha256').update(read(image)).digest('hex')
  check(digest===pin.sha256 && pin.stateRoot,'pin mismatch')
  save(join(out,'pin.json'),{sha256:digest,stateRoot:pin.stateRoot})
  cli('verify',image)
  cli('mount','add','sha256:'+digest,'--path',image,'--policy',join(boxdir,'policy.json'),'--config',mounts,'--id','skills','--agent','receiver','--audit-dir',audit)
  const child=spawn(process.execPath,[bin('mcp'),'--config',mounts],{cwd:root,env,stdio:['pipe','pipe','inherit']})
  const stream=createInterface({input:child.stdout})[Symbol.asyncIterator]()
  const send=o=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...o})+'\n')
  async function call(id,method,params){
    send({id,method,params})
    for(;;){
      const {value,done}=await stream.next()
      check(!done,'MCP closed')
      const msg=JSON.parse(value)
      if(msg.id!==id) continue
      check(!msg.error && !msg.result?.isError,JSON.stringify(msg))
      return msg.result
    }
  }
  const timeout=setTimeout(()=>child.kill(),90000)
  let receipt
  try{
    await call(1,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'printfarm',version:'1.0.0'}})
    send({method:'notifications/initialized'})
    for(const [i,job] of ['J43','J44'].entries()){
      const query='SHIFTDELTA'+job
      const result=await call(i+2,'tools/call',{name:'knolo_search',arguments:{query,imageIds:['skills']}})
      const {hits,receipts}=result.structuredContent
      const hit=hits[0]
      check(hit?.imageId==='skills' && hit.excerpt.includes(query) && hit.excerpt.includes(i?'SHORT':'READY'),'wrong top result '+job)
      check(hit.stateRoot===pin.stateRoot,'wrong mounted state')
      receipt=receipts[0].receiptId
      check(/^qr_[a-zA-Z0-9_-]+$/.test(receipt),'invalid receipt')
      save(join(out,job+'.hit.json'),{query,excerpt:hit.excerpt,receipt})
    }
  }finally{clearTimeout(timeout);child.kill()}
  cli('receipt','export',receipt,'--config',mounts,'--out',bundle)
  const verify=cli('receipt','verify',bundle,'--pack',image)
  write(join(out,'verify.txt'),verify)
  const citePath=join(out,'cite.json')
  cli('receipt','cite',bundle,'--pack',image,'--out',citePath)
  const cite=json(citePath)
  check(cite.pack.byteSha256===digest && cite.pack.stateRoot===pin.stateRoot,'citation mismatch')
  check(cite.bundleSha256==='sha256-'+createHash('sha256').update(read(bundle)).digest('hex'),'bundle mismatch')
  const altered=read(image)
  altered[altered.length-1]^=1
  const corrupt=join(root,'changed.v5')
  write(corrupt,altered)
  let refused=false
  try{cli('receipt','verify',bundle,'--pack',corrupt)}catch(e){refused=Number.isInteger(e.status)&&e.status>0}
  check(refused,'changed image was accepted')
  console.log('MCP entries, receipt, citation and negative control passed.',JSON.stringify(cite))
}
console.log(test())
if(!process.argv.includes('--test')) await build()

