type Props={hasMore?:boolean;onMore?:()=>void;query:string;onQuery:(value:string)=>void;total:number;busy:boolean;configured:boolean;message:string;onReload:()=>void;onSearch:()=>void};
export default function AdminStaffToolbar({hasMore,onMore,query,onQuery,total,busy,configured,message,onReload,onSearch}:Props){return <>
  <div className="toolbar staff-search"><input type="search" aria-label="スタッフを検索" value={query} onKeyDown={event=>{if(event.key==="Enter"&&!event.nativeEvent.isComposing)onSearch();}} onChange={event=>onQuery(event.target.value)} placeholder="スタッフ名・メール・最寄り駅・エリアを検索"/><button onClick={onSearch}>スタッフ検索</button><button className="ghost" onClick={onReload} disabled={busy||!configured} aria-busy={busy}>{busy?"読込中…":"名簿を再読込"}</button></div>
  {hasMore&&<button className="ghost" onClick={onMore} disabled={busy||!configured} aria-busy={busy}>未読込のスタッフを取得（100名ずつ）</button>}
  <h2 className="directory-title">スタッフ一覧</h2><p className="muted staff-help">名前と地域をスペースで区切って検索できます。</p>
  <p className="staff-result" role="status">{message||("読み込んだ名簿から "+total+"名が該当")}</p>
</>;}
