// 再送の判断に使う元のエラーは変えず、画面に出す案内だけを整える。
const checkResult = "結果を確認できません。もう一度操作する前に、一覧や履歴を確認してください。";
const technical = /[{}<>]|https?:|@|\b(?:firebase(?:error)?|internal|exception|error|token|undefined|stack|permission-denied|unauthenticated|unavailable|deadline-exceeded|network-request-failed|failed to fetch|auth\/|storage\/|functions\/|[A-Z]+_[A-Z_]+)\b|[A-Za-z0-9_-]{24,}/i;

export function userMessage(error:unknown, fallback=checkResult):string{
  const value=error as {code?:unknown;message?:unknown}|null;
  const text=typeof value?.message==="string"?value.message.trim():typeof error==="string"?error.trim():"";
  // 案件や提出の状況に応じた案内は、具体的な手順を残す。
  if(text.length<=350&&/[ぁ-んァ-ヶ一-龯]/u.test(text)&&!technical.test(text))return text;
  const code=String(value?.code||text).toLowerCase().split("/").pop();
  switch(code){
    case "unauthenticated": case "user-token-expired": case "invalid-user-token":
      return "ログインが必要です。もう一度ログインしてください。";
    case "permission-denied": case "unauthorized": case "unauthorized-domain":
      return "この操作はできません。ログインしたアカウントを確認してください。";
    case "popup-blocked":
      return "ログイン画面を開けません。このサイトのポップアップを許可してください。";
    case "invalid-email":
      return "メールアドレスを確認してください。";
    case "not-found": case "object-not-found":
      return "見つかりませんでした。一覧を更新してください。";
    case "aborted": case "already-exists":
      return "変更が済んでいるかもしれません。もう一度操作する前に、一覧を更新してください。";
    case "resource-exhausted": case "too-many-requests":
      return "一時的に混み合っています。少し待って、再度操作する前に結果を確認してください。";
    case "deadline-exceeded": case "unavailable": case "network-request-failed": case "retry-limit-exceeded":
      return "通信の結果を確認できません。電波のよい場所で、再送する前に一覧や履歴を確認してください。";
    case "invalid-argument":
      return "入力した内容や選んだ項目を確認してください。";
  }
  return fallback;
}
