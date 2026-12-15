import type {Job} from "./App";
import {workDay} from "./weekly-collection";

export type ReportReading={
  jobId:string; staffId:string; revision:number; completedAtMs:number; lines:string[];
};
function compact(value:string){return value.normalize("NFKC").replace(/[\s　]+/gu,"");}
function readDay(raw:string){
  const m=/^(\d{4})(?:年|[./-])(\d{1,2})(?:月|[./-])(\d{1,2})日?$/.exec(raw);
  if(!m)return "";
  const key=[m[1],m[2].padStart(2,"0"),m[3].padStart(2,"0")].join("-");
  const ms=Date.parse(key+"T00:00:00Z");
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===key?key:"";
}
export function reviewReading(job:Job,reading?:ReportReading){
  const report=job.submissionStatus?.report;
  const at=report?.latestCompletedAt;
  if(!reading||!report?.completed||!at||typeof at.toMillis!=="function"||reading.completedAtMs!==at.toMillis()||
    !Number.isSafeInteger(reading.completedAtMs)||!job.assignedStaffId||job.id!==reading.jobId||
    !Number.isSafeInteger(job.revision)||job.revision!==reading.revision||job.assignedStaffId!==reading.staffId||
    !Array.isArray(reading.lines)||!reading.lines.every(line=>typeof line==="string"))return null;
  const lines=reading.lines.map(compact);
  return ([
    ["勤務日",/^(?:勤務日|実施日)[:：]?(.*)$/,workDay(job)],
    ["店舗",/^(?:店舗名|店名|店舗)[:：]?(.*)$/,job.storeName],
    ["スタッフ名",/^(?:スタッフ名|担当者名|氏名)[:：]?(.*)$/,job.assignedStaffName||""]
  ] as const).map(([field,pattern,expected])=>{
    const hits=lines.map(line=>line.match(pattern)).filter((hit):hit is RegExpMatchArray=>!!hit);
    const raw=hits.length===1?hits[0][1]:"";
    const value=field==="勤務日"?readDay(raw):raw;
    const result=!expected?"シフトを確認":!value||/[?□�]/u.test(value)?"読取不可":compact(expected)===value?"一致":"不一致";
    return {field,result};
  });
}
