// 検査用の組立てのみ。外部送信、認証、クラウドの実行は禁止。
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import ts from 'typescript';
import {prepare,checkTarget} from './prepare-batch.mjs';
import {guardGroup} from './guard-group-exact.mjs';
import {assemble} from './package-group.mjs';
const require=createRequire(import.meta.url);
const here=path.dirname(fileURLToPath(import.meta.url));
const read=p=>fs.readFileSync(p,'utf8').replaceAll('\r\n','\n');
const text=read(path.join(here,'practice-batch.json'));
assert.equal(createHash('sha256').update(text).digest('hex'),'d87e26bc16d5bc35b2f659b72b6c5c1d896915893918f6fb120fbadb73f94b90');
const meta=JSON.parse(text);
export function targets(e){
 const g=Number(e.LKC_BATCH);
 assert([1,2,3].includes(g)&&String(g)===e.LKC_BATCH,'ORDER');
 assert.equal(e.LKC_OPERATION,'batch-'+g);
 assert.equal(e.LKC_FUNCTIONS,undefined,'FUNCTIONS_OVERRIDE');
 const selected={...e,LKC_OPERATION:'batch',LKC_FUNCTIONS:meta.groups[g-1].join(',')};
 checkTarget(selected,g);
 return {g,selected};
}
export function localReview(env,base,temp){
 const {g,selected}=targets(env);
 assert.equal(ts.version,'6.0.3');
 const root=path.resolve(base);
 assert.equal(root,fs.realpathSync(root));
 const scratch=fs.mkdtempSync(path.join(fs.realpathSync(temp),'crew-check-'));
 const input=path.join(scratch,'input');
 const sources=path.join(scratch,'batch-'+g);
 fs.mkdirSync(input);
 for(const [file,expected] of Object.entries(meta.inputs)){
  const source=path.join(root,file),target=path.join(input,file);
  if(expected===null){assert(!fs.existsSync(source));continue}
  assert.equal(fs.realpathSync(source),source);
  assert(fs.lstatSync(source).isFile());
  fs.mkdirSync(path.dirname(target),{recursive:true});
  fs.copyFileSync(source,target,fs.constants.COPYFILE_EXCL);
 }
 const prepared=prepare(input,sources,selected,g);
 assert.equal(prepared.deployEnabled,false);
 const guard=guardGroup({sources,common:root,manifest:here,fresh:path.join(scratch,'verify'),group:g});
 assert.deepEqual(guard.names,prepared.exported);
 const stage=fs.mkdtempSync(path.join(root,'crew-compile-'));
 const f=path.join(stage,'functions'),lib=path.join(f,'lib');
 fs.cpSync(path.join(sources,'functions'),f,{recursive:true,errorOnExist:true,force:false});
 execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),'-p',path.join(f,'tsconfig.json'),'--outDir',lib,'--sourceMap','false','--noEmitOnError'],{timeout:120000,stdio:'pipe'});
 const pack=assemble(g,f,lib,path.join(scratch,'material'),ts);
 return {directory:path.join(scratch,'material'),order:g,checked:prepared.checked,names:guard.names,tree:guard.tree,pack,approvedForDeploy:false};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 assert.equal(process.env.GITHUB_ACTIONS,'true');
 assert.equal(process.env.GITHUB_WORKSPACE,process.cwd());
 assert.equal(path.join(process.cwd(),'scripts/automation/practice-261216'),here);
 assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),process.env.GITHUB_SHA);
 const result=localReview(process.env,process.cwd(),process.env.RUNNER_TEMP);
 fs.writeFileSync(path.join(process.env.RUNNER_TEMP,'crew-material.json'),JSON.stringify(result),{flag:'wx'});
 console.log('PRACTICE_OFFLINE_CHECK',result.order,result.names.length,result.pack.pin);
}
