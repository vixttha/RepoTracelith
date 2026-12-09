import {writeFileSync,mkdtempSync,rmSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {spawn} from "node:child_process";
import {buildViewer} from "../tools/build-dashboard.mjs";
import {demo} from "./experience-fixture.mjs";
import {closureSnapshot,emptySnapshot} from "./phase-iv-closure-fixture.mjs";
const closurePayload=JSON.stringify(await closureSnapshot()).replaceAll("<","\\u003c"),emptyPayload=JSON.stringify(emptySnapshot()).replaceAll("<","\\u003c");
const payload=JSON.stringify(await demo(true)).replaceAll("<","\\u003c");
const script=";(async()=>{const check=(v,m)=>{if(!v)throw Error(m)};try{const file=new File(["+payload+"],'synthetic.json');await loadFile(file);check(rich&&!$('rich').hidden,'rich load');check($('richNav').children.length===8,'navigation');for(const b of $('richNav').children){b.focus();b.click();check(b.getAttribute('aria-pressed')==='true','selection');}$('richSubject').value=rich.scope[0];$('richSubject').dispatchEvent(new Event('change'));switchRich('coverage');check($('richSubject').value===rich.scope[0]&&$('richRows').children.length===8&&$('richRows').textContent.includes('demo/alpha'),'subject filter');switchRich('relationships');check($('richGraph').querySelector('svg')&&[...$('richGraph').querySelectorAll('line')].every(line=>rich.graph.edges.some(e=>e.id===line.dataset.edgeId&&(e.source==='repository:'+rich.scope[0]||e.target==='repository:'+rich.scope[0]))),'subject graph');$('richSubject').value='all';$('richSubject').dispatchEvent(new Event('change'));switchRich('projects');check($('richRows').textContent.includes('<img')&&!document.querySelector('img'),'hostile text');$('richRows').querySelector('button').click();check($('richDetail').textContent.includes('confirmed'),'detail');switchRich('relationships');check($('richGraph').querySelector('svg')&&$('richRows').textContent.includes('proposed'),'map and list');let violation=false;document.addEventListener('securitypolicyviolation',e=>{if(e.effectiveDirective==='connect-src')violation=true});try{await fetch('https://example.invalid/')}catch{}for(let i=0;i<20&&!violation;i++)await new Promise(r=>setTimeout(r,20));check(violation,'network policy');check(localStorage.length===0&&sessionStorage.length===0,'no storage');await loadFile(new File(["+closurePayload+"],'closure.json'));switchRich('relationships');const styles=new Set();for(const status of ['proposed','observed','owner_confirmed','historical','disputed']){const line=$('richGraph').querySelector('line.'+status);check(line,'missing graphic '+status);check(line.querySelector('title').textContent.includes(status),'edge title');check($('richGraph').querySelector('[data-status=\"'+status+'\"]'),'legend '+status);check($('richRows').textContent.includes(status),'list '+status);const st=getComputedStyle(line);styles.add([st.stroke,st.strokeDasharray,st.strokeWidth].join('|'));}check(styles.size===5,'distinct edge styles');switchRich('coverage');check($('richRows').textContent.includes('Stale evidence')&&$('richRows').textContent.includes('incomplete'),'stale and incomplete');const branch=[...$('richRows').querySelectorAll('button')].find(b=>b.textContent.includes('demo/alpha / branch'));check(branch,'branch row');branch.click();check($('richDetail').textContent.includes('last_complete_receipts')&&$('richDetail').textContent.includes('latest_attempt'),'coverage locators');$('richQuery').value='no-such-portfolio-record';renderRichRows();check($('richRows').textContent.includes('No matching records'),'no results');switchRich('development');check($('richRows').textContent.includes('released')&&$('richRows').textContent.includes('provider'),'development provenance');await loadFile(new File(["+emptyPayload+"],'empty.json'));switchRich('repositories');check($('richRows').textContent.includes('Empty installation'),'empty installation');switchRich('coverage');check($('richRows').textContent.includes('Empty installation'),'empty coverage');document.body.dataset.ux010='pass';check(document.documentElement.scrollWidth<=innerWidth+2,'overflow');document.body.dataset.viewport=String(innerWidth);check(document.querySelector('label[for=richQuery]'),'label');await loadFile(new File(['{}'],'invalid.json'));check(!rich&&$('rich').hidden&&!$('richRows').textContent,'invalid clear');await loadFile(file);$('clear').click();check(!rich&&$('rich').hidden&&!$('richDetail').textContent,'clear');document.body.dataset.ux011='pass';}catch(e){document.body.dataset.failure=e.message}})();";
// Ordinary exact-width browser smoke via Chromium DevTools, no extra dependencies.
async function viewportSmoke(file,dir,width,height){
  const profile=join(dir,"cdp-"+width);
  const child=spawn(process.env.CHROME_BIN??"google-chrome",["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-background-networking","--no-first-run","--no-default-browser-check","--user-data-dir="+profile,"--remote-debugging-port=0","about:blank"],{stdio:"ignore"});
  let ws;
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  try{
    let port;
    for(let i=0;i<100&&!port;i++){try{port=Number(readFileSync(join(profile,"DevToolsActivePort"),"utf8").split("\n")[0]);}catch{}if(!port)await sleep(100);}
    if(!port)throw Error("Chromium DevTools unavailable");
    const pages=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json(),page=pages.find(x=>x.type==="page");
    if(!page)throw Error("No Chromium page");
    ws=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
    let seq=0;const pending=new Map();
    ws.addEventListener("message",ev=>{const m=JSON.parse(ev.data),p=pending.get(m.id);if(p){pending.delete(m.id);clearTimeout(p.timer);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}});
    const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error("DevTools command timed out: "+method));},10000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
    await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:false});
    await send("Page.navigate",{url:pathToFileURL(file).href});
    let result;
    for(let i=0;i<120;i++){const r=await send("Runtime.evaluate",{expression:"document.body ? JSON.stringify({...document.body.dataset}) : '{}'",returnByValue:true});try{result=JSON.parse(r.result?.value??"{}");}catch{result={};}if(result.failure||result.ux011==="pass")break;await sleep(100);}
    if(result?.failure||result?.ux010!=="pass"||result?.ux011!=="pass"||result?.viewport!==String(width))throw Error(width+"px browser smoke failed: "+JSON.stringify(result));
    console.log("UX-010–011 PASS actual viewport "+width+" (DevTools override)");
  }finally{ws?.close();child.kill("SIGTERM");if(child.exitCode===null)await Promise.race([new Promise(r=>child.once("exit",r)),sleep(2000)]);}
}

const dir=mkdtempSync(join(tmpdir(),"rt-rich-"));
try{const file=join(dir,"test.html");writeFileSync(file,buildViewer(script));for(const [width,height] of [[1280,900],[780,844],[390,844]])await viewportSmoke(file,dir,width,height);}finally{rmSync(dir,{recursive:true,force:true});}
