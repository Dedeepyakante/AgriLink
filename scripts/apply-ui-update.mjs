import { readFileSync, writeFileSync, existsSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const app=path.join(root,'public/app.js'),css=path.join(root,'public/style.css');
if(!existsSync(app)||!existsSync(css))throw Error('Copy this scripts folder into your running AgriLink project, alongside public and package.json, then retry.');
let js=readFileSync(app,'utf8'),style=readFileSync(css,'utf8');
if(js.includes('AGRILINK_UI_OCT02')){console.log('Stock units and password visibility update is already installed.');process.exit(0)}
const old="function input(label,name,type='text',value='',attrs=''){return `<label>${t(label)}<input name=\"${name}\" type=\"${type}\" value=\"${esc(value)}\" ${attrs}></label>`}";
if(!js.includes(old))throw Error('This app version uses a different input helper. No files changed. Send this message for a compatible update.');
const replacement=`function input(label,name,type='text',value='',attrs=''){
 const field='<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'>';
 const labelText=name==='stock'?t('stock')+' (kg)':t(label);
 return '<label>'+labelText+(type==='password'?'<span class="ag-password-field">'+field+'<button type="button" class="ag-password-toggle" aria-label="Show password" aria-pressed="false" title="Show password">'+icon('eye')+'</button></span>':field)+'</label>';
}`;
js=js.replace(old,replacement);
js+=`\n// AGRILINK_UI_OCT02: visibility is local to each password input; never submit or log its value.
document.addEventListener('click',function(event){
 const button=event.target.closest('.ag-password-toggle');if(!button)return;
 event.preventDefault();const input=button.parentElement.querySelector('input');
 const show=input.type==='password';input.type=show?'text':'password';
 button.setAttribute('aria-pressed',String(show));button.setAttribute('aria-label',show?'Hide password':'Show password');button.title=show?'Hide password':'Show password';
 button.innerHTML=icon('eye')+(show?'<span class="ag-eye-slash" aria-hidden="true"></span>':'');
});\n`;
style+=`\n/* AGRILINK_UI_OCT02 */
.ag-password-field{display:block;position:relative;width:100%}
.ag-password-field input{width:100%;padding-right:3.4rem;box-sizing:border-box}
.ag-password-toggle{position:absolute;right:4px;top:50%;transform:translateY(-50%);display:flex;align-items:center;justify-content:center;width:44px;height:44px;min-width:44px;margin:0;padding:0;border:0;background:transparent;color:#174634;cursor:pointer}
.ag-password-toggle:focus-visible{outline:2px solid #174634;outline-offset:-3px;border-radius:6px}
.ag-eye-slash{position:absolute;width:25px;height:2px;background:currentColor;transform:rotate(-45deg)}\n`;
const stamp=Date.now();copyFileSync(app,app+'.before-ui-'+stamp);copyFileSync(css,css+'.before-ui-'+stamp);
writeFileSync(app,js);writeFileSync(css,style);
console.log('Updated stock labels to include (kg), and added password visibility buttons. Backups created. Restart the server and hard-refresh localhost.');
