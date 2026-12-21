import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const cfg={};for(const line of readFileSync('.dev.vars','utf8').split(/\r?\n/)){const m=line.match(/^([A-Z_]+)=(.*)$/);if(m)cfg[m[1]]=m[2].trim().replace(/^(["'])(.*)\1$/,'$2')}
console.log('CAPTCHA site key:',cfg.TURNSTILE_SITE_KEY?'present':'MISSING');
console.log('CAPTCHA secret key:',cfg.TURNSTILE_SECRET_KEY?'present':'MISSING');
console.log('Admin email allowlist:',cfg.ADMIN_EMAILS?'present':'MISSING');
try{const r=await fetch(cfg.SUPABASE_URL+'/auth/v1/settings',{headers:{apikey:cfg.SUPABASE_PUBLISHABLE_KEY},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Provider settings request failed: '+r.status);const d=await r.json();console.log('Email provider:',d.external?.email?'enabled':'DISABLED');console.log('Google provider:',d.external?.google?'enabled':'DISABLED');console.log('Email confirmation:',d.mailer_autoconfirm?'OFF — enable confirmation':'required');console.log('This check does not send email or prove SMTP/Google/CAPTCHA success. Complete a real sign-in to verify those services.')}catch(e){console.error(e.message);process.exitCode=1}
