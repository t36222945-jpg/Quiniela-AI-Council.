const root=document.querySelector("#matches");
const statusEl=document.querySelector("#status");
const roundInfo=document.querySelector("#roundInfo");
const analyzeBtn=document.querySelector("#analyze");
let currentMatches=[];
const pct=n=>Number(n).toFixed(1)+"%";

function renderMatches(matches){
  root.replaceChildren();
  for(const match of matches){
    const row=document.createElement("div");
    row.className="match";
    const number=document.createElement("strong");
    number.textContent=String(match.number)+".";
    const teams=document.createElement("span");
    teams.className="fixture-teams";
    teams.textContent=match.home+"  ×  "+match.away;
    const when=document.createElement("small");
    when.className="muted";
    when.textContent=[match.date,match.time].filter(Boolean).join(" · ");
    row.append(number,teams,when);
    root.append(row);
  }
}

async function loadFixtures(){
  statusEl.textContent="جارٍ الاتصال بمصدر المباريات…";
  roundInfo.textContent="جارٍ اكتشاف الجولة الحالية أو القادمة…";
  analyzeBtn.disabled=true;
  try{
    const response=await fetch("/api/quiniela/current",{cache:"no-store"});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"تعذر جلب المباريات.");
    if(!Array.isArray(data.matches)||data.matches.length!==15)throw new Error("لم تصل قائمة كاملة من 15 مباراة.");
    currentMatches=data.matches;
    renderMatches(currentMatches);
    roundInfo.textContent=(data.round?"الجولة "+data.round:"الجولة الحالية")+(data.season?" · موسم "+data.season:"")+" · "+currentMatches.length+" مباراة";
    statusEl.textContent="تم جلب المباريات تلقائياً بنجاح.";
    analyzeBtn.disabled=false;
  }catch(error){
    currentMatches=[];
    root.replaceChildren();
    roundInfo.textContent="لم يتم تحميل الجولة.";
    statusEl.textContent=error.message+" يمكنك إعادة المحاولة.";
  }
}

document.querySelector("#refresh").addEventListener("click",loadFixtures);
analyzeBtn.addEventListener("click",async()=>{
  if(!currentMatches.length){statusEl.textContent="حمّل المباريات أولاً.";return;}
  statusEl.textContent="جارٍ إرسال المباريات إلى النماذج الخمسة…";
  analyzeBtn.disabled=true;
  try{
    const response=await fetch("/api/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({matches:currentMatches})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"حدث خطأ أثناء التحليل.");
    document.querySelector("#output").hidden=false;
    const c=document.querySelector("#consensus");
    c.innerHTML=data.consensus
      ?'<div class="muted">متوسط تقديرات النماذج الناجحة ('+data.validModels+'/'+data.totalModels+')</div><div class="grid"><div class="metric"><span>1 · فوز الأرض</span><b>'+pct(data.consensus.p1)+'</b></div><div class="metric"><span>X · تعادل</span><b>'+pct(data.consensus.px)+'</b></div><div class="metric"><span>2 · فوز الضيف</span><b>'+pct(data.consensus.p2)+'</b></div></div>'
      :"لم يقدم أي نموذج تحليلاً صالحاً.";
    document.querySelector("#results").innerHTML=data.results.map(x=>
      '<article class="card"><h3>'+x.name+'</h3><div class="muted">'+x.model+'</div>'+
      (x.error?'<p class="error">'+x.error+'</p>':x.answer
        ?'<div class="grid"><div class="metric">1<b>'+pct(x.answer.p1)+'</b></div><div class="metric">X<b>'+pct(x.answer.px)+'</b></div><div class="metric">2<b>'+pct(x.answer.p2)+'</b></div></div><p>'+x.answer.reasoning+'</p>'
        :'<p class="muted">تعذر قراءة النتيجة.</p>')+'</article>'
    ).join("");
    statusEl.textContent="اكتمل التحليل: "+data.validModels+" من "+data.totalModels+" نماذج.";
  }catch(error){
    statusEl.textContent=error.message;
  }finally{
    analyzeBtn.disabled=false;
  }
});

loadFixtures();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
