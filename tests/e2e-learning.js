/**
 * 学习效果自动测试：间隔复习 / 错题重练 / 即时讲解 / 自适应出题
 * 运行：node tests/e2e-learning.js [URL]
 */
const { chromium } = require('/opt/homebrew/lib/node_modules/playwright');
const URL = process.argv[2] || 'http://localhost:8899/index.html';
const PASS=[], FAIL=[];
function check(n,ok,d){ (ok?PASS:FAIL).push(n+(d?' | '+d:'')); console.log((ok?'  ✅ ':'  ❌ ')+n+(d?' — '+d:'')); }
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const b=await chromium.launch({args:['--no-sandbox']});
  const p=await b.newPage({viewport:{width:900,height:1000}});
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL,{waitUntil:'domcontentloaded'}); await sleep(500);
  console.log('\n=== 学习效果自动测试 ===\n'+URL+'\n');

  // 1. 即时讲解
  console.log('[即时讲解]');
  await p.evaluate(()=>{ S={grade:8,xp:0,wrong:[],known:{},famSeen:{},stats:{}}; save(); showView('quiz'); });
  await sleep(300);
  await p.evaluate(()=>{
    const Q=qList[qIdx];
    const bs=[...document.querySelectorAll('#quizBox .opt')];
    const i=bs.findIndex(b=>b.textContent===Q.ans);
    if(i>=0) bs[i].click();
  });
  await sleep(200);
  const ex=await p.evaluate(()=>({show:document.getElementById('qExplain').style.display,txt:document.getElementById('qExplain').textContent}));
  check('答题后立即显示讲解', ex.show==='block' && ex.txt.includes('为什么'), ex.txt.slice(0,60));

  // 2. 间隔复习：答对后 due 按 1 天递增
  console.log('\n[间隔复习]');
  const sched=await p.evaluate(()=>{
    S={grade:8,xp:0,wrong:[],known:{},famSeen:{},stats:{}}; save();
    const w='respect';
    const out=[];
    for(let i=0;i<3;i++){
      recordAnswer(w,true);
      const t=stat(w);
      out.push({lvl:t.lvl, days:Math.round((t.due-Date.now())/86400000)});
    }
    return out;
  });
  check('答对提升熟练度', sched[0].lvl<sched[2].lvl, JSON.stringify(sched));
  check('复习间隔逐次拉长', sched[0].days<sched[1].days&&sched[1].days<sched[2].days, sched.map(x=>x.days+'天').join('→'));
  const due=await p.evaluate(()=>{
    S={grade:8,xp:0,wrong:[],known:{},famSeen:{},stats:{}};
    S.stats['respect']={s:1,lvl:0,due:Date.now()+86400000,last:'',err:0};
    S.stats['unhappy']={s:1,lvl:0,due:Date.now()-1000,last:'',err:0};
    save();
    return dueWords().map(x=>x.item[0]);
  });
  check('只挑出到期词', due.includes('unhappy')&&!due.includes('respect'), JSON.stringify(due));

  // 3. 错题重练
  console.log('\n[错题重练]');
  const wrong=await p.evaluate(()=>{
    S={grade:8,xp:0,wrong:[],known:{},famSeen:{},stats:{}}; save();
    const f=famOf('spect'), it=f.list.find(x=>x[0]==='respect');
    recordAnswer('respect',false); addWrong(f,it);
    const t=stat('respect');
    // 错题模式应只含该词
    startQuiz('wrong');
    return {due:t.due<=Date.now(), lvl:t.lvl, err:t.err, qs:qList.map(q=>q.item[0]), known:S.known['respect']};
  });
  check('答错立即到期重练', wrong.due&&wrong.lvl===0, JSON.stringify({due:wrong.due,lvl:wrong.lvl,err:wrong.err}));
  check('答错从已掌握中移除', !wrong.known);
  check('错题模式只出错题', wrong.qs.length===1&&wrong.qs[0]==='respect', JSON.stringify(wrong.qs));

  // 4. 自适应出题：薄弱词优先
  console.log('\n[自适应出题]');
  const adaptive=await p.evaluate(()=>{
    S={grade:8,xp:0,wrong:[],known:{},famSeen:{},stats:{}}; save();
    stat('respect').err=9; stat('respect').lvl=0;
    ['unhappy','replay','teacher','useful','quickly','careful','actor','artist','science'].forEach(w=>{stat(w).lvl=5;});
    const weak=weakWords(8).map(x=>x.item[0]);
    startQuiz('adaptive');
    const qs=qList.map(q=>q.item[0]);
    return {weak:weak.slice(0,3), qs};
  });
  check('薄弱词排在前面', adaptive.weak[0]==='respect', JSON.stringify(adaptive.weak));
  check('自适应出题包含薄弱词', adaptive.qs.includes('respect'), JSON.stringify(adaptive.qs.slice(0,5)));

  // 5. 连续答错再答对：熟练度恢复但错误次数保留
  const recovery=await p.evaluate(()=>{
    S={grade:8,xp:0,wrong:[],known:{},famSeen:{},stats:{}}; save();
    recordAnswer('respect',false); recordAnswer('respect',false);
    const e=stat('respect').err;
    recordAnswer('respect',true);
    const t=stat('respect');
    return {err:e, after:t.err, lvl:t.lvl, known:!!S.known['respect']};
  });
  check('答错次数累计保留', recovery.err===2&&recovery.after===2, JSON.stringify(recovery));
  check('重新答对恢复掌握', recovery.lvl===1&&recovery.known);

  check('无 JS 报错', errs.length===0, errs.join('; '));
  console.log('\n=== 结果 ===\n通过: '+PASS.length+' / '+(PASS.length+FAIL.length));
  if(FAIL.length) console.log('失败项:\n - '+FAIL.join('\n - '));
  await b.close();
  process.exit(FAIL.length?1:0);
})().catch(e=>{console.error('测试崩溃',e);process.exit(2)});
