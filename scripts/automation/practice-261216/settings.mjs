import fs from 'node:fs';
import path from 'node:path';

const project = 'lip-knots-crew-practice-261216';
export function checkSettings(text) {
  const required = {APP_ENVIRONMENT:'staging', EXPECTED_FIREBASE_PROJECT_ID:project,
    DEFAULT_COMPANY_ID:project, LKC_NOTIFICATION_DELIVERY_MODE:'paused',
    LKC_SHEET_WRITE_MODE:'paused', LKC_SUBMISSION_TRANSFER_MODE:'paused',
    STAFF_APP_URL:'https://' + project + '.web.app',
    ADMIN_APP_URL:'https://lkc-practice-admin-261216.web.app'};
  const found = new Set();
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('#')) continue;
    const match = /^([A-Z][A-Z_0-9]*)=([^\s"'\x60\\#]+)$/.exec(line);
    if (!match || found.has(match[1])) throw Error('PRACTICE_SETTING_FORMAT');
    const [, key, value] = match;
    if (Object.hasOwn(required,key) && required[key] !== value) throw Error('PRACTICE_SETTING_MISMATCH');
    found.add(key);
  }
  if (!Object.keys(required).every(key => found.has(key))) throw Error('PRACTICE_SETTING_MISSING');
}
export function checkDirectory(root) {
  const folder = path.join(root,'functions');
  const filename = '.env.' + project;
  const files = fs.readdirSync(folder,{withFileTypes:true}).filter(f => /^\.env(?:\.|$)/i.test(f.name));
  if (fs.lstatSync(folder).isSymbolicLink() || files.length !== 1 || files[0].name !== filename || !files[0].isFile())
    throw Error('PRACTICE_SETTING_SOURCE');
  checkSettings(fs.readFileSync(path.join(folder,filename),'utf8'));
}
