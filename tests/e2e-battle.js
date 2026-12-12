/**
 * 跨设备联机对战 · 自动测试
 * 用两个完全隔离的 BrowserContext 模拟两台设备，通过公共 MQTT broker 通信。
 * 运行：node tests/e2e-battle.js [URL]
 * 默认 URL：http://localhost:8899/battle.html
 */
const { chromium } = require('/opt/homebrew/lib/node_modules/playwright');

const URL = process.argv[2] || 'http://localhost:8899/battle.html';
const PASS = [], FAIL = [];
function check(name, ok, detail){
  (ok?PASS:FAIL).push(name + (detail?' | '+detail:''));
  console.log((ok?'  ✅ ':'  ❌ ') + name + (detail?' — '+detail:''));
}
const sleep = ms => new Promise(r=>setTimeout(r,ms));
// 等两台设备都进入静止态（题目已切换完毕、无人待答），避免抓到中间态
async function waitStable(p1,p2){
  for(let i=0;i<30;i++){
    await sleep(300);
    try{
      const a=await p1.evaluate(()=>({a:ST.ans,qA:ST.qA&&ST.qA.id,qB:ST.qB&&ST.qB.id,ph:ST.phase}));
      const c=await p2.evaluate(()=>({a:ST.ans,qA:ST.qA&&ST.qA.id,qB:ST.qB&&ST.qB.id,ph:ST.phase}));
      if(a.ph==='playing'&&c.ph==='playing'&&a.qA&&a.qB&&a.qA===c.qA&&a.qB===c.qB
         && a.a.A===null&&a.a.B===null&&c.a.A===null&&c.a.B===null) return true;
    }catch(e){}
  }
  return false;
}

(async () => {
  const b = await chromium.launch({args:['--no-sandbox']});
  // 两个完全隔离的 context = 两台设备（不共享 localStorage / BroadcastChannel）
  const c1 = await b.newContext(), c2 = await b.newContext();
  const p1 = await c1.newPage(), p2 = await c2.newPage();
  const errs=[];
  [['设备1',p1],['设备2',p2]].forEach(([t,p])=>p.on('pageerror',e=>errs.push(t+':'+e.message)));

  console.log('\n=== 跨设备联机对战自动测试 ===\n目标: ' + URL + '\n');

  await p1.goto(URL, {waitUntil:'domcontentloaded'});
  await p2.goto(URL, {waitUntil:'domcontentloaded'});
  await sleep(600);

  check('MQTT 库加载', await p1.evaluate(()=>typeof mqtt!=='undefined'));
  check('词库就绪', (await p1.evaluate(()=>WORDS.length))>200);

  await p1.selectOption('#gradeSel','8');
  await p2.selectOption('#gradeSel','8');

  // --- 战斗逻辑单元测试（在页面内直接跑） ---
  console.log('\n[战斗规则]');
  const rules = await p1.evaluate(()=>{
    const out={};
    const orig=Math.random;
    // 连续攻击
    const Q={ans:0};ST={phase:'playing',qA:Q,qB:Q,ans:{A:null,B:null},A:newPlayer(),B:newPlayer(),log:'',winner:null,round:1,cd:0};
    Math.random=()=>0.1;
    const dmg=[];
    for(let i=0;i<3;i++){ST.ans={A:null,B:null};resolve('A',0,ST.qA);dmg.push(8+(ST.A.streak-1)*4);}
    out.streak=dmg;
    // 加盾打断连击
    Math.random=()=>0.9; ST.ans={A:null,B:null}; resolve('A',0,ST.qA);
    out.streakAfterShield=ST.A.streak;
    out.shield=ST.A.shield;
    // 答错扣盾
    Math.random=()=>0.1; ST.ans={A:null,B:null}; resolve('A',1,ST.qA);
    out.shieldAfterWrong=ST.A.shield;
    // 胜负
    ST.B.hp=3; ST.ans={A:null,B:null}; Math.random=()=>0.1; resolve('A',0,ST.qA);
    out.endPhase=ST.phase; out.winner=ST.winner;
    Math.random=orig;
    return out;
  });
  check('连续攻击递增加成', JSON.stringify(rules.streak)==='[8,12,16]', rules.streak.join('→'));
  check('加盾打断连击', rules.streakAfterShield===0);
  check('加盾生效', rules.shield>0, '护盾='+rules.shield);
  check('答错扣盾', rules.shieldAfterWrong<rules.shield);
  check('血量归零判胜负', rules.endPhase==='ended'&&rules.winner==='A');

  // --- 联机测试 ---
  console.log('\n[跨设备联机]');
  await p1.reload({waitUntil:'domcontentloaded'});
  await p2.reload({waitUntil:'domcontentloaded'});
  await sleep(600);
  await p1.selectOption('#gradeSel','8'); await p2.selectOption('#gradeSel','8');

  const room='E2E'+Math.floor(Math.random()*9000+1000);
  await p1.fill('#codeA',room); await p1.click('#btnCreate');
  await p1.waitForFunction(()=>started&&ST.phase==='waiting',null,{timeout:20000}).catch(()=>{});
  check('设备1 创建后直接进入房间', await p1.isVisible('#arena') && await p1.isVisible('#roomBar'),
        '房间号='+await p1.textContent('#arenaRoom'));

  await p2.fill('#codeB',room); await p2.click('#btnJoin');
  // 条件等待，别用固定 sleep
  await p1.waitForFunction(()=>ST.phase==='countdown',null,{timeout:20000}).catch(()=>{});
  check('双方就位后进入倒计时', await p1.evaluate(()=>ST.phase==='countdown'));
  check('倒计时从 3 开始', await p1.evaluate(()=>ST.cd<=3 && ST.cd>=1), 'cd='+await p1.evaluate(()=>ST.cd));
  await p1.waitForFunction(()=>ST.phase==='playing'&&!!ST.qA&&!!ST.qB,null,{timeout:15000}).catch(()=>{});
  await p2.waitForFunction(()=>ST.phase==='playing'&&!!ST.qA,null,{timeout:15000}).catch(()=>{});
  check('设备2 加入房间', (await p2.textContent('#statusB')).includes('等待房主'));
  check('双方进入对战区', await p1.isVisible('#arena') && await p2.isVisible('#arena'));

  const qa=await p1.evaluate(()=>ST.qA.text), qb=await p2.evaluate(()=>ST.qB.text);
  check('双方题目各自独立', !!qa && !!qb, 'A:'+qa+' / B:'+qb);
  const myQ=await p1.evaluate(()=>ST.qA.id), otherQ=await p2.evaluate(()=>ST.qA.id);
  check('同一方的题目两端一致', myQ===otherQ);

  // 设备1 答对
  // 设备1 答自己的题，答完立即换新题（不等设备2）
  const beforeA=await p1.evaluate(()=>ST.qA.id);
  await p1.evaluate(()=>{const b=document.querySelectorAll('#qA .opt')[ST.qA.ans];if(b)b.click();});
  await p1.waitForFunction(id=>ST.qA.id!==id,beforeA,{timeout:8000}).catch(()=>{});
  check('答完立即换新题（不等对手）', await p1.evaluate(id=>ST.qA.id!==id, beforeA));
  await p2.waitForFunction(()=>ST.A.right+ST.A.wrong>0,null,{timeout:8000}).catch(()=>{});
  const seenByP2=await p2.evaluate(()=>({r:ST.A.right,w:ST.A.wrong}));
  check('答题结果跨设备同步', seenByP2.r+seenByP2.w>0, JSON.stringify(seenByP2));

  // 设备2 答自己的题
  await p2.evaluate(()=>{const b=document.querySelectorAll('#qB .opt')[ST.qB.ans];if(b)b.click();});
  await p1.waitForFunction(()=>ST.B.right+ST.B.wrong>0,null,{timeout:8000}).catch(()=>{});
  const stable1=await waitStable(p1,p2);
  check('状态同步前双方静止', stable1);
  const s1=await p1.evaluate(()=>({hpA:ST.A.hp,hpB:ST.B.hp,shA:ST.A.shield,shB:ST.B.shield,rA:ST.A.right,wA:ST.A.wrong,rB:ST.B.right,wB:ST.B.wrong}));
  const s2=await p2.evaluate(()=>({hpA:ST.A.hp,hpB:ST.B.hp,shA:ST.A.shield,shB:ST.B.shield,rA:ST.A.right,wA:ST.A.wrong,rB:ST.B.right,wB:ST.B.wrong}));
  check('战斗状态双向同步', JSON.stringify(s1)===JSON.stringify(s2), JSON.stringify(s1));

  // 连续多回合：各自答自己的题，验证双方题目都持续换新
  let advancedA=0, advancedB=0;
  for(let i=0;i<4;i++){
    const bA=await p1.evaluate(()=>ST.qA.id);
    const bB=await p2.evaluate(()=>ST.qB.id);
    await p1.evaluate(()=>{const b=document.querySelectorAll('#qA .opt')[ST.qA.ans];if(b)b.click();});
    await p2.evaluate(()=>{const b=document.querySelectorAll('#qB .opt')[ST.qB.ans];if(b)b.click();});
    await p1.waitForFunction(id=>ST.qA.id!==id,bA,{timeout:8000}).catch(()=>{});
    await p2.waitForFunction(id=>ST.qB.id!==id,bB,{timeout:8000}).catch(()=>{});
    if(await p1.evaluate(id=>ST.qA.id!==id,bA)) advancedA++;
    if(await p2.evaluate(id=>ST.qB.id!==id,bB)) advancedB++;
  }
  check('多回合持续推进', advancedA>=3&&advancedB>=3, `A:${advancedA}/4 B:${advancedB}/4`);
  const tallies=await p1.evaluate(()=>({A:ST.A.right+ST.A.wrong,B:ST.B.right+ST.B.wrong}));
  check('双方各自都答了题', tallies.A>=3&&tallies.B>=3, JSON.stringify(tallies));
  // 等双方都静止（不再有 pending 答题）再比
  await waitStable(p1,p2);
  const f1=await p1.evaluate(()=>JSON.parse(JSON.stringify(ST)));
  const f2=await p2.evaluate(()=>JSON.parse(JSON.stringify(ST)));
  const diffs=Object.keys(f1).filter(k=>JSON.stringify(f1[k])!==JSON.stringify(f2[k]));
  if(diffs.length){ console.log('    差异字段:', diffs.join(',')); diffs.forEach(k=>console.log('      '+k+': p1='+JSON.stringify(f1[k])+' p2='+JSON.stringify(f2[k]))); }
  check('长局后状态仍一致', diffs.length===0);

  check('无 JS 报错', errs.length===0, errs.join('; '));

  console.log('\n=== 结果 ===');
  console.log('通过: '+PASS.length+' / '+(PASS.length+FAIL.length));
  if(FAIL.length){ console.log('失败项:\n - '+FAIL.join('\n - ')); }
  await b.close();
  process.exit(FAIL.length?1:0);
})().catch(e=>{ console.error('测试崩溃:',e); process.exit(2); });
