
const imageInput=document.querySelector("#quinielaImage");
const extractImageBtn=document.querySelector("#extractImage");
const imagePreview=document.querySelector("#imagePreview");
const imageStatus=document.querySelector("#imageStatus");
const imageReview=document.querySelector("#imageReview");
const imageMatches=document.querySelector("#imageMatches");
const confirmImageBtn=document.querySelector("#confirmImage");
let selectedImage=null;
let extractedMatches=[];
imageInput.addEventListener("change",()=>{
  const file=imageInput.files?.[0];selectedImage=null;imagePreview.replaceChildren();imagePreview.hidden=true;
  extractImageBtn.disabled=true;imageReview.hidden=true;
  if(!file)return;
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)){imageStatus.textContent="اختر صورة JPG أو PNG أو WEBP.";return;}
  if(file.size>7*1024*1024){imageStatus.textContent="حجم الصورة يجب ألا يتجاوز 7 MB.";return;}
  selectedImage=file;const img=document.createElement("img");img.alt="معاينة صورة Quiniela";img.src=URL.createObjectURL(file);
  imagePreview.append(img);imagePreview.hidden=false;extractImageBtn.disabled=false;imageStatus.textContent="الصورة جاهزة للاستخراج.";
});
extractImageBtn.addEventListener("click",async()=>{
  if(!selectedImage)return;
  extractImageBtn.disabled=true;imageStatus.textContent="يجري قراءة الصورة واستخراج المباريات…";
  try{
    const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error("تعذر قراءة الصورة."));reader.readAsDataURL(selectedImage);});
    const response=await fetch("/api/fixtures/from-image",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({image:dataUrl,mimeType:selectedImage.type})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"فشل استخراج المباريات.");
    extractedMatches=data.matches;renderImageReview();imageReview.hidden=false;imageStatus.textContent="تم استخراج 15 مباراة. راجع الأسماء وعدّل أي خطأ.";
  }catch(error){imageStatus.textContent=error.message;}
  finally{extractImageBtn.disabled=false;}
});
function renderImageReview(){
  imageMatches.replaceChildren();
  extractedMatches.forEach((match,index)=>{
    const row=el("div","review-row");row.append(el("strong","",String(index+1)+"."));
    const home=el("input","review-team");home.value=match.home;home.setAttribute("aria-label","الفريق صاحب الأرض");
    const away=el("input","review-team");away.value=match.away;away.setAttribute("aria-label","الفريق الضيف");
    home.addEventListener("input",()=>match.home=home.value);away.addEventListener("input",()=>match.away=away.value);
    row.append(home,el("span","","×"),away);imageMatches.append(row);
  });
}
confirmImageBtn.addEventListener("click",()=>{
  if(extractedMatches.length!==15||extractedMatches.some(m=>!m.home.trim()||!m.away.trim())){imageStatus.textContent="أكمل أسماء الفرق الخمسة عشر أولاً.";return;}
  currentMatches=extractedMatches.map((m,i)=>({...m,number:i+1}));
  renderMatches(currentMatches);roundInfo.textContent="مباريات مستخرجة من الصورة · 15 مباراة · راجعتها يدوياً";
  statusEl.textContent="تم اعتماد المباريات من الصورة.";analyzeBtn.disabled=false;
  imageStatus.textContent="تم اعتماد القائمة. يمكنك الآن بدء التحليل.";imageReview.hidden=true;
  document.querySelector("#matches").scrollIntoView({behavior:"smooth",block:"start"});
});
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
    const test=el("button","small-button","اختبار هذه المباراة");
    test.type="button";
    test.addEventListener("click",()=>analyzeSingleMatch(match,test));
    row.append(test);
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

async function analyzeSingleMatch(match,button){
  button.disabled=true;statusEl.textContent="يجري اختبار مباراة واحدة بحد أقصى 500 token لكل نموذج…";
  try{
    const response=await fetch("/api/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({matches:[match]})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||"فشل الاختبار.");
    renderAnalysis(data);statusEl.textContent="انتهى اختبار المباراة: "+data.validModels+" من "+data.totalModels+" نماذج نجحت.";
    document.querySelector("#output").scrollIntoView({behavior:"smooth",block:"start"});
  }catch(error){statusEl.textContent=error.message;}
  finally{button.disabled=false;}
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
  const intro=el("p","muted","متوسط احتمالات النماذج الخمسة المدفوعة الناجحة: "+data.validModels+" من "+data.totalModels+". يستخدم المجلس GPT-6.3 Astra وClaude Opus 5.5 وGrok 4.7 وGemini 3.8 Flash وMuse Spark 1.3. البحث المباشر مفعّل في نموذج GPT عبر OpenRouter.");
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
  statusEl.textContent="يبحث GPT-6.3 Astra عن آخر أخبار الفرق والغيابات والتشكيلات، ثم تقارن النماذج الخمسة التوقعات…";
  analyzeBtn.disabled=true;
  try{
    const response=await fetch("/api/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({matches:currentMatches})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"حدث خطأ أثناء التحليل.");
    renderAnalysis(data);
    statusEl.textContent="اكتمل التحليل: "+data.validModels+" من "+data.totalModels+" نماذج.";
  }catch(error){statusEl.textContent=error.message;}
  finally{analyzeBtn.disabled=false;}
});

loadFixtures();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
