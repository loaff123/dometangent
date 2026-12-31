import assert from "node:assert/strict"
import {spawnSync} from "node:child_process"
import {readFileSync} from "node:fs"
import {at,parseInput,solve} from "../engine.mjs"
import {cases} from "../cases.mjs"
const [demo,orion,closed,gap,miss]=cases.map(x=>x.input)
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,[a,b].join(" vs "))
assert.deepEqual(solve(demo).legs.map(x=>x.cap),[null,0,null,1,null,2,null])
near(solve(orion).length,19.16931724008)
assert.equal(solve(closed).status,"disconnected")
assert.equal(solve({...closed,caps:closed.caps.slice(1)}).status,"ok")
const D=Math.PI/180, angle=Math.acos(Math.cos(20*D)**2)/D/2-12
near(solve(gap).limit.margin,angle)
const missed=solve(miss)
near(missed.direct.clearances[0],-0.5)
const sampled=Math.min(...Array.from({length:19},(_,i)=>{
  const [a,d]=at(missed.direct,i/18)
  return Math.acos(Math.cos((a-2.5)*D)*Math.cos((d-4.5)*D))/D-5
}))
assert(sampled>0)
assert(missed.length>90)
assert.throws(()=>at(missed.direct,1.1))
for(const d of [4.999,5,5.001]){
  const r=solve({...miss,caps:[[2.5,d,5]]})
  assert.equal(r.legs.length,d<5?3:1)
}
const polar={center:[180,90],start:[0,45],end:[180,45],caps:[[25,90,5]],margin:0}
near(solve(polar).length,solve({...miss,caps:[[0,0,5]]}).length)
const empty={...miss,caps:[]}
near(solve({...empty,start:[270.0002,0],end:[89.9998,0]}).length,179.9996)
const nested=solve({...miss,caps:[[0,0,12],[1,0,8]]})
near(nested.length,solve({...miss,caps:[[0,0,12]]}).length)
assert.equal(solve({...miss,caps:[[0,74,12]]}).limit.reason,"chart")

// Equally spaced masks around the north pole. Adjacent contact has
// cos(distance) = cos(rho)^2 + sin(rho)^2 cos(2 pi/n).
let rings=0
for(let n=3;n<=12;n++)for(let i=0;i<12;i++){
  const rho=7+2*i
  const half=Math.asin(Math.sin(rho*D)*Math.sin(Math.PI/n))/D
  const caps=Array.from({length:n},(_,j)=>[(360*j/n+19*i)%360,90-rho,half*.7])
  const data={center:[0,90],start:[0,90],end:[35,23],caps}
  for(const sign of [-1,1]){
    const r=solve({...data,margin:half*.3+sign*0.000001})
    near(r.limit.margin,half*.3)
    assert.equal(r.limit.reason,"ring")
    assert.equal(r.status,sign===1?"disconnected":"ok")
    if(sign<0)assert(r.clearances.every(g=>g>=-1e-7))
    rings++
  }
}
const invalid=[{end:miss.start},{center:[180,0]},{start:[-1,1]},{end:[4,92]},
 {margin:"1"},{margin:31},{margin:-1},{margin:null},{extra:1},{caps:null},
 {caps:[[0,0,45]]},{caps:[[0,0,0]]},{caps:[[0,0,NaN]]},{caps:Array(33).fill([15,0,1])},
 {caps:[[20,0,2],[20,0,1]]},{caps:[[0,0,3],[6,0,3]]},{caps:[[0,0,6],[3,0,3]]}]
for(const data of invalid)assert.throws(()=>solve({...miss,...data}))
assert.throws(()=>parseInput('{"k":2,"\\u006b":3}'),/Duplicate/)
const tied=readFileSync("tests/tied.json","utf8")
const verify=input=>spawnSync(process.execPath,["cli.mjs","--verify"],{input,encoding:"utf8"}).status
assert.equal(verify(tied),0)
assert.equal(verify(tied.replace("{",'{ "length":666,')),1)
const mutations=[
 r=>r.length+=0.01,r=>r.legs[0].turn*=-1,r=>r.legs[1].clearances[1]=-2,r=>r.legs[1].axis[0]=0,
 r=>r.legs[0].axis=[0,0,0],r=>r.legs[1].cap=0,r=>r.legs[1].from=[0,0],r=>r.legs.reverse(),
 r=>r.limit.margin+=1,r=>r.legs=[r.direct],r=>r.legs[0].to=[0,0],r=>r.stats.edges++
]
for(const change of mutations){
  const draft=JSON.parse(tied)
  change(draft)
  assert.equal(verify(JSON.stringify(draft)),1)
}
console.log(JSON.stringify({rings,invalid:invalid.length,mutations:mutations.length,duplicateRejected:true,sampled,continuous:missed.direct.clearances[0]}))
