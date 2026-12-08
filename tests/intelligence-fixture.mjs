import { createHash } from "node:crypto";
export const repo="github.com:101",repo2="github.com:102",revision="a".repeat(40),at="2026-02-01T00:00:00.000Z",later="2026-02-02T00:00:00.000Z",head="b".repeat(40),tree="c".repeat(40);
const raw=Buffer.from(JSON.stringify({name:"synthetic",dependencies:{alpha:"1"}}));
const blob=createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex");
export function mock(options={}){const calls=[];const transport=async url=>{calls.push(url);const u=new URL(url),p=u.pathname.replace(/^\/repositories\/101\/?/,"");const page=Number(u.searchParams.get("page")??1);let body,headers={},status=200;
if(p==="")body={id:101,full_name:"demo/alpha",archived:false,visibility:"private",description:"Synthetic project",default_branch:"main",updated_at:at};
else if(p==="branches"){body=[{name:"main",commit:{sha:options.head??head},protected:true}];if(options.paginate&&page===1)headers.link="<"+url.replace("&page=1","&page=2") +'>; rel="next"';if(options.unsafe)headers.link='<https://evil.invalid/>; rel="next"';if(options.rate){status=429;headers={"retry-after":"120"};}}
else if(p==="tags")body=[{name:"v0.0.0.10",commit:{sha:head}}];
else if(p==="releases")body=[{id:1,tag_name:"v1",draft:true,prerelease:false,published_at:null},{id:2,tag_name:"v2",draft:false,prerelease:true,published_at:at}];
else if(p==="issues")body=[{id:3,number:3,state:"closed",updated_at:at},{id:4,number:4,state:"open",updated_at:at,pull_request:{}}];
else if(p==="pulls")body=[{id:5,number:4,state:"closed",draft:false,updated_at:at,merged_at:null}];
else if(p.startsWith("git/commits/"))body={sha:options.head??head,tree:{sha:tree}};
else if(p.startsWith("git/trees/"))body={sha:tree,truncated:!!options.truncated,tree:[{path:"package.json",sha:blob,mode:"100644",type:"blob"},{path:"ignored",sha:head,mode:"160000",type:"commit"}]};
else if(p==="git/blobs/"+blob)body={sha:blob,size:raw.length,encoding:"base64",content:raw.toString("base64")};
else {status=404;body={};}
return {status,headers,body};};return {transport,calls};}
export const request=(extras={})=>({scope:[repo],revision,at,...extras});
