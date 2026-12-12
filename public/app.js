const root=document.querySelector("#matches");
const statusEl=document.querySelector("#status");
const roundInfo=document.querySelector("#roundInfo");
const analyzeBtn=document.querySelector("#analyze");
let currentMatches=[];
const pct=n=>Number(n).toFixed(1)+"%";
const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=String(text);return node;};

function renderMatches(matches){
  root.replaceChildren();
  for(const match of matches){
    const row=el("div","match");
    row.append(el("strong","",match.number+"."),el("span","fixture-teams",match.home+"  ×  "+match.away),el("small","muted",[match.date,match.time].filter(Boolean).join(" · ")));
    root.append(row);
  }
}

async function loadFixtures(){
  statusEl.textContent="جارٍ جلب الجولة من Combinación Ganadora…";
  roundInfo.textContent="جارٍ تحميل المباريات…";
  analyzeBtn.disabled=true;
  try{
    const response=await fetch("/api/quiniela/current",{cache:"no-store"});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"تعذر جلب المباريات.");
    if(!Array.isArray(data.matches)||data.matches.length!==15)throw new Error("لم تصل قائمة كاملة من 15 مباراة.");
    currentMatches=data.matches;
    renderMatches(currentMatches);
    roundInfo.textContent=(data.round?"الجولة "+data.round:"الجولة الحالية")+" · "+currentMatches.length+" مباراة · "+data.source;
    statusEl.textContent="تم تحميل المباريات تلقائياً.";
    analyzeBtn.disabled=false;
  }catch(error){
    currentMatches=[];root.replaceChildren();
    roundInfo.textContent="لم يتم تحميل الجولة.";
    statusEl.textContent=error.message+" يمكنك إعادة المحاولة.";
  }
}

function addField(parent,label,value){
  const line=el("p","analysis-field");
  line.append(el("strong","",label+": "),el("span","",value||"غير متوفر"));
  parent.append(line);
}
function renderAnalysis(data){
  const output=document.querySelector("#output");
  output.hidden=false;
  const summary=document.querySelector("#consensus");
  summary.replaceChildren();
  const intro=el("p","muted","متوسط احتمالات النماذج الناجحة: "+data.validModels+" من "+data.totalModels+". أربعة نماذج استخدمت البحث المباشر في الإنترنت، ثم راجع Meta Muse Spark خلاصة الأدلة.");
  summary.append(intro);
  const matchList=document.querySelector("#matchAnalysis");
  matchList.replaceChildren();
  for(const match of data.consensus.matches){
    const card=el("article","card match-report");
    card.append(el("h3","",match.number+". "+match.home+" × "+match.away));
    const grid=el("div","grid");
    for(const [label,key] of [["1 · فوز الأرض","p1"],["X · تعادل","px"],["2 · فوز الضيف","p2"]]){
      const metric=el("div","metric");
      metric.append(el("span","",label),el("b","",match[key]===null?"—":pct(match[key])));
      grid.append(metric);
    }
    card.append(grid);
    const reports=match.reports||[];
    for(const report of reports){
      const details=el("details","model-detail");
      const heading=el("summary","",report.model+" · ثقة "+(report.confidence||"غير محددة"));
      details.append(heading);
      addField(details,"النتائج الأخيرة",report.recent_form);
      addField(details,"الأرض والخارج",report.home_away);
      addField(details,"المواجهات المباشرة",report.h2h);
      addField(details,"الإصابات والإيقافات",report.injuries);
      addField(details,"التشكيلة المتوقعة/الرسمية",report.lineup);
      addField(details,"التحليل التكتيكي",report.tactics);
      addField(details,"الدوافع والراحة",report.motivation);
      addField(details,"الإحصائيات و xG",report.stats);
      addField(details,"سبب التوقع",report.reasoning);
      addField(details,"نقاط عدم اليقين",report.uncertainties);
      if(Array.isArray(report.sources)&&report.sources.length){
        const sourceBox=el("p","analysis-field");
        sourceBox.append(el("strong","","المصادر: "));
        report.sources.slice(0,5).forEach((url,i)=>{
          try{
            const parsed=new URL(url);
            if(!["https:","http:"].includes(parsed.protocol))return;
            const a=el("a","",new URL(url).hostname);
            a.href=url;a.target="_blank";a.rel="noopener noreferrer";
            if(i)sourceBox.append(document.createTextNode(" · "));
            sourceBox.append(a);
          }catch{}
        });
        details.append(sourceBox);
      }
      card.append(details);
    }
    matchList.append(card);
  }
  const results=document.querySelector("#results");
  results.replaceChildren();
  for(const model of data.results){
    const card=el("article","card");
    card.append(el("h3","",model.name+" — "+(model.answer?"نجح التحليل":"تعذر التحليل")));
    card.append(el("p",model.error?"error":"muted",model.error||("حلّل "+model.answer.matches.length+" مباراة")));
    results.append(card);
  }
}

document.querySelector("#refresh").addEventListener("click",loadFixtures);
analyzeBtn.addEventListener("click",async()=>{
  if(currentMatches.length!==15){statusEl.textContent="حمّل المباريات أولاً.";return;}
  statusEl.textContent="مرحلة البحث: فحص نتائج الفرق والأخبار والغيابات والتشكيلات عبر الإنترنت…";
  analyzeBtn.disabled=true;
  try{
    const response=await fetch("/api/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({matches:currentMatches})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"حدث خطأ أثناء التحليل.");
    renderAnalysis(data);
    statusEl.textContent="اكتمل التحليل: "+data.validModels+" من 5 نماذج.";
  }catch(error){statusEl.textContent=error.message;}
  finally{analyzeBtn.disabled=false;}
});

loadFixtures();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
