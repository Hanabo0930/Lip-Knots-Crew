import {reviewReading,type ReportReading} from "./report-reading";
import {useMemo,useState} from "react";
import type {Job} from "./App";
import {collectionRows,tokyoDay,weekOf} from "./weekly-collection";
import {buildJobSearchIndex} from "./job-search";

type Props={jobs:Job[];readings?:ReadonlyMap<string,ReportReading>;busy:boolean;ready:boolean;open:(job:Job,type:"report"|"sales_floor")=>void};
export function WeeklyCollection({jobs,busy,ready,open,readings}:Props){
  const today=tokyoDay();
  const [anchor,setAnchor]=useState(()=>weekOf(today,-1).start);
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState("all");
  const [limit,setLimit]=useState(20);
  const range=weekOf(anchor);
  const {rows:base,undated}=useMemo(()=>collectionRows(jobs,weekOf(anchor),today),[jobs,anchor,today]);
  const rows=useMemo(()=>base.map(row=>{
    const issues=row.hold?[]:reviewReading(row.job,readings?.get(row.job.id))?.filter(item=>item.result!=="一致")??[];
    return {...row,issues,attention:row.attention||issues.length>0};
  }).sort((a,b)=>Number(b.attention)-Number(a.attention)),[base,readings]);
  const terms=query.normalize("NFKC").toLocaleLowerCase("ja-JP").trim().split(/\s+/u);
  const index=useMemo(()=>buildJobSearchIndex(rows.map(row=>row.job)),[rows]);
  const found=rows.filter((_,i)=>terms.every(word=>index[i].text.includes(word)));
  const check=found.filter(row=>row.attention).length;
  const shown=found.filter(row=>filter==="all"||row.attention===(filter==="check"));
  function switchWeek(step:number){
    setAnchor(weekOf(step===0?today:anchor,step).start);setLimit(20);
  }
  return <section className="collection panel" aria-label="週ごとの提出状況">
    <div className="week-bar"><div className="week-controls">
      <button type="button" onClick={()=>switchWeek(-1)}>‹ 前の週</button>
      <strong>{range.start.replaceAll("-","/")} 〜 {range.end.slice(5).replace("-","/")}</strong>
      <button type="button" disabled={range.end>=today} onClick={()=>switchWeek(1)}>次の週 ›</button>
      <button type="button" onClick={()=>switchWeek(0)}>今週</button>
    </div>
    <label className="collection-search">スタッフ・店舗・日付で探す
      <input type="search" value={query} onChange={e=>{setQuery(e.target.value);setLimit(20);}} placeholder="例　花野　12/13"/>
    </label></div>
    <div className="collection-filters" role="group" aria-label="提出状況で絞り込む">
      {([["all","対象",found.length],["check","要確認",check],["done","提出済み",found.length-check]] as const)
        .map(([key,label,count])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>{setFilter(key);setLimit(20);}}>{label} <b>{count}件</b></button>)}
    </div>
    <p role="status">{ready?"今日までの担当決定分":"読込済みの一部のみ"}　{Math.min(limit,shown.length)} / {shown.length} 件
      {undated>0&&"　勤務日を確認できない案件が一覧外に"+undated+"件あります"}</p>
    <ul className="collection-list">
      {shown.slice(0,limit).map(({job,day,document,picture,hold,issues})=><li key={job.id}>
        <div><strong>{job.assignedStaffName||"担当名を確認"}</strong>
          <span>{day.slice(5).replace("-","/")}　{job.storeName}</span>
          <small>{job.makerName}{hold?"　担当・元のシフトを確認":""}</small>
          {issues.length>0&&<strong className="reading-warning">報告書　{issues.map(item=>item.field+" "+item.result).join(" ／ ")}</strong>}</div>
        {([["report","報告書",document],["sales_floor","売場写真",picture]] as const).map(([type,label,state])=>
          <button key={type} type="button" disabled={busy||hold||!ready}
            aria-label={[day,job.assignedStaffName,job.storeName,label,state,"履歴を開く"].join(" ")}
            data-ok={state==="提出済み"||state==="先方へ提出"} onClick={()=>open(job,type)}>
            <span>{label}</span><strong>{state}</strong><span aria-hidden="true">›</span>
          </button>)}
      </li>)}
    </ul>
    {ready&&!shown.length&&<p>条件に合う案件はありません。週や絞り込みを変えてください。</p>}
    {shown.length>limit&&<button type="button" onClick={()=>setLimit(limit+20)}>続きを表示（残り{shown.length-limit}件）</button>}
    <p>「未確認」には保存中のものも含みます。報告書か売場写真を押すと履歴を確認できます。ここから催促は送られません。</p>
  </section>;
}
