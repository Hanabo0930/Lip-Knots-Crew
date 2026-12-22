import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const sha=b=>createHash('sha256').update(b).digest('hex');
const normalize=s=>s.replaceAll('\r\n','\n');
const need=(v,k)=>{if(!v)throw Error('PRACTICE_BATCH_'+k)};
function file(root,p) {
  let dir=path.resolve(root);
  need(!fs.lstatSync(dir).isSymbolicLink(),'LINK');
  for(const part of p.split('/')){
    need(/^[\w.-]+$/.test(part)&&part!=='.'&&part!=='..','PATH');
    dir=path.join(dir,part);
    need(!fs.lstatSync(dir).isSymbolicLink(),'LINK');
  }
  need(fs.lstatSync(dir).isFile(),'FILE');
  return normalize(fs.readFileSync(dir,'utf8'));
}
const here=path.dirname(fileURLToPath(import.meta.url));
const text=file(here,'practice-batch.json');
need(sha(text)==='d87e26bc16d5bc35b2f659b72b6c5c1d896915893918f6fb120fbadb73f94b90','MANIFEST');
const m=JSON.parse(text);
export function checkTarget(e,order) {
  need(Number.isInteger(order)&&order>=1&&order<=3,'ORDER');
  const repo='Hanabo0930/Lip-Knots-Crew';
  const expected={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
    GITHUB_WORKFLOW_REF:repo+'/.github/workflows/practice-261216-deploy.yml@refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
    LKC_PROJECT_ID:m.project,LKC_PROJECT_NUMBER:m.number,LKC_REGION:m.region,LKC_SOURCE_REF:'main',
    LKC_CONFIRMATION:'CREW_PRACTICE_261216_BATCH_'+order,LKC_PRACTICE_DEPLOY_ENABLED:'true',
    DEPLOY_IDENTITY:'crew-practice-deploy@'+m.project+'.iam.gserviceaccount.com',
    PROVIDER:'projects/'+m.number+'/locations/global/workloadIdentityPools/crew-practice-261216/providers/github-crew',
    LKC_FUNCTIONS:m.groups[order-1].join(','),LKC_OPERATION:'batch',
    FINISH_REVISION:'bootstrapsession-00002-hef'};
  for(const [key,value] of Object.entries(expected))need(e[key]===value,key);
  need(/^[a-f0-9]{40}$/.test(e.GITHUB_SHA)&&e.GITHUB_SHA===e.REVIEWED_SHA,'HEAD');
}
// 組み立て専用。外部接続、権限設定、公開、反映は行わない。
export function prepare(root,out,env,order) {
  checkTarget(env,order);
  const patch=file(here,'practice-batch.patch');
  need(sha(patch)===m.patch,'PATCH');
  const src=path.resolve(root),dst=path.resolve(out);
  need(path.dirname(src)===path.dirname(dst)&&path.basename(dst)==='batch-'+order&&!fs.existsSync(dst),'DESTINATION');
  const data=new Map();
  for(const [p,h] of Object.entries(m.inputs)){
    if(h===null){need(!fs.existsSync(path.join(src,p)),'EXTRA');continue}
    const b=file(src,p);
    need(sha(b)===h,'INPUT');data.set(p,b);
  }
  fs.mkdirSync(dst);
  for(const [p,b] of data){
    const f=path.join(dst,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,b,{flag:'wx'});
  }
  for(const args of [['--check'],[]])execFileSync('git',['-c','core.autocrlf=false','apply','--whitespace=error',...args,'-'],{cwd:dst,input:patch,stdio:'pipe',timeout:15000});
  for(const [p,h] of Object.entries(m.outputs))need(sha(file(dst,p))===h,'OUTPUT');
  const entry=file(dst,'functions/src/group-'+order+'.ts');
  const exported=[...entry.matchAll(/^export \{ (\w+) \} from /gm)].map(x=>x[1]);
  need(exported.join(',')===env.LKC_FUNCTIONS&&new Set(exported).size===exported.length,'EXPORTS');
  const index='functions/src/index.ts';
  fs.writeFileSync(path.join(dst,index),entry);
  need(file(dst,index)===entry,'INDEX');
  return {order,exported,checked:data.size,entryHash:sha(entry),deployEnabled:false};
}
