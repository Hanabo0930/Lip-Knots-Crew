// 反映前に各組の実際の入力だけを、隔離したローカルのGitツリーで検査する。
// 本体・旧版の作業コピーや、公開用リポジトリの履歴は触らない。
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const sum=b=>createHash('sha256').update(b).digest('hex');
const deps={
 'validate-staging-sheet-worker.mjs':'049b3704aa1816a603c404730788a71a25fd36ad4b62e6ff5d4d73f5df735106',
 'staging-gas-sync-readiness.mjs':'5fcf77835e8fa1744a2c98f948a6b9b6280fbd77725d2f98100a6afe97687903',
 'validate-staging-scope.mjs':'8f7b5ca795ae10a52179ee2372af174dc63ede4f9f97ac3dbe042f6621142be1',
};
function read(root,p,raw=false){
 assert(/^[A-Za-z0-9_.\/-]+$/.test(p)&&!p.startsWith('/')&&!p.includes('..'));
 let x=path.resolve(root);
 assert.equal(fs.realpathSync(x),x);
 for(const part of p.split('/')){
  x=path.join(x,part);
  assert(!fs.lstatSync(x).isSymbolicLink());
 }
 assert(fs.statSync(x).isFile());const s=fs.readFileSync(x,'utf8');return raw?s:s.replaceAll('\r\n','\n');
}
export function guardGroup({sources,common,manifest,fresh,group}){
 assert([1,2,3].includes(group));
 assert(!fs.existsSync(fresh));fs.mkdirSync(fresh);
 assert.equal(fs.realpathSync(fresh),path.resolve(fresh));
 const mtext=read(manifest,'practice-batch.json');
 assert.equal(sum(mtext),'99f8b76823bcf011ed699b1d904a0d20a417ce8811f0d2176066cfc32d97d2bd');
 const m=JSON.parse(mtext);
 const names=m.groups[group-1],files={...m.outputs,'functions/src/index.ts':m.outputs['functions/src/group-'+group+'.ts']};
 const write=(p,str,h)=>{
   assert.equal(sum(str),h,p);
   const target=path.join(fresh,p);
   fs.mkdirSync(path.dirname(target),{recursive:true});
   fs.writeFileSync(target,str,{flag:'wx'});
 };
 for(const [p,h] of Object.entries(files))write(p,read(sources,p),h);
 const root='scripts/automation/';
 for(const [k,v] of Object.entries(deps))write(root+k,read(common,root+k,true),v);
 const env={PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_TERMINAL_PROMPT:'0',GIT_ALLOW_PROTOCOL:''};
 const run=(bin,args)=>execFileSync(bin,args,{cwd:fresh,env,encoding:'utf8',stdio:'pipe',timeout:90000}).trim();
 const git=(...args)=>run('git',['-c','core.autocrlf=false',...args]);
 git('init','--quiet','--template=');
 git('add','--','config','functions','scripts','firestore.indexes.json','firestore.rules','storage.rules');
 const tree=git('write-tree');
 assert.match(tree,/^[0-9a-f]{40}$/);
 const list=git('ls-tree','-r','--name-only',tree).split('\n');
 assert.deepEqual(list.sort(),[...Object.keys(files),...Object.keys(deps).map(d=>root+d)].sort());
 // 検証ツリー外に同じ検査器と新練習専用の許可リストを置く。
 const scope=path.join(path.dirname(fresh),'scope');
 fs.mkdirSync(scope);
 fs.mkdirSync(path.join(scope,root),{recursive:true});
 fs.mkdirSync(path.join(scope,'config/automation'),{recursive:true});
 const validator=root+'validate-staging-scope.mjs';
 fs.copyFileSync(path.join(fresh,validator),path.join(scope,validator),fs.constants.COPYFILE_EXCL);
 const confirmation='CREW_PRACTICE_261216_BATCH_'+group;
 const config={projectId:m.project,region:m.region,allowedFunctions:names,allowedSourceRefs:['main'],confirmations:{functionsDeploy:confirmation}};
 fs.writeFileSync(path.join(scope,'config/automation/staging-safety.json'),JSON.stringify(config),{flag:'wx'});
 const validation=run(process.execPath,['--input-type=module','-e',
   "import {validatePlan} from '../scope/scripts/automation/validate-staging-scope.mjs';"+
   "console.log(JSON.stringify(validatePlan(JSON.parse(process.argv[1]))))",
   JSON.stringify({mode:'functions-deploy',project:m.project,region:m.region,sourceRef:'main',functions:names.join(','),confirmation})]);
 assert.deepEqual(JSON.parse(validation).functions,names);
 const report=run(process.execPath,[root+'check-function-auth-guards.mjs','--repository','.','--ref',tree,'--functions',names.join(','),'--require-pass']);
 const lines=report.split(/\r?\n/);
 assert(lines.includes('SOURCE_REF='+tree)&&lines.includes('SOURCE_GUARD_FUNCTIONS='+names.join(',')));
 assert(lines.includes('SOURCE_GUARD_STATUS=PASS'));
 assert(!lines.some(x=>x.endsWith('=FAIL')));
 for(const n of names)assert(lines.includes((n==='processSafeSheetWrite'?'EVENT_SOURCE_':'APP_LEVEL_AUTH_')+n+'=PASS'),n);
 return {group,names,tree,files:list.length,verified:true,cloudRun:false};
}
