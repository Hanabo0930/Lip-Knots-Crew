import fs from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';

const project='lip-knots-crew-practice-261216',number='2970298734',repo='Hanabo0930/Lip-Knots-Crew';
const account='crew-practice-deploy@'+project+'.iam.gserviceaccount.com';
const pairs=[
  {app:'admin',id:'lkc-practice-admin-261216',pin:'28280c0ad41e2438ffef894c1b6a5c6fd0250b3d53702a778b43643492de9697'},
  {app:'staff',id:project,pin:'b832467df7a19cc35247e75360ef14d4ada52452f507706350f5b9a52caf39b9'}
];
const host='https://firebasehosting.googleapis.com/v1beta1/';
const firebase='https://firebase.googleapis.com/v1beta1/projects/'+project;
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=fs.readFileSync;
const check=(ok,label)=>{if(!ok)throw new Error('STOP_'+label)};
const run=(bin,args,options={})=>execFileSync(bin,args,{encoding:'utf8',stdio:['pipe','pipe','pipe'],timeout:30000,...options}).trim();
const git=(...args)=>run('git',args);
export function guard(e){
  const update=e.LKC_OPERATION==='update-screens';
  if(update)check(e.GITHUB_RUN_NUMBER==='15','BATCH_ORDER');
  const expected={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
    GITHUB_WORKFLOW_REF:repo+'/.github/workflows/practice-261216-deploy.yml@refs/heads/main',GITHUB_RUN_ATTEMPT:'1',
    LKC_OPERATION:update?'update-screens':'screens',LKC_PRACTICE_DEPLOY_ENABLED:'true',LKC_SOURCE_REF:'main',LKC_REGION:'asia-northeast1',
    LKC_CONFIRMATION:update?updateToken:'FIRST_SCREENS_CREW_PRACTICE_261216',FINISH_REVISION:'bootstrapsession-00002-hef',
    LKC_PROJECT_ID:project,LKC_PROJECT_NUMBER:number,DEPLOY_IDENTITY:account,
    PROVIDER:'projects/'+number+'/locations/global/workloadIdentityPools/crew-practice-261216/providers/github-crew'};
  for(const [k,v] of Object.entries(expected))check(e[k]===v,k);
  check(/^[a-f0-9]{40}$/.test(e.GITHUB_SHA)&&e.GITHUB_SHA===e.REVIEWED_SHA&&/^\d{1,16}$/.test(e.GITHUB_RUN_ID),'REVISION');
}
function files(dir){
  return fs.readdirSync(dir,{recursive:true}).map(f=>f.replaceAll('\\','/')).filter(f=>{
    const st=fs.lstatSync(join(dir,f));
    check(st.isDirectory()||st.isFile(),'FILE_TYPE');
    return st.isFile();
  });
}
export function bind(root){
  const list=['package-lock.json','package.json','firebase.json','functions/src/analytics-core.ts','apps/user-message.ts'];
  for(const {app} of pairs){
    const prefix='apps/'+app+'/';
    list.push(...files(join(root,prefix)).map(f=>prefix+f));
  }
  const key=hash(list.sort().map(p=>p+' '+hash(read(join(root,p)))+'\n').join(''));
  check(list.length===171&&key==='0af96a13995a4806963ea348bb1112870dab3f12909c5e9d131c7ef9b04a3d5f','SOURCE');
}
export function applyReviewed(root){
  const patch=read(fileURLToPath(new URL('practice-ui.patch',import.meta.url)));
  check(hash(patch)==='c3cf5365a5ae7a3cf01894067fa436f4a3a52c1e10b38878bf169f88354d6776','PATCH');
  for(const mode of [['--check'],[]])run('git',['-c','core.autocrlf=false','apply',...mode,'--whitespace=nowarn','-'],{cwd:root,input:patch});
  bind(root);
}
function prepare(root){
  fs.mkdirSync(root);
  const input=execFileSync('git',['-c','core.autocrlf=false','archive','HEAD','--','package.json','package-lock.json','firebase.json','apps/admin','apps/staff',
    'apps/user-message.ts','functions/package.json','functions/src/analytics-core.ts',':(exclude,glob)apps/*/.env*'],{maxBuffer:24000000});
  run('tar',['-x','-C',root],{input});
  applyReviewed(root);
}
function latest(sha){
  const get=(path,query)=>run('gh',['api','repos/'+repo+'/'+path,'--jq',query]);
  check(get('git/ref/heads/main','.object.sha')===sha,'MAIN');
  check(get('actions/workflows/release-candidate.yml/runs?head_sha='+sha+'&event=push','.workflow_runs | max_by(.id) | .conclusion')==='success','CI');
}
function client(){
  check(run('gcloud',['auth','list','--filter=status:ACTIVE','--format=value(account)'])===account,'ACCOUNT');
  const token=run('gcloud',['auth','print-access-token','--quiet']);
  check(token.length>0,'AUTH');
  return async(url,method='GET',data)=>{
    const bytes=Buffer.isBuffer(data);
    const response=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{authorization:'Bearer '+token,'content-type':bytes?'application/octet-stream':'application/json'},
      body:bytes?data:JSON.stringify(data)});
    check(response.ok,'HTTP_'+response.status);
    if(bytes)return;
    return response.json();
  };
}
async function configuration(api,pair){
  const {id,pin}=pair;
  const site=await api(host+'projects/'+project+'/sites/'+id);
  check(site.defaultUrl==='https://'+id+'.web.app'&&hash(site.appId)===pin,'SITE');
  const cfg=await api(firebase+'/webApps/'+site.appId+'/config');
  check(cfg.projectId===project&&cfg.appId===site.appId&&cfg.authDomain===project+'.firebaseapp.com'&&
    cfg.storageBucket===project+'.firebasestorage.app'&&cfg.messagingSenderId===number&&/^AIza[\w-]{35}$/.test(cfg.apiKey),'APP');
  return cfg;
}
export function build(root,pair,cfg){
  const cwd=join(root,'apps',pair.app);
  const env={PATH:process.env.PATH,HOME:process.env.HOME,SystemRoot:process.env.SystemRoot,TEMP:process.env.TEMP,TMP:process.env.TMP,
    VITE_APP_ENVIRONMENT:'staging',VITE_USE_EMULATORS:'false',VITE_EXPECTED_FIREBASE_PROJECT_ID:project,
    VITE_FIREBASE_API_KEY:cfg.apiKey,VITE_FIREBASE_PROJECT_ID:project,VITE_FIREBASE_AUTH_DOMAIN:cfg.authDomain,
    VITE_FIREBASE_STORAGE_BUCKET:cfg.storageBucket,VITE_FIREBASE_MESSAGING_SENDER_ID:number,
    VITE_FIREBASE_APP_ID:cfg.appId,VITE_FUNCTIONS_REGION:'asia-northeast1'};
  const req=createRequire(join(root,'package.json'));
  for(const [pkg,path,args] of [['typescript','bin/tsc',['--noEmit']],['vite','bin/vite.js',['build','--mode','staging']]]){
    const bin=resolve(req.resolve(pkg+'/package.json'),'..',path);
    run(process.execPath,[bin,...args],{cwd,env,timeout:100000});
  }
  const dist=join(cwd,'dist'), packed=new Map(), manifest={};
  let text='',size=0;
  for(const file of files(dist)){
    check(/^[\w-][\w./-]*$/.test(file)&&!file.includes('..')&&!file.endsWith('.map'),'ASSET');
    const bytes=read(join(dist,file)),gz=gzipSync(bytes,{level:9}),key=hash(gz);
    size+=bytes.length;
    manifest['/'+file]=key;
    packed.set(key,gz);
    if(/\.(html|js|json|webmanifest)$/.test(file))text+=bytes.toString()+'\n';
  }
  check(size<8000000&&manifest['/index.html']&&text.includes(cfg.appId)&&text.includes(cfg.apiKey)&&text.includes(project)&&
    !text.includes('lip-knots-crew-staging')&&!/docs\.google\.com\/spreadsheets\/d\/[\w-]/.test(text),'BUNDLE');
  if(pair.app==='staff')check(['応募中','勤務確定','募集終了',pairs[0].id+'.web.app'].every(s=>text.includes(s)),'APPLICATION');
  const rule=JSON.parse(read(join(root,'firebase.json'))).hosting.find(x=>x.target===pair.app);
  check(rule.public==='apps/'+pair.app+'/dist'&&rule.rewrites.length===1&&rule.rewrites[0].destination==='/index.html','RULE');
  const config={headers:rule.headers.map(h=>({glob:h.source,headers:Object.fromEntries(h.headers.map(({key,value})=>[key,value]))})),
    rewrites:[{glob:'**',path:'/index.html'}]};
  return {packed,manifest,config,index:hash(read(join(dist,'index.html'))),size};
}
const sitePath=p=>host+'sites/'+p.id;
const origin=p=>'https://'+p.id+'.web.app';
async function current(api,p){
  const r=await api(sitePath(p)+'/releases?pageSize=1');
  check(!r.releases||Array.isArray(r.releases),'HISTORY');
  return r.releases?.[0];
}
async function firstOnly(api,p){check(!await current(api,p),'NOT_FIRST')}
export async function preview(api,p,assets,channel,sha){
  const site=sitePath(p),base='sites/'+p.id;
  const ch=await api(site+'/channels?channelId='+channel,'POST',{ttl:'3600s'});
  check(ch.name===base+'/channels/'+channel&&Date.parse(ch.expireTime)>Date.now()&&
    Date.parse(ch.expireTime)<Date.now()+3700000,'CHANNEL');
  const version=await api(site+'/versions','POST',{config:assets.config,labels:{crew_sha:sha}});
  const v=version.name;
  check(v.startsWith(base+'/versions/')&&/^sites\/[\w-]+\/versions\/[\w-]+$/.test(v),'VERSION');
  const res=await api(host+v+':populateFiles','POST',{files:assets.manifest});
  const upload='https://upload-firebasehosting.googleapis.com/upload/'+v+'/files';
  const required=res.uploadRequiredHashes||[];
  check((!required.length||res.uploadUrl===upload)&&required.length<=assets.packed.size,'UPLOAD');
  for(const key of required){
    check(assets.packed.has(key),'DIGEST');
    await api(upload+'/'+key,'POST',assets.packed.get(key));
  }
  const ready=await api(host+v+'?updateMask=status','PATCH',{status:'FINALIZED'});
  check(ready.name===v&&ready.status==='FINALIZED','FINALIZE');
  await api(host+ch.name+'/releases?versionName='+encodeURIComponent(v),'POST',{message:'Crew preview '+sha});
  const reread=await api(host+ch.name);
  const url=reread.url;
  check(reread.name===ch.name&&reread.release?.version?.name===v&&
    url.startsWith('https://'+p.id+'--'+channel+'-')&&/^https:\/\/[a-z0-9-]+\.web\.app$/.test(url),'PREVIEW');
  return {...p,v,url,channel:ch.name,index:assets.index};
}
export async function inspect(browser,p,url){
  const ctx=await browser.newContext({serviceWorkers:'block',viewport:p.app==='staff'?{width:390,height:844}:{width:1366,height:824}});
  try{
    const errors=[];
    await ctx.route('**/*',r=>{
      const req=r.request();
      return new URL(req.url()).origin===url&&req.method()==='GET'?r.continue():r.abort();
    });
    const page=await ctx.newPage();
    page.on('pageerror',()=>errors.push('page'));
    const res=await page.goto(url+'/',{waitUntil:'domcontentloaded',timeout:15000});
    check(res?.status()===200&&hash(await res.body())===p.index,'PAGE');
    for(const name of p.app==='admin'?['Googleでログイン']:['ログインメールを送る','確認コードでログイン']){
      await page.getByRole('button',{name,exact:true}).waitFor({state:'visible',timeout:10000});
    }
    if(p.app==='staff'){
      const link=await page.locator('a').filter({hasText:'管理画面を開く'}).getAttribute('href');
      check(new URL(link).origin===origin(pairs[0]),'ADMIN_LINK');
    }
    check(!errors.length&&await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&!document.body.innerText.includes('Admin')),'RENDER');
  }finally{await ctx.close()}
}
export async function promote(api,plans,test,recheck){
  check(plans.length===2,'PAIR');
  for(const [i,p] of plans.entries()){
    check(p.id===pairs[i].id&&p.app===pairs[i].app&&p.v.startsWith('sites/'+p.id+'/versions/')&&
      p.channel.startsWith('sites/'+p.id+'/channels/crew-'),'TARGET');
    const ch=await api(host+p.channel);
    check(ch.release?.version?.name===p.v&&ch.url===p.url&&Date.parse(ch.expireTime)>Date.now()+300000,'STALE');
    await firstOnly(api,p);
  }
  const attempted=[];
  try{
    for(const p of plans){
      await recheck();
      await firstOnly(api,p);
      attempted.push(p);
      await api(sitePath(p)+'/releases?versionName='+encodeURIComponent(p.v),'POST',{message:'Crew practice first release'});
      check((await current(api,p))?.version?.name===p.v,'LIVE');
    }
    for(const p of plans){
      await test(p,origin(p));
      check((await current(api,p))?.version?.name===p.v,'CHANGED');
    }
  }catch(e){
    let uncertain=false;
    for(const p of attempted.reverse()){
      try{
        const live=await current(api,p);
        if(!live){uncertain=true;continue}
        check(live.version?.name===p.v,'NOT_OURS');
        await api(sitePath(p)+'/releases','POST',{type:'SITE_DISABLE'});
        check((await current(api,p))?.type==='SITE_DISABLE','RESTORE');
        console.log(p.app,'DISABLED');
      }catch{uncertain=true}
    }
    if(uncertain)throw new Error('STOP_RECONCILE_LIVE_BEFORE_ANY_RETRY');
    throw e;
  }
}
// 第11回の公開版だけを更新する。初回の既存手順には戻さない。
const previous=['b81a6f1143d7872c','6168378afe2441e6'];
const baseVersion=p=>'sites/'+p.id+'/versions/'+previous[pairs.findIndex(x=>x.id===p.id)];
const updateToken='UPDATE_BOTH_FROM_11_CREW_PRACTICE_261216';
// 保護された練習環境にすでにある確認記録を、今回の画面更新専用に照合する。
export function updateReceipt(e,now){
  const r=JSON.parse(e.SCREEN_RECEIPT);
  check(r.project===project&&r.number===number&&r.operation==='update-screens'&&
    r.sha===e.GITHUB_SHA&&Number.isSafeInteger(r.id)&&String(r.id)===e.GITHUB_RUN_ID&&
    r.exclusive===true&&r.cumulativeFromSetup===true&&r.prerequisitesChecked===true,'RECEIPT_TARGET');
  check([r.pendingAt,r.costAt,r.expires].every(Number.isSafeInteger)&&r.pendingAt>0&&
    r.pendingAt<=r.costAt&&r.costAt<=now&&r.expires<=r.pendingAt+55*60000&&r.expires>now+5*60000,'WINDOW');
  const c=r.microJPY;
  const values=[c.spent,c.unreported,c.remaining,c.recovery];
  // 先に終えた23件と、残りの確認・復旧用の見込み額を省かない。
  check(values.every(x=>Number.isSafeInteger(x)&&x>=0)&&c.spent>=23*1188000&&
    c.unreported>=2992000&&c.remaining>=8648000&&c.recovery>=5500000&&
    values.reduce((x,y)=>x+y,0)<=50000000,'COST');
}
export function priorBatches(history,jobs,verified,reviewed){
  check(/^[a-f0-9]{40}$/.test(reviewed),'BATCH_REVISION');
  const manifest=read(fileURLToPath(new URL('practice-batch.json',import.meta.url)),'utf8').replaceAll('\r\n','\n');
  check(hash(manifest)==='279fc89ae1be528b61b6a553243b861f4c18e6b8cdaf29d8e2b8c53382c95f06','GROUPS');
  const {groups}=JSON.parse(manifest);
  const seen=new Set(),jobIds=new Set();
  let last=0;
  for(const n of [12,13,14]){
    const hits=history.filter(r=>r.run_number===n);
    check(hits.length===1,'BATCH_HISTORY');
    const [r]=hits;
    check(r.head_sha===reviewed&&r.head_branch==='main'&&
      r.event==='workflow_dispatch'&&r.run_attempt===1&&r.status==='completed'&&r.conclusion==='success'&&
      Number.isSafeInteger(r.id)&&r.id>last&&!seen.has(r.id),'BATCH_STATUS');
    last=r.id;
    seen.add(r.id);
    const list=jobs(r.id).filter(j=>j.name==='practice-release');
    check(list.length===1&&list[0].conclusion==='success'&&Number.isSafeInteger(list[0].id)&&list[0].id>0&&
      list[0].run_id===r.id&&!jobIds.has(list[0].id),'BATCH_NOT_RELEASED');
    jobIds.add(list[0].id);
    check(JSON.stringify(verified(list[0].id))===JSON.stringify(groups[n-12]),'BATCH_CONTENT');
  }
}
function history(e){
  check(e.REVIEWED_SHA===e.GITHUB_SHA&&git('rev-parse','HEAD')===e.GITHUB_SHA,'HEAD');
  const get=(path,query)=>JSON.parse(run('gh',['api','repos/'+repo+'/actions/'+path,'--jq',query]));
  const runs=get('workflows/practice-261216-deploy.yml/runs?per_page=30',
    '[.workflow_runs[] | {id,run_number,head_sha,head_branch,event,run_attempt,status,conclusion}]');
  priorBatches(runs,id=>get('runs/'+id+'/jobs','[.jobs[] | {name,id,run_id,conclusion}]'),id=>{
    const log=run('gh',['api','repos/'+repo+'/actions/jobs/'+id+'/logs'],{maxBuffer:8000000});
    return [...log.matchAll(/^\S+Z \S+Z VERIFIED (\w+)\r?$/gm)].map(m=>m[1]);
  },e.GITHUB_SHA);
}
function matchesSite(p,r){
  return typeof r?.name==='string'&&r.name.startsWith('sites/'+p.id+'/releases/')&&
    /^[\w-]+$/.test(r.name.split('/').at(-1))&&r.type!=='SITE_DISABLE';
}
async function original(api,p){
  const live=await current(api,p);
  // 第11回で両画面の事前確認を終えてから検証完了までの公開に限定する。
  check(matchesSite(p,live)&&live.version?.name===baseVersion(p)&&live.message==='Crew practice first release'&&
    Date.parse(live.releaseTime)>=Date.parse('2026-12-21T08:13:18Z')&&
    Date.parse(live.releaseTime)<Date.parse('2026-12-21T08:13:24Z'),'BASE_CHANGED');
  return live;
}
async function saved(api,p,backup){
  const ch=await api(host+backup);
  check(ch.name===backup&&ch.release?.version?.name===baseVersion(p)&&
    Date.parse(ch.expireTime)>Date.now()+300000&&Date.parse(ch.expireTime)<Date.now()+3700000,'BACKUP');
}
async function keep(api,p,key){
  const backup='sites/'+p.id+'/channels/'+key;
  const ch=await api(sitePath(p)+'/channels?channelId='+key,'POST',{ttl:'3600s'});
  check(ch.name===backup&&Date.parse(ch.expireTime)>Date.now()+300000&&
    Date.parse(ch.expireTime)<Date.now()+3700000,'BACKUP_CHANNEL');
  await api(host+backup+'/releases?versionName='+encodeURIComponent(baseVersion(p)),'POST',{message:'Crew previous '+key});
  await saved(api,p,backup);
  return backup;
}
async function sameRelease(api,p,r){
  const live=await current(api,p);
  check(matchesSite(p,live)&&live.name===r.name&&live.version?.name===r.version.name,'CONFLICT');
}
// 事前の両画面の照合、退避、更新、失敗時の復旧を1組で行う。
export async function updateBoth(api,plans,test,recheck,id){
  check(plans.length===2&&/^[1-9]\d{0,15}$/.test(id),'UPDATE');
  const old=[],backups=[],changed=[];
  const inspectPlan=async p=>{
    const ch=await api(host+p.channel);
    check(ch.name===p.channel&&ch.release?.version?.name===p.v&&ch.url===p.url&&
      Date.parse(ch.expireTime)>Date.now()+300000,'STALE');
  };
  for(const [i,p] of plans.entries()){
    check(p.id===pairs[i].id&&p.app===pairs[i].app&&p.v!==baseVersion(p)&&
      p.v.startsWith('sites/'+p.id+'/versions/')&&/^sites\/[\w-]+\/versions\/[\w-]+$/.test(p.v)&&
      p.channel==='sites/'+p.id+'/channels/crew-'+id&&p.url.startsWith('https://'+p.id+'--crew-'+id+'-')&&
      /^https:\/\/[a-z0-9-]+\.web\.app$/.test(p.url),'TARGET');
    await inspectPlan(p);
    old.push(await original(api,p));
  }
  for(const [i,p] of plans.entries()){
    await recheck();
    await sameRelease(api,p,old[i]);
    backups.push(await keep(api,p,'keep-'+id));
  }
  let pending=false;
  try{
    for(const [i,p] of plans.entries()){
      await recheck();
      for(const [j,q] of plans.entries()){
        await saved(api,q,backups[j]);
        await sameRelease(api,q,changed[j]?.receipt??old[j]);
      }
      await inspectPlan(p);
      await sameRelease(api,p,old[i]);
      const message='Crew practice update '+id;
      pending=true;
      const receipt=await api(sitePath(p)+'/releases?versionName='+encodeURIComponent(p.v),'POST',{message});
      check(matchesSite(p,receipt)&&receipt.name!==old[i].name&&receipt.version?.name===p.v&&receipt.message===message,'RECEIPT');
      changed.push({p,i,receipt});
      pending=false;
      await sameRelease(api,p,receipt);
    }
    for(const p of plans)await test(p,origin(p));
    await recheck();
    for(const {p,receipt} of changed)await sameRelease(api,p,receipt);
  }catch(e){
    // 応答が届かなかった更新先は書き直さない。成功の証拠がある自分の版だけを戻す。
    let uncertain=pending;
    for(const {p,i,receipt} of changed.reverse()){
      try{
        await saved(api,p,backups[i]);
        await sameRelease(api,p,receipt);
        const prior=await api(sitePath(p)+'/releases?versionName='+encodeURIComponent(baseVersion(p)),'POST',
          {message:'Crew restore previous '+id});
        check(matchesSite(p,prior)&&prior.version?.name===baseVersion(p),'RESTORE');
        await sameRelease(api,p,prior);
      }catch{uncertain=true}
    }
    for(const p of plans){
      try{
        const live=await current(api,p);
        check(matchesSite(p,live)&&live.version?.name===baseVersion(p),'RESTORE_CHECK');
      }catch{uncertain=true}
    }
    if(uncertain)throw new Error('STOP_RECONCILE_LIVE_BEFORE_ANY_RETRY');
    throw e;
  }
}
async function main(){
  const e=process.env;
  if(process.argv[2]==='history'){
    check(e.OPERATION==='update-screens'&&e.CONFIRMATION===updateToken&&e.GITHUB_REPOSITORY===repo&&
      e.GITHUB_REF==='refs/heads/main'&&e.GITHUB_RUN_ATTEMPT==='1'&&e.GITHUB_RUN_NUMBER==='15','ORDER');
    return history(e);
  }
  guard(e);
  const update=e.LKC_OPERATION==='update-screens';
  if(update)updateReceipt(e,Date.now());
  check(git('rev-parse','HEAD')===e.GITHUB_SHA,'HEAD');
  const root=resolve(e.RUNNER_TEMP,'crew-screens');
  if(process.argv[2]==='prepare')return prepare(root);
  check(process.argv[2]==='publish','STEP');
  bind(root);
  if(update)history(e);
  const api=client();
  const {checkIdentity}=await import('./verify.mjs');
  checkIdentity(await api('https://cloudresourcemanager.googleapis.com/v3/projects/'+project),await api(firebase));
  const list=await api(host+'projects/'+project+'/sites');
  check(list.sites?.length===2&&!list.nextPageToken,'SITES');
  const configs=[];
  for(const p of pairs){
    if(update)await original(api,p);
    else await firstOnly(api,p);
    configs.push(await configuration(api,p));
  }
  const assets=pairs.map((p,i)=>build(root,p,configs[i]));
  const {chromium}=createRequire(join(root,'package.json'))('playwright');
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const plans=[],test=(p,url)=>inspect(browser,p,url),start=Date.now();
    const recheck=()=>{
      check(Date.now()-start<420000,'TIME');
      if(update)updateReceipt(e,Date.now());
      latest(e.GITHUB_SHA);
    };
    for(const [i,p] of pairs.entries()){
      recheck();
      const plan=await preview(api,p,assets[i],'crew-'+e.GITHUB_RUN_ID,e.GITHUB_SHA);
      await test(plan,plan.url);
      console.log(p.app,'PREVIEW_OK',plan.v);
      plans.push(plan);
    }
    if(update)await updateBoth(api,plans,test,recheck,e.GITHUB_RUN_ID);
    else await promote(api,plans,test,recheck);
    console.log('BOTH_PRACTICE_SCREENS_VERIFIED');
  }finally{await browser.close()}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{await main()}catch(e){
    console.error(/^STOP_[A-Z0-9_]+$/.test(e.message)?e.message:'STOP_INSPECT_STATE');
    process.exitCode=1;
  }
}
