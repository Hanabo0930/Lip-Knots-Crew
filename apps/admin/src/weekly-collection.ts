import type {Job} from "./App";
import {isCancelledJob} from "./job-search";

const dayMs=86_400_000;
const iso=(ms:number)=>new Date(ms).toISOString().slice(0,10);
export function tokyoDay(now=Date.now()){return iso(now+9*3_600_000);}
export function weekOf(day:string,offset=0){
  const time=Date.parse(day+"T00:00:00Z");
  const monday=time+(offset*7-(new Date(time).getUTCDay()+6)%7)*dayMs;
  return {start:iso(monday),end:iso(monday+6*dayMs)};
}
export function workDay(job:Job){
  const raw=String(job.dateKey||job.workDate||"");
  const match=/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(raw);
  if(!match)return "";
  const key=[match[1],match[2].padStart(2,"0"),match[3].padStart(2,"0")].join("-");
  const time=Date.parse(key+"T00:00:00Z");
  return Number.isFinite(time)&&iso(time)===key?key:"";
}
export function collectionRows(jobs:Job[],range:ReturnType<typeof weekOf>,today:string){
  const assigned=jobs.filter(job=>job.status==="assigned"&&!isCancelledJob(job));
  const dated=assigned.map(job=>({job,day:workDay(job)}));
  const rows=dated.filter(({day})=>day>=range.start&&day<=range.end&&day<=today)
    .map(({job,day})=>{
      const report=job.submissionStatus?.report,photo=job.submissionStatus?.salesFloor;
      const hold=job.mailTargetHold!=null||!job.assignedStaffId||job.sourceMissing||job.applicationUnconfirmed||job.assignmentUnresolved||
        job.mailIntakeReviewRequired||Boolean(job.mailIntake&&(job.pendingSourceWrite||job.adminEditSheetWrite?.pending));
      const document=hold?"要照合":report?.completed!==true?"未確認":report.deadlineReviewRequired?"期限確認":"提出済み";
      const picture=hold?"要照合":photo?.lipKnotsSubmitted===true?"提出済み":photo?.clientSubmitted===true?"先方へ提出":
        photo?.completed===true?"提出済み":"未確認";
      const attention=!!hold||document!=="提出済み"||picture==="未確認";
      return {job,day,document,picture,attention,hold:!!hold};
    }).sort((a,b)=>Number(b.attention)-Number(a.attention)||a.day.localeCompare(b.day)||a.job.storeName.localeCompare(b.job.storeName,"ja"));
  return {rows,undated:dated.filter(row=>!row.day).length};
}
