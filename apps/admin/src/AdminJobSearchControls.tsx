import {ADMIN_JOB_PAGE_SIZE,type JobListFilter} from "./job-search";
export default function AdminJobSearchControls({incomplete=false,queryText,jobListFilter,total,count,page,onQuery,onFilter,onClear}:{incomplete?:boolean;queryText:string;jobListFilter:JobListFilter;total:number;count:number;page:number;onQuery:(value:string)=>void;onFilter:(value:JobListFilter)=>void;onClear:()=>void}){return <>
        <div className="toolbar">
          <input type="search" value={queryText} aria-label="案件を検索" onChange={(event) => {onQuery(event.target.value);}} placeholder="スタッフ名・店舗・メーカー・クライアントを検索" />
          <select aria-label="案件の絞り込み" value={jobListFilter} onChange={event=>{onFilter(event.target.value as JobListFilter);}}>
            <option value="all">通常の案件</option><option value="monthly-transferred">月別へ転記済み（履歴）</option><option value="unassigned">担当が未定</option><option value="precontact">事前連絡待ち</option><option value="assigned">担当確定</option><option value="cancelled">取消履歴</option><option value="report-completed">報告書：完了記録あり</option><option value="report-unconfirmed">報告書：完了未確認</option>
          </select>
          <button className="ghost" onClick={()=>{onClear();}}>すべての条件を外す</button>
        </div>
        <details className="search-help"><summary>検索の使い方</summary><p>日付・店舗・スタッフ名・メーカー・取引先を、スペースで区切って探せます。読み込み中は、表示済みの案件だけが対象です。月別シフトに反映・確認済みの案件や取り消した案件は、履歴を選ぶと表示されます。案件リストの原行は保持します。「完了未確認」には未提出・保存中・記録不足が含まれます。再提出は提出物の画面で確認してください。</p></details>
        {(!incomplete||count>0)&&<p className="job-search-summary" id="job-search-results" tabIndex={-1} role="status">読込済み{total}件のうち{count}件。{count?`${page*ADMIN_JOB_PAGE_SIZE+1}〜${Math.min((page+1)*ADMIN_JOB_PAGE_SIZE,count)}件を表示`:"該当する案件はありません"}。</p>}
</>;}

