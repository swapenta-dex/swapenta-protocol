/**
 * Integration test — finality tracking survives an RPC outage and recovers.
 *
 * This is NOT part of `npm test`: it needs a browser, a served build, and an anvil fork,
 * because it exercises the live useTx finality poll end to end against a real chain.
 *
 * How to run (from the repo root):
 *   1. npm run build                         # produces web/out
 *   2. node <serve web/out on :18614>        # any static server for web/out
 *   3. anvil --fork-url https://rpc.testnet.qms.finance --port 18714 \
 *        --chain-id 19480 --block-time 2 --slots-in-an-epoch 1 --silent
 *   4. node test/integration/finality-outage.mjs
 *
 * It connects a mocked MetaMask to an impersonated account, makes a 0.1 QMS swap, then
 * cuts the QMS RPC during the finality poll and asserts the panel stays "Waiting"
 * (never Final, never failed), keeps polling, shows no bogus backup block number, and
 * reaches "Final" once the RPC is restored. Prints PASS/FAIL lines; saves screenshots.
 */

import { createRequire } from "node:module";
const { chromium } = createRequire("/home/claude/.npm-global/lib/node_modules/")("playwright");
const A="http://127.0.0.1:18714",S="http://127.0.0.1:18614";
const post=async b=>(await fetch(A,{method:"POST",headers:{"content-type":"application/json"},body:b})).text();
const rpc=async(m,p=[])=>{const r=JSON.parse(await post(JSON.stringify({jsonrpc:"2.0",id:1,method:m,params:p})));if(r.error)throw new Error(r.error.message);return r.result};
const hx=n=>"0x"+n.toString(16);const Q=10n**18n;
const b=await chromium.launch({executablePath:"/usr/bin/google-chrome",args:["--no-sandbox"]});
const ctx=await b.newContext({viewport:{width:430,height:960},deviceScaleFactor:2,isMobile:true,hasTouch:true,timezoneId:"Asia/Baghdad"});
const H={"access-control-allow-origin":"*","access-control-allow-headers":"*","content-type":"application/json"};
let rpcDown=false, rpcCalls=0;
await ctx.route("https://rpc.testnet.qms.finance/**",async r=>{
  if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers:H});
  rpcCalls++;
  if(rpcDown)return r.abort("connectionfailed"); // simulate the network being unreachable
  return r.fulfill({status:200,headers:H,body:await post(r.request().postData())});
});
await ctx.route("https://testnet.qmsscan.io/api**",async r=>r.fulfill({status:200,headers:H,body:JSON.stringify({message:"OK",result:[]})}));
await ctx.route(/coingecko|coinbase/,r=>r.abort());
const D="0xd8b41919BF354193AB6FFD39f5fFc327510d308A";await rpc("anvil_impersonateAccount",[D]);await rpc("anvil_setBalance",[D,hx(20n*Q)]);let linked=false;
await ctx.exposeFunction("__w",async(m,p)=>{try{if(m==="eth_requestAccounts"){linked=true;return{r:[D]}}if(m==="eth_accounts")return{r:linked?[D]:[]};if(m==="eth_chainId")return{r:"0x4c18"};if(m==="wallet_requestPermissions"&&(linked=true))return{r:[{parentCapability:"eth_accounts",caveats:[]}]};if(m==="wallet_getPermissions")return{r:[]};return{r:await rpc(m,p)}}catch(e){return{e:{code:-1,message:e.message}}}});
await ctx.addInitScript(()=>{const prov={isMetaMask:true,on(){},removeListener(){},request:async({method,params})=>{const x=await window.__w(method,params);if(x.e)throw Object.assign(new Error(x.e.message),{code:x.e.code});return x.r}};window.ethereum=prov;const an=()=>window.dispatchEvent(new CustomEvent("eip6963:announceProvider",{detail:Object.freeze({info:{uuid:"1",name:"MetaMask",icon:"data:,",rdns:"io.metamask"},provider:prov})}));window.addEventListener("eip6963:requestProvider",an);an()});
const pg=await ctx.newPage();const errs=[];pg.on("pageerror",e=>errs.push(e.message));
const panel=async()=>(await pg.locator(".tx").textContent().catch(()=>"")).replace(/\s+/g," ");
const ok=(n,p,d="")=>console.log([p?"PASS":"FAIL",n,d].join(" | "));

await pg.goto(S+"/swap");await pg.waitForTimeout(1500);await pg.locator("main button:has-text('Connect wallet')").click();await pg.click("dialog >> text=MetaMask");await pg.waitForSelector(".account:has-text('0x')",{timeout:15000});
await pg.getByLabel("You pay",{exact:true}).waitFor({timeout:20000});await pg.waitForTimeout(2500);
await pg.getByLabel("You pay",{exact:true}).fill("0.1");await pg.waitForTimeout(4000);
for(const c of await pg.locator("input[type=checkbox]").all())await c.check().catch(()=>{});
await pg.waitForTimeout(400);
await pg.locator("main button").filter({hasText:/^Swap$|^Swapping$/}).first().click();

// wait until the tx is Executed and block data is shown (past the point finality polling begins)
await pg.waitForFunction(()=>{const t=document.querySelector(".tx");return t && /Included in/.test(t.textContent) && !/Final\. The network will not roll/.test(t.textContent);},null,{timeout:60000});
ok("Reached Executed with block data before outage", /Included in/.test(await panel()));

// --- cut the RPC during finality polling ---
rpcDown=true;
const callsAtCut=rpcCalls;
await pg.waitForTimeout(13000); // several poll rounds pass with no RPC
const during=await panel();
await pg.locator(".tx").screenshot({path:"/tmp/outage-during.png"});
ok("During outage: not marked Final", !/Final\. The network will not roll/.test(during), during.slice(0,70));
ok("During outage: not marked failed/error", !/rejected|not answering|went wrong|expired/i.test(during) && !(await pg.locator(".tx[data-failed]").count()), during.slice(0,70));
ok("During outage: still polling (RPC was actually called and refused)", rpcCalls>callsAtCut, `calls +${rpcCalls-callsAtCut}`);
ok("During outage: Latest block never shows a bogus backup value like #0", !/Latest block\s*#0\b/.test(during.replace(/\s+/g," ")) && !/#0\b/.test(during), during.replace(/\s+/g," ").slice(0,120));

// --- restore the RPC and expect recovery to Final ---
rpcDown=false;
let reachedFinal=false;
for(let i=0;i<40;i++){if(/Final\. The network will not roll/.test(await panel())){reachedFinal=true;break;}await pg.waitForTimeout(800);}
await pg.locator(".tx").screenshot({path:"/tmp/outage-recovered.png"});
ok("After recovery: reaches Final", reachedFinal, (await panel()).slice(0,70));
const nums=(t)=>{const g=(re)=>{const m=t.replace(/\s+/g," ").match(re);return m?Number(m[1].replace(/,/g,"")):null};return{incl:g(/Included in#([\d,]+)/),latest:g(/Latest block#([\d,]+)/),final:g(/Final block#([\d,]+)/)};};
const fin=nums(await panel());console.log("final panel nums:",JSON.stringify(fin));
ok("Final panel: finalized not above latest", fin.latest!==null&&fin.final!==null&&fin.final<=fin.latest, `final ${fin.final} <= latest ${fin.latest}`);
ok("Final panel: latest not below inclusion", fin.latest!==null&&fin.incl!==null&&fin.latest>=fin.incl, `latest ${fin.latest} >= incl ${fin.incl}`);
console.log("errors", [...new Set(errs)]);
await b.close();
