import express from "express";
import dotenv from "dotenv";
dotenv.config();
const app=express();
app.use(express.json({limit:"1mb"}));
app.use(express.static("public"));

const openRouterModels=[
  ["OpenAI",process.env.MODEL_OPENAI||"openai/gpt-4.1"],
  ["Claude",process.env.MODEL_CLAUDE||"anthropic/claude-sonnet-4"],
  ["Gemini",process.env.MODEL_GEMINI||"google/gemini-2.5-pro"],
  ["Grok",process.env.MODEL_GROK||"x-ai/grok-3"]
];
const museModel=process.env.MODEL_MUSE||"muse-spark-1.3";
const openModels=openRouterModels.map(([name,model])=>({name,model,provider:"openrouter"}));
const muse={name:"Meta Muse Spark",model:museModel,provider:"meta"};
const models=[...openModels,muse];

app.get("/api/health",(_req,res)=>res.json({
  ok:true,
  configured:{openrouter:!!process.env.OPENROUTER_API_KEY,meta:!!process.env.META_MODEL_API_KEY},
  models:models.map(({name,model,provider})=>({name,model,provider}))
}));

let fixtureCache={at:0,data:null};
function cleanText(value){
  return value.replace(/<br\s*\/?\s*>/gi," ")
    .replace(/<script\b[\s\S]*?<\/script>/gi," ")
    .replace(/<style\b[\s\S]*?<\/style>/gi," ")
    .replace(/<[^>]*>/g," ")
    .replace(/&nbsp;|&#160;/gi," ").replace(/&amp;/gi,"&")
    .replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'")
    .replace(/&aacute;/gi,"á").replace(/&eacute;/gi,"é")
    .replace(/&iacute;/gi,"í").replace(/&oacute;/gi,"ó")
    .replace(/&uacute;/gi,"ú").replace(/&ntilde;/gi,"ñ")
    .replace(/\s+/g," ").trim();
}
async function fetchQuinielaFixtures(){
  const sourceUrl="https://www.combinacionganadora.com/quiniela/";
  const response=await fetch(sourceUrl,{
    headers:{"User-Agent":"Mozilla/5.0 (compatible; QuinielaAICouncil/1.0)","Accept":"text/html"},
    signal:AbortSignal.timeout(8000)
  });
  if(!response.ok)throw new Error("تعذر جلب جدول Quiniela من Combinación Ganadora ("+response.status+").");
  const html=await response.text();
  const tables=[...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)];
  let matches=[];
  for(const table of tables){
    const rows=[...table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
    const candidate=[];
    for(const row of rows){
      const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>cleanText(x[1]));
      if(cells.length<3)continue;
      const number=Number(cells[0]);
      if(!Number.isInteger(number)||number<1||number>15)continue;
      const teams=cells[1].split(/\s*-\s*/);
      if(teams.length<2||!teams[0]||!teams[1])continue;
      candidate.push({number,home:teams[0].trim(),away:teams.slice(1).join(" - ").trim(),date:"",time:cells[2]||"Por confirmar"});
    }
    if(candidate.length===15){matches=candidate;break;}
  }
  if(matches.length!==15)throw new Error("المصدر لم يُرجع 15 مباراة كاملة؛ لم نستخدم قائمة ناقصة.");
  const pageText=cleanText(html);
  const dateMatch=pageText.match(/(?:Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo),?\s+\d{1,2}\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+\d{4}/i);
  const roundMatch=pageText.match(/Jornada\s*(\d+)/i);
  const date=dateMatch?dateMatch[0]:"";
  matches=matches.map(m=>({...m,date}));
  return {round:roundMatch?Number(roundMatch[1]):null,season:null,matches,source:"Combinación Ganadora",sourceUrl,updatedAt:new Date().toISOString()};
}
app.get("/api/quiniela/current",async(_req,res)=>{
  try{
    if(fixtureCache.data&&Date.now()-fixtureCache.at<30*60*1000)return res.json({...fixtureCache.data,cached:true});
    const data=await fetchQuinielaFixtures();
    fixtureCache={at:Date.now(),data};
    res.set("Cache-Control","public, max-age=300, stale-while-revalidate=1800");
    res.json(data);
  }catch(e){res.status(502).json({error:e.message||"تعذر جلب المباريات.",sourceUrl:"https://www.combinacionganadora.com/quiniela/"});}
});

function parseAnswer(content){
  const match=content.match(/\{[\s\S]*\}/);
  if(!match)return null;
  try{
    const x=JSON.parse(match[0]);
    if(!Array.isArray(x.matches)||x.matches.length!==15)return null;
    const matches=x.matches.map((m,i)=>{
      const p=[m.p1,m.px,m.p2].map(Number);
      if(!p.every(v=>Number.isFinite(v)&&v>=0&&v<=100))return null;
      return {
        number:Number(m.number)||i+1,p1:p[0],px:p[1],p2:p[2],
        confidence:m.confidence||"غير محدد",
        recent_form:m.recent_form||"غير متوفر",home_away:m.home_away||"غير متوفر",
        h2h:m.h2h||"غير متوفر",injuries:m.injuries||"غير متوفر",
        lineup:m.lineup||"غير متوفر",tactics:m.tactics||"غير متوفر",
        motivation:m.motivation||"غير متوفر",stats:m.stats||"غير متوفر",
        reasoning:m.reasoning||"",uncertainties:m.uncertainties||"",
        sources:Array.isArray(m.sources)?m.sources:[]
      };
    });
    if(matches.some(x=>!x))return null;
    return {matches,summary:x.summary||""};
  }catch{return null;}
}

function analysisPrompt(matches,sharedResearch){
  const fixtures=matches.map(m=>m.number+". "+m.home+" ضد "+m.away+" | الموعد: "+(m.date||"غير محدد")+" "+(m.time||"")).join("\n");
  const today=new Date().toISOString().slice(0,10);
  let prompt="أنت محلل إحصائي محترف لكرة القدم ومختص في Quiniela الإسبانية. المطلوب تحليل المباريات الخمس عشرة كلها، وليس إعطاء تخمين سريع.\n";
  prompt+="تاريخ اليوم: "+today+".\n";
  prompt+="ابحث في الإنترنت عن المعلومات الحديثة قبل إصدار التوقع. استخدم نتائج آخر 5 إلى 10 مباريات لكل فريق، وافصل بين مباريات الأرض والخارج. افحص المواجهات المباشرة مع إعطاء وزن أكبر للأحدث، والأهداف المسجلة والمستقبلة، الشباك النظيفة، التسجيل من عدمه، xG إن توفر، التسديدات والفرص، ترتيب الفريق، الإصابات والإيقافات والغيابات، التشكيلة المتوقعة والرسم التكتيكي، التشكيلة الرسمية إذا أعلنت، المدرب وتغييراته، الراحة والسفر والضغط وتزاحم المباريات، الدوافع وأهمية المباراة، والطقس/الملعب إذا كان مؤثراً.\n";
  prompt+="لا تخلط بين فريق الرجال والسيدات. تحقق من هوية كل فريق ومسابقته. لا تعتبر نسب المراهنين حقيقة رياضية؛ استخدمها كمقارنة ثانوية فقط.\n";
  prompt+="لا تختلق نتيجة أو إصابة أو تشكيلة أو xG. إذا لم تجد معلومة موثوقة اكتب غير متوفر واذكر ذلك ضمن uncertainties. أعط تاريخ المعلومة وروابط مصادرها في sources قدر الإمكان. لا تخلط بين خبر قديم وخبر الجولة الحالية.\n";
  prompt+="أعط احتمالات 1 وX و2 بحيث يكون مجموعها 100 لكل مباراة. 1 فوز صاحب الأرض، X تعادل، 2 فوز الضيف. لا ترفع الثقة دون أدلة.\n";
  prompt+="المباريات:\n"+fixtures+"\n";
  if(sharedResearch)prompt+="معلومات بحثية من أعضاء المجلس الآخرين، استخدمها كأدلة قابلة للتحقق لا كحقائق مسلّمة:\n"+sharedResearch+"\n";
  prompt+="أعد JSON صالحاً فقط، دون Markdown، بهذا الهيكل:\n";
  prompt+="{\"summary\":\"خلاصة منهجية قصيرة\",\"matches\":[{\"number\":1,\"p1\":45,\"px\":28,\"p2\":27,\"confidence\":\"متوسطة\",\"recent_form\":\"آخر النتائج مع الفترة ومصدرها\",\"home_away\":\"أداء الأرض والخارج\",\"h2h\":\"المواجهات المباشرة الحديثة\",\"injuries\":\"الغيابات المؤكدة فقط أو غير متوفر\",\"lineup\":\"التشكيلة المتوقعة/الرسمية ودرجة التأكد\",\"tactics\":\"المواجهة التكتيكية\",\"motivation\":\"الدوافع والضغط والراحة\",\"stats\":\"الأرقام المهمة وxG إن وجد\",\"reasoning\":\"لماذا هذه النسب؟\",\"uncertainties\":\"ما الذي لا نعرفه وقد يغير التوقع؟\",\"sources\":[\"https://...\"]}]}.\n";
  prompt+="يجب أن يحتوي matches على 15 عنصراً بالضبط وبالأرقام 1 إلى 15.";
  return prompt;
}

async function askModel(entry,prompt,{webSearch=false}={}){
  const isMeta=entry.provider==="meta";
  const apiKey=isMeta?process.env.META_MODEL_API_KEY:process.env.OPENROUTER_API_KEY;
  if(!apiKey)throw new Error(isMeta?"META_MODEL_API_KEY غير مضبوط":"OPENROUTER_API_KEY غير مضبوط");
  const url=isMeta?"https://api.meta.ai/v1/chat/completions":"https://openrouter.ai/api/v1/chat/completions";
  const headers={"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"};
  if(!isMeta){headers["HTTP-Referer"]=process.env.APP_URL||"https://quiniela-ai-council.onrender.com";headers["X-Title"]="Quiniela AI Council";}
  const body={model:entry.model,messages:[{role:"user",content:prompt}],temperature:0.2,max_tokens:10000};
  if(!isMeta&&webSearch)body.tools=[{type:"openrouter:web_search",parameters:{engine:"exa",max_results:4,max_total_results:15,max_uses:3,search_context_size:"medium"}}];
  const response=await fetch(url,{method:"POST",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(180000)});
  const data=await response.json();
  if(!response.ok)throw new Error(data.error?.message||"Provider error "+response.status);
  const content=data.choices?.[0]?.message?.content||"";
  if(!content)throw new Error("لم يرجع النموذج نصاً.");
  return content;
}

app.post("/api/analyze",async(req,res)=>{
  const matches=req.body?.matches;
  if(!Array.isArray(matches)||matches.length!==15||matches.some((m,i)=>Number(m.number)!==i+1||typeof m.home!=="string"||typeof m.away!=="string"||!m.home.trim()||!m.away.trim()))
    return res.status(400).json({error:"يلزم إرسال مباريات الجولة الخمس عشرة بالترتيب الصحيح."});
  res.setTimeout(240000);
  const prompt=analysisPrompt(matches,"");
  const openResults=await Promise.all(openModels.map(async entry=>{
    try{return {name:entry.name,model:entry.model,answer:parseAnswer(await askModel(entry,prompt,{webSearch:true})),error:null};}
    catch(e){return {name:entry.name,model:entry.model,answer:null,error:e.message};}
  }));
  const researchContext=openResults.filter(x=>x.answer).map(x=>
    x.name+": "+JSON.stringify(x.answer.matches.map(m=>({
      number:m.number,form:m.recent_form,home_away:m.home_away,h2h:m.h2h,
      injuries:m.injuries,lineup:m.lineup,tactics:m.tactics,motivation:m.motivation,
      stats:m.stats,uncertainties:m.uncertainties,sources:m.sources
    })))
  ).join("\n").slice(0,42000);
  let museResult;
  try{
    museResult={name:muse.name,model:muse.model,answer:parseAnswer(await askModel(muse,analysisPrompt(matches,researchContext))),error:null};
  }catch(e){museResult={name:muse.name,model:muse.model,answer:null,error:e.message};}
  const results=[...openResults,museResult];
  const valid=results.filter(x=>x.answer);
  const consensus={matches:matches.map((fixture,i)=>{
    const reports=valid.map(x=>({model:x.name,...x.answer.matches[i]}));
    const avg=key=>reports.length?reports.reduce((sum,x)=>sum+x[key],0)/reports.length:null;
    return {...fixture,p1:avg("p1"),px:avg("px"),p2:avg("p2"),reports};
  })};
  res.json({results,consensus,validModels:valid.length,totalModels:models.length,webResearchModels:openResults.filter(x=>x.answer).length});
});

const port=process.env.PORT||3000;
app.listen(port,()=>console.log("Quiniela AI Council running on "+port));
