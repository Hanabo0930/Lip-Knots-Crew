// 認証とクラウド接続の前に、変換した実ファイルの範囲、内容、入口を固定する。
// 新しい空の場所にだけ出力する。ファイルの選択には利用者入力を使わない。
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
const approved=[
 '3cb632507ac632280cc623eddc1147ffa34895f64c14922466614ac27f0cc6c6',
 '85d312e1f2847823f11f8190ce7aade72e2bc7badd743a1e1def854925bbeba3',
 'b267bfd6363c63c73bf75c26d127af1359510a71ff9659963349a44189973d2e'
];
const sizes=[59,72,28];
function safeRead(dir,key){
 assert.match(key,/^(package(?:-lock)?\.json|lib\/[\w\/.-]+\.js|src\/[\w\/.-]+\.cjs)$/);
 assert(!key.includes('..'));
 let p=path.resolve(dir);
 assert.equal(fs.realpathSync(p),p);
 for (const piece of key.split('/')) {
  p=path.join(p,piece);
  assert(!fs.lstatSync(p).isSymbolicLink());
 }
 assert(fs.statSync(p).isFile());
 return fs.readFileSync(p,'utf8').replaceAll('\r\n','\n');
}
function bind(group,files){
 assert([1,2,3].includes(group));
 const keys=Object.keys(files).sort();
 assert.equal(keys.length,sizes[group-1],'COUNT');
 const pin=sha(JSON.stringify(Object.fromEntries(keys.map(k=>[k,sha(files[k])]))));
 assert.equal(pin,approved[group-1],'PACKAGE');
 return pin;
}
export function inspect(group,dir){
 const material={};
 for(const item of fs.readdirSync(dir,{recursive:true})){
  const p=path.join(dir,item);
  assert(!fs.lstatSync(p).isSymbolicLink());
  if(fs.statSync(p).isDirectory())continue;
  const key=item.split(path.sep).join('/');
  material[key]=safeRead(dir,key);
 }
 return bind(group,material);
}
export function assemble(group,root,compiled,dest,ts){
 assert([1,2,3].includes(group));
 assert(!fs.existsSync(dest),'EXISTS');
 const files=Object.create(null);
 const pkg=JSON.parse(safeRead(root,'package.json'));
 assert.equal(pkg.main,'lib/index.js');
 assert.equal(pkg.engines.node,'22');
 delete pkg.scripts;
 files['package.json']=JSON.stringify(pkg,null,2)+'\n';
 files['package-lock.json']=safeRead(root,'package-lock.json');
 assert.deepEqual(JSON.parse(files['package-lock.json']).packages[''].dependencies,pkg.dependencies);
 function collect(key){
  if(Object.hasOwn(files,key))return;
  const src=key.startsWith('lib/')?safeRead(path.dirname(compiled),key):safeRead(root,key);
  files[key]=src;
  const sf=ts.createSourceFile(key,src,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  assert.equal(sf.parseDiagnostics.length,0);
  function walk(node){
   if(ts.isCallExpression(node)&&node.expression.getText(sf)==='require'){
    assert.equal(node.arguments.length,1);
    const arg=node.arguments[0];assert(ts.isStringLiteral(arg));
    if(arg.text.startsWith('.')){
     let k=path.posix.join(path.posix.dirname(key),arg.text);
     if(!/\.(js|cjs)$/.test(k))k+='.js';
     assert(k.startsWith('lib/')||k.startsWith('src/'));
     collect(k);
    }
   }
   ts.forEachChild(node,walk);
  }
  walk(sf);
 }
 assert.equal(path.basename(compiled),'lib');
 assert.equal(fs.realpathSync(compiled),path.resolve(compiled));
 collect('lib/index.js');
 const pin=bind(group,files);
 fs.mkdirSync(dest);
 assert.equal(fs.realpathSync(dest),path.resolve(dest));
 for(const [k,data] of Object.entries(files)){
  const file=path.join(dest,k);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,data,{flag:'wx'});
 }
 assert.equal(inspect(group,dest),pin);
 return {group,files:Object.keys(files).length,pin,uploaded:false};
}
