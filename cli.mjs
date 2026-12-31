import {openSync,readSync,closeSync} from "node:fs"
import {solve,parseInput,replayLeg} from "./engine.mjs"
import {cases} from "./cases.mjs"

function read(path){
  const fd=path?openSync(path,"r"):0, chunks=[]
  try {
    let bytes=0
    for(;;){
      const chunk=Buffer.alloc(65536)
      const n=readSync(fd,chunk)
      if(!n)break
      if((bytes+=n)>16*1024*1024)throw Error("Input exceeds 16 MiB")
      chunks.push(chunk.subarray(0,n))
    }
    return parseInput(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)))
  }finally{if(path)closeSync(fd)}
}

// Permit tiny library rounding differences, but require identical object keys,
// discrete fields and optimum length. This is a replay check, not authentication.
function match(a,b,key){
  if(a===b)return true
  if(typeof a==="number" && typeof b==="number")
    return !["nodes","edges","cap","masks"].includes(key)&&Math.abs(a-b)<=1e-9
  if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false
  return Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(k=>
    Object.hasOwn(b,k)&&match(a[k],b[k],Array.isArray(a)?key:k))
}
function sameSky(a,b){
  if(!Array.isArray(a)||a.length!==2||!a.every(Number.isFinite)||a[0]<0||a[0]>360||Math.abs(a[1])>90)return false
  const d=Math.PI/180, c=Math.cos(a[1]*d)*Math.cos(b[1]*d)
  return Math.hypot(Math.sin((a[1]-b[1])*d/2), Math.sqrt(Math.max(0,c))*Math.sin((a[0]-b[0])*d/2))<1e-10
}
function verify(report){
  const expected=solve(report.input)
  if(expected.status==="disconnected")return match(report,expected)
  if(!Array.isArray(report.legs)||!report.legs.length||report.legs.length>expected.stats.nodes)return false
  let from=report.input.start, length=0
  const gaps=report.input.caps.map(()=>Infinity)
  for(const leg of report.legs){
    const check=replayLeg(report.input,leg,from)
    if(!sameSky(leg.from,from)||!sameSky(leg.to,check.to))return false
    if(!match(leg,{...check,from:leg.from,to:leg.to}))return false
    from=check.to
    length+=check.length
    gaps.forEach((x,i)=>gaps[i]=Math.min(x,check.clearances[i]))
  }
  return sameSky(from,report.input.end)&&match(length,expected.length)
    &&match(report,{...expected,legs:report.legs,clearances:gaps})
}
try {
  const [op,file,...rest]=process.argv.slice(2)
  if(rest.length || (file && op!=="--verify")) throw Error("Use [file.json | --batch | --verify file.json]")
  if(op==="--batch") console.log(JSON.stringify(read().map(x=>solve(x))))
  else if(op==="--verify"){
    const report=read(file)
    if(!verify(report)) throw Error("Report differs from local replay")
    console.log("Verified")
  }else console.log(JSON.stringify(solve(op ? read(op) : cases[1].input),null,2))
} catch (e) {
  console.error(e.message)
  process.exitCode=1
}
