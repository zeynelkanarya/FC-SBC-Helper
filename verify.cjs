const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
process.chdir(__dirname+'/fc-sbc-helper');
const m=JSON.parse(fs.readFileSync('manifest.json'));
assert.match(m.version,/^\d+\.\d+\.\d+$/);
assert.equal(m.manifest_version,3);
const required=[...Object.values(m.icons),m.action.default_popup,m.background.service_worker,...m.content_scripts.flatMap(x=>[...x.js,...(x.css||[])])];
for(const f of fs.readdirSync('.')){
 assert(fs.lstatSync(f).isFile()&&/^(manifest\.json|[\w-]+\.(js|html|css)|icon\d+\.png)$/.test(f),f);
 if(!/\.(js|html)$/.test(f))continue;
 const s=fs.readFileSync(f,'utf8');
 if(f.endsWith('.js'))new vm.Script(s,{filename:f});
 for(const match of s.matchAll(/['"]([\w-]+\.(?:js|css))['"]/g))required.push(match[1]);
}
for(const f of required)assert(fs.existsSync(f),f);
console.log(m.version);
