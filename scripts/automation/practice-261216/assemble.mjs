// 初回ログインのみ。新しい一時ディレクトリ内だけで既存の検査を専用環境に固定する。
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const root=resolve('isolated');
assert.equal(realpathSync(root),root);
assert(!existsSync(resolve(root,'.git')));
const pins={
  "config/automation/staging-safety.json": "2c0df11004567943c0e9f47c6e9f4cb3e31b0a2a4b96c9655beaa68084d4aab1",
  "scripts/automation/validate-staging-scope.mjs": "8f7b5ca795ae10a52179ee2372af174dc63ede4f9f97ac3dbe042f6621142be1",
  "scripts/automation/deploy-staging-functions.sh": "1119d18e206ac234dbd49817940e23e6d88ca7bcfdf2c4ec0dc47d2ac694fa88",
  "scripts/automation/run-staging-firebase-deploy.cjs": "3a1e568fefd278760ae65ab62f98b998bbf53f63a766c18df5ed1138890d6ed3",
  "functions/src/auth.ts": "f3fd3c714cde833a8bc042074bdb1ae70516c465fbac5a5d04883132aab85e89"
};
const sources=new Map();
for(const [relative,hash] of Object.entries(pins)){
  const file=resolve(root,relative);
  assert.equal(realpathSync(file),file);
  const stat=lstatSync(file);
  assert(stat.isFile()&&stat.nlink===1);
  const body=readFileSync(file,'utf8');
  assert.equal(createHash('sha256').update(body).digest('hex'),hash,relative);
  sources.set(relative,body);
}
const previous='lip-knots-crew-staging';
const project='lip-knots-crew-practice-261216';
const configFile='config/automation/staging-safety.json';
const config=JSON.parse(sources.get(configFile));
assert.equal(config.projectId,previous);
assert.equal(config.repository,'Hanabo0930/Lip-Knots-Crew');
assert.equal(config.organizationId,'140605582413');
assert.equal(config.region,'asia-northeast1');
assert(config.allowedFunctions.includes('bootstrapSession'));
config.projectId=project;
config.allowedFunctions=['bootstrapSession'];
config.allowedSourceRefs=['main'];
config.confirmations={functionsDeploy:'DEPLOY_CREW_PRACTICE_261216'};
const guardFile='scripts/automation/validate-staging-scope.mjs';
const start='export function validatePlan(plan) {';
const guard=sources.get(guardFile).replace(start,start+`
  if(plan.mode!=="functions-deploy" || plan.sourceRef!=="main" ||
     plan.project!=="lip-knots-crew-practice-261216" || plan.projectNumber!=="2970298734" ||
     plan.region!=="asia-northeast1" || plan.functions!=="bootstrapSession" ||
     plan.confirmation!=="DEPLOY_CREW_PRACTICE_261216")throw Error("PRACTICE_REJECTED");`);
const runnerFile='scripts/automation/run-staging-firebase-deploy.cjs';
const runner=sources.get(runnerFile).replaceAll(previous,project)
  .replace('mode: "functions-deploy", project:', 'mode: "functions-deploy", projectNumber: process.env.LKC_PROJECT_NUMBER, project:')
  .replace('  assertNotificationDeliveryPaused(plan, source);',
    '  const {checkDirectory}=await import(pathToFileURL(path.join(__dirname,"practice-261216/settings.mjs")).href);\n  checkDirectory(source);\n  assertNotificationDeliveryPaused(plan, source);');
const shellFile='scripts/automation/deploy-staging-functions.sh';
const shell=sources.get(shellFile).replace(':-'+previous,':?').replace(':-asia-northeast1',':?').replace(':-main',':?')
  .replace('--project "$lkc_project"','--project "$lkc_project" --project-number "$LKC_PROJECT_NUMBER"');
assert(guard.includes('PRACTICE_REJECTED')&&runner.includes('checkDirectory(source);')&&runner.includes('projectNumber: process.env.LKC_PROJECT_NUMBER'));
assert(!runner.includes(previous)&&!shell.includes(previous)&&shell.includes('--project-number'));
for(const [file,text] of [[configFile,JSON.stringify(config,null,2)+'\n'],[guardFile,guard],[runnerFile,runner],[shellFile,shell]]){
  writeFileSync(resolve(root,file),text);
}
