import { execFileSync } from "node:child_process";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fixture,id,r,r2,t0,t1 } from "./dashboard-fixture.mjs";
export {id,r,r2,t0,t1};
export const t2="2026-01-03T00:00:00.000Z",t3="2026-01-04T00:00:00.000Z";
export const target={installationId:id(1),repository:"github.com:999",ref:"refs/heads/RepoTracelith"};
export function createFixture(memory){
  const dir=mkdtempSync(join(tmpdir(),"rt-integration-"));
  const git=(args,input,raw=false)=>{const result=execFileSync("git",["-C",dir,...args],{input,encoding:"utf8",stdio:["pipe","pipe","pipe"],env:{...process.env,GIT_AUTHOR_NAME:"Synthetic CI",GIT_AUTHOR_EMAIL:"synthetic@example.invalid",GIT_COMMITTER_NAME:"Synthetic CI",GIT_COMMITTER_EMAIL:"synthetic@example.invalid"}});return raw?result:result.trim();};
  git(["init","--bare","--object-format=sha1"]);
  const m=memory===undefined?fixture().memory:structuredClone(memory);if(memory===undefined)m.installation.product_version="v0.0.0.8";
  const prepare=(parent,memory)=>{const blob=git(["hash-object","-w","--stdin"],JSON.stringify(memory)+(parent?"":"\n"));const subtree=git(["mktree"],"100644 blob "+blob+"\tmemory.json\n");const tree=git(["mktree"],"040000 tree "+subtree+"\tstate\n");return git(["commit-tree",tree,...(parent?["-p",parent]:[]),"-m","Synthetic portfolio memory"]);};
  const root=prepare(null,m);git(["update-ref",target.ref,root,"0".repeat(40)]);
  const head=()=>git(["rev-parse",target.ref]);
  const readRaw=sha=>git(["show",sha+":state/memory.json"],undefined,true);const readMemory=sha=>JSON.parse(readRaw(sha));
  let journal=null,advanceCalls=0,locked=false;
  const flags={read:true,stage:true,sourceRead:true,authorize:true,prepareMismatch:false,pathMismatch:false,advance:"normal",claim:true,replace:true,clear:true};
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const writes={
    exclusive:async(_,work)=>{if(locked)throw Error("installation lock busy");locked=true;try{return await work();}finally{locked=false;}},
    authorize:async()=>flags.authorize,
    prepare:async(_,parent,memory)=>{const c=prepare(flags.prepareMismatch?null:parent,memory);if(!flags.pathMismatch)return c;const state=git(["rev-parse",c+":state"]);const extra=git(["hash-object","-w","--stdin"],"synthetic unrelated");const tree=git(["mktree"],"100644 blob "+extra+"\textra.txt\n040000 tree "+state+"\tstate\n");return git(["commit-tree",tree,"-p",parent,"-m","Invalid extra path"]);},
    inspectCommit:async(_,sha)=>({sha,parents:git(["show","-s","--format=%P",sha]).split(" ").filter(Boolean),memory:readMemory(sha),memory_json:readRaw(sha),changed_paths:git(["diff-tree","--root","--no-commit-id","--name-only","-r",sha]).split("\n").filter(Boolean)}),
    advance:async(_,expected,candidate)=>{advanceCalls++;if(flags.advance==="before")throw Error("synthetic transport");if(flags.advance==="race"){const diverged=prepare(expected,readMemory(expected)); // force distinct commit even if same second
      const distinct=git(["commit-tree",git(["show","-s","--format=%T",diverged]),"-p",expected,"-m","Competing synthetic commit"]);git(["update-ref",target.ref,distinct,expected]);}
      git(["merge-base","--is-ancestor",expected,candidate]);git(["update-ref",target.ref,candidate,expected]);if(flags.advance==="after")throw Error("lost response");},
    load:async()=>structuredClone(journal),
    claim:async(_,j)=>{if(journal||!flags.claim)return false;journal=structuredClone(j);return true;},
    replace:async(_,old,next)=>{if(!flags.replace||!equal(journal,old))return false;journal=structuredClone(next);return true;},
    clear:async(_,old)=>{if(!flags.clear||!equal(journal,old))return false;journal=null;return true;}
  };
  const rows=[{id:101,full_name:"demo/renamed",archived:false,visibility:"private",description:null,default_branch:"main"},{id:102,full_name:"demo/beta",archived:false,visibility:"private",description:null,default_branch:"main"}];
  const host={read:async()=>{const revision=head();return {repository:target.repository,ref:target.ref,revision,memory:readMemory(revision),memory_json:readRaw(revision),grant:{target:structuredClone(target),read:flags.read,stage:flags.stage,sourceRead:flags.sourceRead,reference:"synthetic",scope:[r,r2]}};},transport:async()=>({status:200,headers:{},body:rows}),writes};
  return {host,flags,root,head,readMemory,rows,advanceCalls:()=>advanceCalls,setJournal:j=>journal=structuredClone(j),cleanup:()=>rmSync(dir,{recursive:true,force:true})};
}
