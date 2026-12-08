import { writeFileSync,mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { fixture } from "./dashboard-fixture.mjs";
import { buildViewer } from "../tools/build-dashboard.mjs";
const f=fixture();f.memory.projects[0].title="<img src=x onerror=alert(1)>";
const payload=JSON.stringify(f).replaceAll("<","\\u003c");
const script=";(async()=>{const check=(v,m)=>{if(!v)throw Error(m)};try{const f="+payload+";"+
  "const file=new File([JSON.stringify(f)],'synthetic.json');const dt=new DataTransfer();dt.items.add(file);$('snapshot').files=dt.files;$('snapshot').dispatchEvent(new Event('change'));for(let i=0;i<100&&!snapshot;i++)await new Promise(r=>setTimeout(r,20));"+
  "check(snapshot&& !$('portfolio').hidden,'load');$('query').value='alpha';$('query').dispatchEvent(new Event('input'));check($('rows').querySelectorAll('button').length===1,'filter');$('rows').querySelector('button').click();check($('detail').textContent.includes('Owner decisions'),'detail');$('graphTab').click();check(!$('relationships').hidden&&$('edges').textContent.includes('proposed'),'graph');$('coverageTab').click();check($('scope').textContent.includes('unknown'),'coverage');document.body.dataset.dash013='pass';"+
  "check(!document.querySelector('img'),'hostile text');let blocked=false,violation=false;document.addEventListener('securitypolicyviolation',e=>{if(e.effectiveDirective==='connect-src')violation=true});try{await fetch('https://example.invalid/')}catch{blocked=true}for(let i=0;i<20&&!violation;i++)await new Promise(r=>setTimeout(r,20));check(blocked&&violation,'CSP network blocked');document.body.dataset.dash015='pass';"+
  "check(document.querySelector('label[for=snapshot]')&&$('graphTab').getAttribute('aria-pressed')==='false','labels');check(document.documentElement.scrollWidth<=innerWidth+2,'viewport overflow');document.body.dataset.viewport=String(innerWidth);document.body.dataset.dash016='pass';"+
  "await loadFile(new File(['{'],'bad.json'));check($('portfolio').hidden&&!$('detail').textContent&&!snapshot,'invalid clears');await loadFile(file);$('clear').click();check($('portfolio').hidden&&!snapshot&&!$('scope').textContent,'clear');document.body.dataset.dash014='pass';}catch(e){document.body.dataset.failure=e.message}})();";
const dir=mkdtempSync(join(tmpdir(),"rt-dashboard-"));
try{const file=join(dir,"test.html");writeFileSync(file,buildViewer(script));
for(const size of ["1280,900","390,844"]){const r=spawnSync(process.env.CHROME_BIN??"google-chrome",["--headless","--no-sandbox","--disable-dev-shm-usage","--disable-background-networking","--no-first-run","--no-default-browser-check","--user-data-dir="+join(dir,size.replace(",","-")),"--window-size="+size,"--virtual-time-budget=6000","--dump-dom",pathToFileURL(file).href],{encoding:"utf8",timeout:60000,maxBuffer:4*1024*1024});
if(r.status!==0||![13,14,15,16].every(n=>r.stdout.includes('data-dash0'+n+'="pass"')))throw Error("Browser smoke failed "+size+" "+String(r.stdout).match(/data-failure="[^"]*"/)?.[0]+" "+String(r.stderr).slice(-1000));
console.log("DASH-013–016 PASS Chromium requested viewport "+size+" actual width "+String(r.stdout).match(/data-viewport=\"(\d+)\"/)?.[1]);}
}finally{rmSync(dir,{recursive:true,force:true});}
