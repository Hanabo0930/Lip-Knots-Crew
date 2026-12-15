// 画面向けの案内だけを返す。例外そのものは再送判定などで使う。
export function userMessage(error:unknown, fallback="結果を確認できません。もう一度操作する前に、一覧や履歴で反映されているか確認してください。"):string{
  const value=error as {code?:unknown;message?:unknown}|null;
  const text=typeof value?.message==="string"?value.message.trim():typeof error==="string"?error.trim():"";
  const code=String(value?.code??"").toLowerCase().split("/").pop();
  if(/[ぁ-んァ-ヶ一-龯]/u.test(text)&&text.length<=350&&!/[{}<>]|https?:|@|\b(?:firebase|internal|exception|error|token|undefined|stack|permission-denied)\b|[A-Za-z0-9_-]{24,}/i.test(text))return text;
  switch(code){
    case "unauthenticated": case "user-token-expired": case "invalid-user-token":
      return "ログインの有効期限が切れています。もう一度ログインしてください。";
    case "permission-denied": case "unauthorized": case "unauthorized-domain":
      return "この操作はできません。ログイン中のアカウントを確認し、管理者にお知らせください。";
    case "not-found": case "object-not-found":
      return "対象が見つかりません。一覧を更新して確認してください。";
    case "aborted": case "already-exists":
      return "すでに変更されている可能性があります。一覧を更新して結果を確認してください。";
    case "resource-exhausted": case "too-many-requests":
      return "ただいま混み合っています。少し待って、同じ操作をする前に結果を確認してください。";
    case "deadline-exceeded": case "unavailable": case "network-request-failed": case "retry-limit-exceeded":
      return "通信が途切れた可能性があります。電波のよい場所で、再送する前に一覧や履歴を確認してください。";
    case "invalid-argument":
      return "入力内容を確認してください。日付や選んだ項目に間違いがないかご確認ください。";
  }
  return fallback;
}
