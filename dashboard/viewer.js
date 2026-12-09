const $=id=>document.getElementById(id);
let snapshot=null,selected=null,epoch=0,graphRendered=false;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n;};
function clear(message="No snapshot loaded. Choose an authorized private JSON file."){
  clearV3();clearRich();epoch++;snapshot=null;selected=null;graphRendered=false;$("portfolio").hidden=true;$("snapshot").value="";$("notice").textContent=message;
  for(const k of ["summary","rows","detail","legend","diagram","edges","scope","receipts","revision","coverage","results"])$(k).replaceChildren();
  $("query").value="";$("kind").value="all";switchView("directory");
}
function switchView(name){if(name==="relationships"&&snapshot&&!graphRendered){renderGraph();graphRendered=true;}for(const [v,t] of [["directory","directoryTab"],["relationships","graphTab"],["coverageView","coverageTab"]]){$(v).hidden=v!==name;$(t).setAttribute("aria-pressed",String(v===name));}}
const pretty=v=>JSON.stringify(v,null,2);
function section(parent,title,value){parent.append(el("h3",title),el("pre",value===null?"No recorded evidence":pretty(value)));}
function detail(row){selected=row.id;const p=$("detail");p.replaceChildren(el("h2",row.label),el("p",row.kind+" · "+row.record_id+" · coverage: "+row.coverage));
  section(p,"Observed facts",row.metadata);section(p,"Owner decisions",row.decisions);section(p,"Development records",row.development);section(p,"Latest scan",row.scan);section(p,"Related edges",snapshot.graph.edges.filter(e=>e.source===row.id||e.target===row.id));
}
function renderRows(){if(!snapshot)return;const rows=Dashboard.filterRows(snapshot.rows,$("query").value,$("kind").value),p=$("rows");p.replaceChildren();
  $("results").textContent=rows.length+" of "+snapshot.rows.length+" records";
  if(!rows.length)p.append(el("p",snapshot.rows.length?"No matching records.":"Empty installation — no repository or project records."));
  for(const row of rows.slice(0,200)){const b=el("button",row.label,"rowcard");b.type="button";b.append(el("small",row.kind+" · "+row.coverage+(row.has_stale?" · stale":"")+(row.has_conflict?" · conflict":"")));b.addEventListener("click",()=>detail(row));p.append(b);}
  if(rows.length>200)p.append(el("p","Showing first 200 results. Refine search to view remaining records."));
  if(selected&&!rows.some(x=>x.id===selected)){selected=null;$("detail").replaceChildren(el("h2","Record details"),el("p","Select a matching record."));}
}
function renderGraph(){const g=snapshot.graph;$("legend").replaceChildren(...Object.values(g.legend).map(x=>el("span",x)));
  $("edges").replaceChildren();const edgeById=new Map(g.edges.map(e=>[e.id,e]));for(const e of g.accessible.relationships){const box=el("div",undefined,"entry");box.append(el("strong",e.source_label+" → "+e.target_label),el("p",e.kind+" · "+e.label),el("pre",pretty(edgeById.get(e.id))));$("edges").append(box);}
  if(!g.edges.length)$("edges").append(el("p","No recorded relationships."));
  const ns="http://www.w3.org/2000/svg",make=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
  $("diagram").replaceChildren();
  if(g.nodes.length>200||g.edges.length>400){$("diagram").append(el("p","Graph drawing limited for large portfolios; complete relationship list below."));return;}
  if(!g.nodes.length){$("diagram").append(el("p","No nodes to draw."));return;}
  const svg=make("svg",{width:Math.max(220,...g.layout.map(p=>p.x+220)),height:Math.max(100,...g.layout.map(p=>p.y+100)),role:"img","aria-label":"Portfolio graph; full textual list follows"});
  const defs=make("defs",{}),marker=make("marker",{id:"arrow",markerWidth:7,markerHeight:7,refX:6,refY:3,orient:"auto"});marker.append(make("path",{d:"M0 0 L6 3 L0 6 Z",fill:"#8196b1"}));defs.append(marker);svg.append(defs);
  const pos=new Map(g.layout.map(p=>[p.id,p]));
  for(const e of g.edges){const a=pos.get(e.source),b=pos.get(e.target);const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)||1;const cut=Math.min(1/Math.max(Math.abs(dx)/90,Math.abs(dy)/25),.45);svg.append(make("line",{x1:a.x+110+dx*cut,y1:a.y+50+dy*cut,x2:b.x+110-dx*cut,y2:b.y+50-dy*cut,class:e.status,"marker-end":"url(#arrow)"}));}
  for(const n of g.nodes){const p=pos.get(n.id),group=make("g",{}),title=make("title",{});title.textContent=n.label;group.append(title,make("rect",{x:p.x+20,y:p.y+25,width:180,height:50,rx:7}));const txt=make("text",{x:p.x+110,y:p.y+47,"text-anchor":"middle"});txt.textContent=n.label.length>23?n.label.slice(0,20)+"…":n.label;const sub=make("text",{x:p.x+110,y:p.y+63,"text-anchor":"middle"});sub.textContent=n.kind;group.append(txt,sub);svg.append(group);}
  $("diagram").append(svg);
}
function render(){const s=snapshot;$("portfolio").hidden=false;$("revision").textContent="Installation "+s.installation+" · Revision "+s.revision+" · As of "+s.generated_at+" · Freshness window "+s.max_age_ms+" ms";
  $("summary").replaceChildren(...Object.entries(s.summary).map(([label,value])=>{const n=el("div",undefined,"metric");n.append(el("strong",value),el("span",label));return n;}));
  $("coverage").textContent=s.summary.unknown||s.summary.unspecified||s.coverage.some(o=>o.outcome!=="complete")?"Incomplete or unspecified coverage exists; review scan history.":"No incomplete receipt in snapshot. Coverage is not live verification.";
  $("scope").replaceChildren(...s.scope.map(x=>el("div",x.id+" · "+x.coverage+(x.registered?"":" · not yet discovered"),"entry")));
  if(!s.scope.length)$("scope").append(el("p","No authorized repository IDs recorded."));
  $("receipts").replaceChildren(...s.coverage.map(x=>el("pre",pretty(x),"entry")));
  if(!s.coverage.length)$("receipts").append(el("p","No scan receipts recorded."));
  $("detail").replaceChildren(el("h2","Record details"),el("p","Select a repository or project."));
  renderRows();switchView("directory");
}
async function loadFile(file){clearV3();clearRich();const seq=++epoch;snapshot=null;selected=null;graphRendered=false;$("portfolio").hidden=true;
  for(const k of ["summary","rows","detail","legend","diagram","edges","scope","receipts","revision","coverage","results"])$(k).replaceChildren();
  $("query").value="";$("kind").value="all";
  $("notice").textContent="Reading selected snapshot…";
  try{if(!file||file.size>Dashboard.MAX_BYTES)throw Error("invalid file");const text=await file.text();if(seq!==epoch)return;if(JSON.parse(text)?.format===3){const p=await V3.parseV3(text,browserHash);if(seq!==epoch)return;showV3(p);}else if(JSON.parse(text)?.format===2){const p=await Rich.parseRich(text,browserHash);if(seq!==epoch)return;showRich(p);}else{const next=Dashboard.parseSnapshot(text);snapshot=next;render();$("coverage").prepend("Legacy-only snapshot. ");}$("notice").textContent="Private snapshot loaded in memory. No live access or persistence.";}
  catch{if(seq===epoch)clear("Invalid or unsupported snapshot. Previous data cleared.");}
}
$("snapshot").addEventListener("change",()=>{const file=$("snapshot").files[0];if(file)void loadFile(file);});
$("clear").addEventListener("click",()=>clear());$("query").addEventListener("input",renderRows);$("kind").addEventListener("change",renderRows);
$("directoryTab").addEventListener("click",()=>switchView("directory"));$("graphTab").addEventListener("click",()=>switchView("relationships"));$("coverageTab").addEventListener("click",()=>switchView("coverageView"));
