import assert from "node:assert/strict"
import os from "node:os"
import {solve} from "../engine.mjs"
import {cases} from "../cases.mjs"
import {mesh} from "./mesh.mjs"
const seed=452891
let state=seed
const rand=()=> (state=Math.imul(1664525,state)+1013904223>>>0)/4294967296
const panels=cases.map(x=>x.input)
for(let i=0;i<55;i++)panels.push({
  center:[0,0],start:[300,rand()*8-4],end:[60,rand()*8-4],margin:rand(),
  caps:Array.from({length:i%3+1},(_,k)=>[(330+k*30+rand()*9)%360,rand()*20-10,7+rand()*9])
})
const methods={tangent:solve,mesh12:x=>mesh(x,12),mesh48:x=>mesh(x,48)}
const lengths={},batches={},order=Object.keys(methods)
for(const name of order){
  methods[name](panels[0])
  batches[name]=[]
}
for(let trial=0;trial<3;trial++){
  for(const name of order){
    const start=performance.now()
    const rows=panels.map(methods[name])
    batches[name].push(performance.now()-start)
    lengths[name]=name==="tangent"?rows.map(x=>x.length):rows
  }
  order.push(order.shift())
}
const comparison={}
for(const name of ["mesh12","mesh48"]){
  let missed=0, longer=0, max=0, worst=null
  lengths[name].forEach((len,i)=>{
    const best=lengths.tangent[i]
    if(best===null)assert.equal(len,null)
    else if(len===null)missed++
    else{
      assert(len+1e-7>=best)
      if(len-best>1e-7)longer++
      if(len-best>max){max=len-best;worst=panels[i]}
    }
  })
  comparison[name]={missed,longer,max,worst}
}
const timings=[],stress=[]
for(let i=0;i<60;i++){
  const small=i%2===0
  const input={center:[0,0],start:[290,0],end:[70,0],margin:0,caps:[[0,0,small?0.05:6]]}
  for(let k=1;k<32;k++)input.caps.push([(305+110*rand())%360,94*rand()-47,small?0.05:2+rand()*6])
  const begin=performance.now(), result=solve(input), ms=performance.now()-begin
  assert(result.clearances.every(x=>x>=-1e-7))
  assert.equal(result.status,"ok")
  timings.push(ms)
  stress.push({ms,nodes:result.stats.nodes,edges:result.stats.edges,length:result.length})
}
const p95=timings.sort((a,b)=>a-b)[56]
const peakMiB=process.resourceUsage().maxRSS/1024
console.log(JSON.stringify({seed,node:process.version,platform:os.platform(),cpu:os.cpus()[0].model,
  panels:panels.length,batches,comparison,lengths,p95,peakMiB,stress},null,2))
assert(p95<250&&peakMiB<400)
