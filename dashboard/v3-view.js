const v3Names={overview:"Command center",projects:"Projects",repositories:"Repositories",development:"Development",activity:"Activity",timeline:"Timeline",relationships:"Ecosystem map",comparison:"Comparison",memory:"Memory library",continuity:"Continuity",advice:"Focus",coverage:"Coverage"};
let v3=null,windowStart=null,windowEnd=null,referenceIndex=new Map(),graphState={scale:1,x:0,y:0};
const resetGraph=()=>{graphState={scale:1,x:0,y:0};};
function clearV3(){v3=null;referenceIndex.clear();windowStart=windowEnd=null;resetGraph();$("v3Controls").hidden=true;$("dbExtras").replaceChildren();$("dbSubjects").replaceChildren();$("dbKind").replaceChildren();$("dbSince").value=$("dbUntil").value="";$("dbWindow").textContent="";$("dbTheme").value="dark";$("dbDensity").value="comfortable";$("dbPanels").value="all";delete document.documentElement.dataset.theme;delete document.documentElement.dataset.density;$("richMetrics").hidden=false;$("richRows").hidden=false;$("richDetail").hidden=false;}
function showV3(p){
 v3=p;windowStart=p.window.since;windowEnd=p.window.at;$("v3Controls").hidden=false;
 $("dbSubjects").replaceChildren(...p.comparison.map(c=>{const o=el("option",c.label+" · "+c.id);o.value=c.id;return o;}));
 resetDates();const combined={...p.base.views,...p.views};referenceIndex.clear();
 for(const tab of ["memory","development","repositories","coverage","relationships","timeline"]){for(const row of combined[tab]){
  const keys=[row.id,...(row.id.startsWith("recorded:")?[row.id.slice(9)]:[]),...(row.id.startsWith("memory:")?[row.id.slice(7)]:[])];
  try{const x=JSON.parse(row.detail),record=x?.record??x;
   if(typeof record?.id==="string")keys.push(record.id);
   if(typeof record?.evidence?.id==="string")keys.push(record.evidence.id);
   if(typeof record?.evidence?.batch_id==="string")keys.push(record.evidence.batch_id);
   for(const receipt of [...(x?.coverage??[]),...(x?.last_complete_receipts??[])])if(typeof receipt?.batch_id==="string")keys.push(receipt.batch_id);
  }catch{}
  for(const key of keys)if(!referenceIndex.has(key))referenceIndex.set(key,{tab,row});
 }}
 showRich({...p.base,views:combined});
}
function subjectsV3(){const id=$("richSubject").value;if(id==="all")return null;return new Set([id,...(v3.members.find(m=>m.project===id)?.repositories??[])]);}
function filteredV3(){const selected=$("richSubject").value,rows=richTab==="projects"&&v3.members.some(m=>m.project===selected)?rich.views[richTab].filter(r=>r.id===selected):rich.views[richTab];return V3.filterV3(rows,$("richQuery").value,$("richFilter").value,subjectsV3(),richTab==="memory"||richTab==="continuity"?$("dbKind").value:"all",richTab==="activity"?windowStart:null,richTab==="activity"?windowEnd:null);}
function resetDates(){windowStart=v3.window.since;windowEnd=v3.window.at;$("dbSince").value=windowStart.slice(0,10);$("dbUntil").value=windowEnd.slice(0,10);}
function configureV3Tab(tab){
 $("dbDates").hidden=tab!=="activity";$("dbCompare").hidden=tab!=="comparison";$("dbKindWrap").hidden=!["memory","continuity"].includes(tab);
 const opt=el("option","All types");opt.value="all";$("dbKind").replaceChildren(opt,...[...new Set(rich.views[tab].map(r=>r.kind).filter(Boolean))].sort().map(k=>{const o=el("option",k);o.value=k;return o;}));resetGraph();
}
function tableV3(headers,rows){const t=el("table",undefined,"dbTable"),h=el("thead"),tr=el("tr");for(const x of headers){const th=el("th",x);th.scope="col";tr.append(th);}h.append(tr);t.append(h);const b=el("tbody");for(const row of rows){const tr=el("tr");for(const x of row)tr.append(el("td",x===null?"Unknown":x));b.append(tr);}t.append(b);const wrap=el("div",undefined,"dbScroll");wrap.append(t);return wrap;}
function renderV3Extras(rows){
 const root=$("dbExtras");root.replaceChildren();const tab=richTab;
 $("richMetrics").hidden=tab==="overview"&&$("dbPanels").value==="records";
 $("richRows").hidden=tab==="overview"&&$("dbPanels").value==="metrics";$("richDetail").hidden=$("richRows").hidden;
 if(tab==="overview"){root.append(el("p","Portfolio-wide recorded metrics. Subject filtering applies to evidence rows, not global totals."));}
 if(tab==="projects"&&$("richSubject").value!=="all"){const m=v3.members.find(m=>m.project===$("richSubject").value);if(m){root.append(el("h3","Confirmed member repositories"));for(const id of m.repositories){const b=el("button",v3.comparison.find(c=>c.id===id)?.label??id);b.addEventListener("click",()=>{$("richSubject").value=id;switchRich("repositories");});root.append(b);}if(!m.repositories.length)root.append(el("p","No confirmed members recorded."));}}
 if(tab==="activity"){
  $("dbWindow").textContent="Exported interval ("+v3.window.since+", "+v3.window.at+"] · visible ("+windowStart+", "+windowEnd+"] · "+v3.window.event_exported+" of "+v3.window.event_total+" events; "+v3.window.gap_exported+" of "+v3.window.gap_total+" uncertainty rows. Missing coverage is not zero activity.";
  const bins=V3.activityBins(rows,windowStart,windowEnd);root.append(el("h3","Recorded activity by UTC day (visible exported rows)"),el("p","Blue: provider event · green: observation · amber: recorded milestone/decision. First observations are not accomplishments."));
  const ns="http://www.w3.org/2000/svg",make=(tag,a)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(a))n.setAttribute(k,String(v));return n;};
  if(bins.length){const width=Math.max(300,bins.length*80),svg=make("svg",{width,height:175,viewBox:"0 0 "+width+" 175",role:"img","aria-label":"Recorded activity by day; equivalent table follows"}),max=Math.max(1,...bins.map(b=>b.provider+b.observation+b.record));for(const [i,b] of bins.entries()){let y=140;for(const k of ["provider","observation","record"]){const h=b[k]/max*120;y-=h;svg.append(make("rect",{x:15+i*80,y,width:38,height:h,class:"dbBar "+k}));}const text=make("text",{x:34+i*80,y:158,"text-anchor":"middle"});text.textContent=b.day.slice(5);svg.append(text);}const wrap=el("div",undefined,"dbScroll");wrap.append(svg);root.append(wrap,tableV3(["UTC day","Provider","Observation","Record"],bins.map(b=>[b.day,b.provider,b.observation,b.record])));}
  else root.append(el("p","No matching exported events. This does not establish inactivity."));
  root.append(el("h3","Full exported-window accomplishment counts (all subjects)"),tableV3(["Recorded category","Count"],Object.entries(v3.activity_totals).map(([k,n])=>[k.replaceAll("_"," "),n])));
 }
 if(tab==="comparison"){
  const selected=[...$("dbSubjects").selectedOptions].map(o=>o.value);if(selected.length<2||selected.length>8){root.append(el("p","Select 2–8 subjects for comparison. No ranking is calculated."));return;}
  const cs=selected.map(id=>v3.comparison.find(c=>c.id===id));const categories=[["Recorded versions",c=>c.versions.join(", ")||"Unknown"],["Open issues",c=>c.open_issues],["Open pull requests",c=>c.open_pulls],["Recorded active blocker groups",c=>c.active_blockers],["Checkpoint",c=>c.checkpoint],["Coverage (complete / incomplete / stale / conflict)",c=>["complete","incomplete","stale","conflict"].map(k=>c.coverage[k]).join(" / ")]];
  root.append(tableV3(["Recorded category",...cs.map(c=>c.label)],categories.map(([k,f])=>[k,...cs.map(f)])),el("p","No inferred production version, completion percentage or ranking. Counts may overlap across project memberships."));
 }
 if(tab==="memory"&&!v3.memory_available)root.append(el("p","Advanced memory is unavailable in this schema; not proof of no recorded work."));
 if(tab==="continuity")root.append(el("p","Recorded continuation context only. Pending recovery, explicit blockers and stale handoffs can suppress next actions. No execution authority."));
 if(tab==="advice")root.append(el("p","Focus export: "+rich.views.advice.filter(r=>r.status==="suggestion").length+" of "+v3.focus_total+" suggestions. Pending state: "+v3.base.pending+"."));
}
function detailV3(r){
 const panel=$("richDetail");panel.replaceChildren(el("h2",r.title),el("p",r.status+" · "+r.summary));let value;try{value=JSON.parse(r.detail);}catch{value=r.detail;}
 if(value&&typeof value==="object"&&!Array.isArray(value)){for(const [k,x] of Object.entries(value)){const d=el("details");d.open=["body","detail","next_action","next_action_subject","checkpoint_state","source","evidence","status"].includes(k);d.append(el("summary",k.replaceAll("_"," ")),el("pre",typeof x==="string"?x:JSON.stringify(x,null,2)));panel.append(d);}}else panel.append(el("pre",r.detail));
 const links=el("div");if(richTab==="projects"){const project=v3.members.find(m=>m.project===r.id);if(project){for(const tab of ["development","activity","memory","continuity","coverage"]){const b=el("button",v3Names[tab]);b.addEventListener("click",()=>{$("richSubject").value=project.project;switchRich(tab);});links.append(b);}}}for(const s of r.subjects){const b=el("button","Inspect "+(v3.comparison.find(c=>c.id===s)?.label??s));b.addEventListener("click",()=>{$("richSubject").value=s;switchRich(v3.base.scope.includes(s)?"repositories":"projects");});links.append(b);}
 const suggested=Array.isArray(value?.evidence)?value.evidence.map(x=>x?.id).filter(x=>typeof x==="string"):[];
 for(const id of new Set([...(r.links??[]),...suggested])){const target=referenceIndex.get(id);const b=el("button",(target?"Inspect ":"Reference not exported: ")+id);b.disabled=!target;if(target)b.addEventListener("click",()=>{$("richSubject").value="all";switchRich(target.tab);detailV3(target.row);});links.append(b);}panel.append(links);
}
function graphV3(){
 const root=$("richGraph");root.replaceChildren();if(richTab!=="relationships")return;
 const subjects=subjectsV3(),status=$("richFilter").value,query=$("richQuery").value.trim().toLowerCase(),original=rich.graph;
 const matching=new Set(filteredV3().map(r=>r.id)),edges=original.edges.filter(e=>matching.has(e.id)),nodes=original.nodes.filter(n=>!subjects&&status==="all"&&!query||subjects?.has(n.id.slice(n.kind.length+1))||edges.some(e=>e.source===n.id||e.target===n.id));
 const legend=el("div",undefined,"richLegend");for(const k of ["proposed","observed","owner_confirmed","historical","disputed"]){const x=el("span",k.replaceAll("_"," "));x.dataset.status=k;legend.append(x);}root.append(legend,el("p","Recorded graph edges; inferred dependency suggestions are available in the relationship list."));
 if(nodes.length>200||edges.length>400){root.append(el("p","Drawing limited; complete filtered relationship list remains below."));return;}
 if(!nodes.length){root.append(el("p","No recorded nodes in this selection."));return;}
 const controls=el("div",undefined,"filters");for(const [name,fn] of [["Zoom in",()=>graphState.scale=Math.min(3,graphState.scale*1.25)],["Zoom out",()=>graphState.scale=Math.max(.5,graphState.scale/1.25)],["Left",()=>graphState.x-=80],["Right",()=>graphState.x+=80],["Up",()=>graphState.y-=80],["Down",()=>graphState.y+=80],["Fit",resetGraph]]){const b=el("button",name);b.addEventListener("click",()=>{fn();draw();});controls.append(b);}root.append(controls);
 const ns="http://www.w3.org/2000/svg",make=(tag,a)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(a))n.setAttribute(k,String(v));return n;},w=660,h=Math.max(120,Math.ceil(nodes.length/3)*90),svg=make("svg",{width:"100%",height:Math.min(480,h),role:"group","aria-label":"Interactive relationship map"}),pos=new Map(nodes.map((n,i)=>[n.id,{x:110+i%3*220,y:45+Math.floor(i/3)*90}]));
 function draw(){svg.setAttribute("viewBox",[graphState.x,graphState.y,w/graphState.scale,h/graphState.scale].join(" "));}draw();
 const defs=make("defs",{}),marker=make("marker",{id:"dbArrow",markerWidth:7,markerHeight:7,refX:6,refY:3,orient:"auto"});marker.append(make("path",{d:"M0 0 L6 3 L0 6 Z",fill:"#8196b1"}));defs.append(marker);svg.append(defs);
 for(const e of edges){const a=pos.get(e.source),b=pos.get(e.target);if(!a||!b)continue;const dx=b.x-a.x,dy=b.y-a.y,cut=Math.min(.42,1/Math.max(Math.abs(dx)/90,Math.abs(dy)/25));const line=make("line",{x1:a.x+dx*cut,y1:a.y+dy*cut,x2:b.x-dx*cut,y2:b.y-dy*cut,class:e.status,"data-edge-id":e.id,"marker-end":"url(#dbArrow)"});const title=make("title",{});title.textContent=e.kind+" · "+e.status;line.append(title);svg.append(line);}
 for(const n of nodes){const p=pos.get(n.id),g=make("g",{tabindex:0,role:"button","aria-label":"Inspect "+n.label});const title=make("title",{});title.textContent=n.label;const txt=make("text",{x:p.x,y:p.y+4,"text-anchor":"middle"});txt.textContent=n.label.slice(0,24);g.append(title,make("rect",{x:p.x-90,y:p.y-23,width:180,height:46,rx:7}),txt);const select=()=>{$("richSubject").value=n.id.slice(n.kind.length+1);richPage=0;resetGraph();clearRichDetail();renderRichRows();graphV3();$("richSubject").focus();};g.addEventListener("click",select);g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select();}});svg.append(g);}root.append(svg);
}
$("dbTheme").addEventListener("change",()=>document.documentElement.dataset.theme=$("dbTheme").value);
$("dbDensity").addEventListener("change",()=>document.documentElement.dataset.density=$("dbDensity").value);
$("dbPanels").addEventListener("change",()=>renderRichRows());
for(const id of ["dbKind","dbSubjects"])$(id).addEventListener("change",()=>{richPage=0;clearRichDetail();renderRichRows();});
for(const id of ["dbSince","dbUntil"])$(id).addEventListener("change",()=>{const s=$("dbSince").value+"T00:00:00.000Z",e=$("dbUntil").value+"T23:59:59.999Z";if(!Number.isFinite(Date.parse(s))||!Number.isFinite(Date.parse(e))||s>e){resetDates();}else{windowStart=s<v3.window.since?v3.window.since:s>v3.window.at?v3.window.at:s;windowEnd=e>v3.window.at?v3.window.at:e<v3.window.since?v3.window.since:e;if(windowStart>windowEnd)resetDates();$("dbSince").value=windowStart.slice(0,10);$("dbUntil").value=windowEnd.slice(0,10);}richPage=0;clearRichDetail();renderRichRows();});
$("dbResetDates").addEventListener("click",()=>{resetDates();richPage=0;clearRichDetail();renderRichRows();});
for(const id of ["richQuery","richFilter"])$(id).addEventListener(id==="richQuery"?"input":"change",()=>{if(v3&&richTab==="relationships")graphV3();});
