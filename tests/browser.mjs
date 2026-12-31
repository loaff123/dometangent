import {chromium} from "playwright"
import {createServer} from "node:http"
import {mkdirSync,readFileSync} from "node:fs"
import {resolve} from "node:path"
import {createRequire} from "node:module"
import {execFileSync} from "node:child_process"
import assert from "node:assert/strict"
import {cases} from "../cases.mjs"

const dir=resolve(process.env.CAPTURE||"dist/shots")
mkdirSync(dir,{recursive:true})
const root=resolve(process.env.STATIC_ROOT||".")
const files=["index.html","style.css","app.mjs","engine.mjs","cases.mjs","LICENSE"]
const disk=f=>readFileSync(resolve(root,f))
const prefix="/dometangent/"
let url=process.argv[2], server
if(!url){
  server=createServer((req,res)=>{
    const f=req.url.slice(prefix.length)||"index.html"
    if(!req.url.startsWith(prefix)||!files.includes(f))return res.writeHead(404).end()
    const mime=f.endsWith(".mjs")?"text/javascript":f==="LICENSE"?"text/plain":f.endsWith(".css")?"text/css":"text/html"
    res.writeHead(200,{"Content-Type":mime+";charset=utf-8"}).end(disk(f))
  })
  await new Promise(done=>server.listen(0,"127.0.0.1",done))
  url="http://127.0.0.1:"+server.address().port+prefix
}
assert.equal(new URL(url).pathname,prefix)
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||"/usr/bin/chromium"})
console.log("Chromium", browser.version(),process.argv[2]||prefix)
try{
 for(const width of [1280,390,320]){
  const page=await browser.newPage({viewport:{width,height:width>500?950:844},isMobile:width<500,hasTouch:width<500})
  const errors=[],seen=new Set(), checks=[]
  page.setDefaultTimeout(10000)
  page.on("pageerror",e=>errors.push(e.message))
  page.on("console",m=>{if(["error","warning"].includes(m.type()))errors.push(m.text())})
  page.on("requestfailed",r=>errors.push(r.url()))
  page.on("response",r=>{
    const name=r.url().slice(url.length)||"index.html"
    if(!r.ok()||!r.url().startsWith(url)||!files.includes(name))errors.push(r.url())
    else{
      seen.add(name)
      checks.push(r.body().then(b=>b.equals(disk(name))||name).catch(e=>e.message))
    }
  })
  const get=id=>page.locator("#"+id)
  const status=async (state)=>assert.equal(await get("status").getAttribute("data-state"),state)
  const shot=async label=>page.screenshot({path:resolve(dir,width+"-"+label+".png"),fullPage:true})
  let scans=0,replays=0
  async function audit(){
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    const violations=await page.evaluate(async()=>(await axe.run()).violations.map(v=>[v.id,v.impact,v.nodes.map(n=>n.target)]))
    assert.deepEqual(violations,[])
    scans++
  }
  async function download(label,expected){
    const file=resolve(dir,width+"-"+label+".json")
    const [dl]=await Promise.all([page.waitForEvent("download"),get("download").click()])
    await dl.saveAs(file)
    assert.deepEqual(JSON.parse(readFileSync(file)).input,expected)
    assert.equal(execFileSync(process.execPath,["cli.mjs","--verify",file],{encoding:"utf8"}).trim(),"Verified")
    replays++
  }
  await page.goto(url,{waitUntil:"networkidle"})
  await status("ok")
  assert.equal(await page.locator("html").getAttribute("lang"),"en")
  await page.addScriptTag({path:createRequire(import.meta.url).resolve("axe-core/axe.min.js")})
  await shot("demo");await audit()
  await get("scrub").press("End")
  assert.match(await get("where").innerText(),/07/)
  await get("steps").locator("button").nth(1).press("Enter")
  assert.match(await get("where").innerText(),/Rim 1/)
  await get("direct").uncheck();await get("view").click()
  await download("demo",cases[0].input)
  for(const [n,name] of [[1,"orion"],[2,"sealed"],[3,"closing"],[4,"grazing"]]){
    await get("scenario").selectOption(String(n))
    await status(n===2?"disconnected":"ok")
    assert.equal(await get("scrub").isDisabled(),n===2)
    await audit()
    await download(name,cases[n].input)
    if(n===3){
      await get("margin").fill("2.1");await get("applyMargin").click()
      await status("disconnected")
      await download("closed",{...cases[3].input,margin:2.1})
      await get("margin").fill("31");await get("applyMargin").click()
      assert(await get("error").isVisible())
    }
    if(n===4){
      await get("steps").locator("button").nth(1).click()
      assert.match(await get("where").innerText(),/Rim 1/)
    }
  }
  await get("lang").click()
  assert.equal(await page.locator("html").getAttribute("lang"),"zh-CN")
  await get("scenario").selectOption("0")
  await page.evaluate(()=>scrollTo(0,0))
  await shot("zh");await audit()
  await get("edit").click()
  const custom={...cases[0].input,caps:[]}
  const valid=JSON.stringify(custom)
  for(const text of ["{",valid.replace("{",'{ "margin":15,'),JSON.stringify({...custom,end:custom.start})]){
    await get("source").fill(text);await get("apply").click()
    assert(await get("error").isVisible())
  }
  await audit()
  await get("source").fill(valid);await get("apply").click()
  await status("ok");await download("custom",custom)
  await page.reload({waitUntil:"networkidle"})
  assert.equal(await get("scenario").inputValue(),"0")
  // Fetch through the same browser connection as the site. The separate
  // Node API client can lack the browser's network route on hosted systems.
  const license=await page.locator('a[download="LICENSE.txt"]').evaluate(async a=>{
    const response=await fetch(a.href)
    return response.ok ? Array.from(new Uint8Array(await response.arrayBuffer())) : []
  })
  assert(Buffer.from(license).equals(disk("LICENSE")))
  assert.deepEqual(seen,new Set(files))
  assert.deepEqual((await Promise.all(checks)).filter(x=>x!==true),[])
  assert.deepEqual(errors,[])
  console.log({width,scans,replays,files:files.length,errors})
  await page.close()
 }
} finally {await browser.close();server?.close()}
