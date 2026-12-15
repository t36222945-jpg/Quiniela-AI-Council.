import express from "express";
import dotenv from "dotenv";
dotenv.config();
const app=express();
app.use(express.json({limit:"12mb"}));
app.use(express.static("public"));

const openRouterModels=[
  {name:"OpenAI GPT-6.3 Astra",model:"openai/gpt-6.3-astra",webSearch:true},
  {name:"Anthropic Claude Opus 5.5",model:"anthropic/claude-opus-5.5"},
  {name:"xAI Grok 4.7",model:"x-ai/grok-4.7"},
  {name:"Google Gemini 3.8 Flash",model:"google/gemini-3.8-flash"},
  {name:"Meta Muse Spark 1.3",model:"meta/muse-spark-1.3"}
];
const experientialModels=[
  {name:"GPT-6 Luna · Experiential",model:process.env.EXPERIENTIAL_MODEL_ANALYST||"gpt-6-luna"},
  {name:"DeepSeek V4.1 Flash · Experiential",model:process.env.EXPERIENTIAL_MODEL_REVIEWER||"deepseek-v4.1-flash"}
];
const activeProvider=(process.env.AI_PROVIDER||"openrouter").toLowerCase();
const models=activeProvider==="experiential"?experientialModels:openRouterModels;

app.get("/api/health",(_req,res)=>res.json({
  ok:activeProvider==="experiential"?!!process.env.EXPLABS_API_KEY:!!process.env.OPENROUTER_API_KEY,
  provider:activeProvider,
  configured:{openrouter:!!process.env.OPENROUTER_API_KEY,experiential:!!process.env.EXPLABS_API_KEY},
  models:models.map(({name,model,webSearch})=>({name,model,webSearch:!!webSearch,configured:activeProvider==="experiential"?!!process.env.EXPLABS_API_KEY:!!process.env.OPENROUTER_API_KEY}))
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
async function parseFixturesFromHtml(html,sourceUrl){
  const tables=[...html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)];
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
      const raw=cells[2]||"Por confirmar";
      candidate.push({number,home:teams[0].trim(),away:teams.slice(1).join(" - ").trim(),date:"",time:/\d{1,2}:\d{2}/.test(raw)?raw:"Por confirmar"});
    }
    if(candidate.length===15)return candidate;
  }
  return null;
}
async function fetchJinaFixtures(){
  const url="https://r.jina.ai/http://www.combinacionganadora.com/quiniela/";
  const response=await fetch(url,{headers:{"User-Agent":"Mozilla/5.0","Accept":"text/plain"},signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw new Error("تعذر الوصول إلى نسخة القراءة السريعة ("+response.status+").");
  const text=await response.text();
  const start=text.lastIndexOf("# La Quiniela");
  const section=start>=0?text.slice(start):text;
  const lines=section.split(/\r?\n/);
  const matches=[];
  for(let i=0;i<lines.length;i++){
    const row=lines[i].trim().match(/^(\d{1,2})\s+(.+)$/);
    if(!row)continue;
    const number=Number(row[1]);
    if(number<1||number>15)continue;
    let teamText=row[2].replace(/\*\*.*$/,"").trim();
    teamText=teamText.replace(/\s+(?:Sáb\.|Dom\.|Lun\.|Mar\.|Mié\.|Jue\.|Vie\.)$/i,"").trim();
    const dash=teamText.indexOf("-");
    if(dash<1)continue;
    let time="Por confirmar";
    const next=(lines[i+1]||"").trim();
    const timeMatch=next.match(/^(\d{1,2}:\d{2})/);
    if(timeMatch)time=timeMatch[1];
    if(/^\*\*\d{1,2}'/.test(next))time="En directo";
    matches.push({number,home:teamText.slice(0,dash).trim(),away:teamText.slice(dash+1).trim(),date:"",time});
  }
  const unique=[...new Map(matches.map(m=>[m.number,m])).values()].sort((a,b)=>a.number-b.number);
  if(unique.length!==15)throw new Error("لم نستطع استخراج المباريات الخمس عشرة من المصدر.");
  const dateMatch=section.match(/(?:Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo),?\s+\d{1,2}\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+\d{4}/i);
  const date=dateMatch?dateMatch[0]:"";
  return {round:null,season:null,matches:unique.map(m=>({...m,date})),source:"Combinación Ganadora · lectura optimizada",sourceUrl:"https://www.combinacionganadora.com/quiniela/",updatedAt:new Date().toISOString()};
}
async function fetchEduardoFallback(){
  const url="https://www.eduardolosilla.es/quiniela/ayudas/horarios";
  const response=await fetch(url,{headers:{"User-Agent":"Mozilla/5.0 Quiniela-AI-Council/1.0","Accept":"text/html"},signal:AbortSignal.timeout(7000)});
  if(!response.ok)throw new Error("Fuente secundaria HTTP "+response.status);
  const html=await response.text();
  const marker=html.indexOf("<app-listado-equipos");
  if(marker<0)throw new Error("No se encontró la tabla secundaria.");
  const start=html.indexOf("<table",marker),end=html.indexOf("</table>",start);
  if(start<0||end<0)throw new Error("Tabla secundaria incompleta.");
  const table=html.slice(start,end+8);
  const rows=[...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
  const matches=[];
  for(const row of rows){
    const cells=[...row[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(x=>cleanText(x[1]));
    if(cells.length<4)continue;
    const number=Number(cells[0]);
    if(!Number.isInteger(number)||number<1||number>15)continue;
    const teams=cells[1].split(/\s+-\s+/);
    if(teams.length<2)continue;
    matches.push({number,home:teams[0].trim(),away:teams.slice(1).join(" - ").trim(),date:cells[2],time:cells[3]});
  }
  matches.sort((a,b)=>a.number-b.number);
  if(matches.length!==15)throw new Error("La fuente secundaria no devolvió 15 partidos.");
  const roundMatch=html.match(/JORNADA\s+(\d+)\s*[-–]\s*([0-9]{2}\/[0-9]{2})/i);
  return {round:roundMatch?Number(roundMatch[1]):null,season:roundMatch?roundMatch[2]:null,matches,source:"Eduardo Losilla (respaldo temporal)",sourceUrl:url,updatedAt:new Date().toISOString()};
}
async function fetchQuinielaFixtures(){
  const sourceUrl="https://www.combinacionganadora.com/quiniela/";
  try{
    const response=await fetch(sourceUrl,{
      headers:{
        "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        "Accept":"text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language":"es-ES,es;q=0.9,en;q=0.8",
        "Referer":"https://www.google.com/"
      },
      signal:AbortSignal.timeout(6000)
    });
    if(!response.ok)throw new Error("HTTP "+response.status);
    const html=await response.text();
    const matches=await parseFixturesFromHtml(html,sourceUrl);
    if(!matches)throw new Error("Formato HTML غير متوقع");
    const pageText=cleanText(html);
    const dateMatch=pageText.match(/(?:Lunes|Martes|Miércoles|Jueves|Viernes|Sábado|Domingo),?\s+\d{1,2}\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+\d{4}/i);
    const roundMatch=pageText.match(/Jornada\s*(\d+)/i);
    const date=dateMatch?dateMatch[0]:"";
    return {round:roundMatch?Number(roundMatch[1]):null,season:null,matches:matches.map(m=>({...m,date})),source:"Combinación Ganadora",sourceUrl,updatedAt:new Date().toISOString()};
  }catch(primaryError){
    try{
      const fallback=await fetchJinaFixtures();
      return {...fallback,primarySourceNote:primaryError.message};
    }catch(readerError){
      try{
        const backup=await fetchEduardoFallback();
        return {...backup,primarySourceNote:primaryError.message,readerFallbackNote:readerError.message};
      }catch(backupError){
        throw new Error("Combinación Ganadora: "+primaryError.message+"؛ Reader: "+readerError.message+"؛ المصدر الاحتياطي: "+backupError.message);
      }
    }
  }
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


function parseFixtureImageAnswer(content){
  const cleaned=content.replace(/```json/gi,"").replace(/```/g,"").trim();
  const start=cleaned.indexOf("{"),end=cleaned.lastIndexOf("}");
  if(start<0||end<=start)throw new Error("لم أستطع قراءة قائمة المباريات من الصورة.");
  const parsed=JSON.parse(cleaned.slice(start,end+1));
  if(!Array.isArray(parsed.matches)||parsed.matches.length!==15)throw new Error("يجب أن تحتوي الصورة على 15 مباراة. جرّب صورة أوضح وكاملة.");
  const matches=parsed.matches.map((m,i)=>({
    number:i+1,home:String(m.home||"").trim(),away:String(m.away||"").trim(),
    date:String(m.date||""),time:String(m.time||"")
  }));
  return matches;
}
app.post("/api/fixtures/from-image",async(req,res)=>{
  try{
    const {image,mimeType}=req.body||{};
    if(typeof image!=="string"||!image.startsWith("data:image/"))return res.status(400).json({error:"لم يتم إرسال صورة صالحة."});
    if(image.length>10*1024*1024)return res.status(413).json({error:"حجم الصورة كبير. اختر صورة أقل من 7 MB."});
    const allowed=["image/jpeg","image/png","image/webp"];
    const mime=String(mimeType||image.slice(5,image.indexOf(";")));
    if(!allowed.includes(mime))return res.status(400).json({error:"الصيغ المدعومة: JPG وPNG وWEBP."});
    if(!process.env.OPENROUTER_API_KEY)return res.status(503).json({error:"OPENROUTER_API_KEY غير مضبوط في Render."});
    const prompt=`اقرأ ورقة Quiniela الإسبانية المرفقة بصرياً. استخرج المباريات الخمس عشرة فقط حسب ترتيب الأرقام 1 إلى 15. لا تستنتج فرقاً غير ظاهرة ولا تخترع أسماء. أعد JSON صالحاً فقط بهذا الشكل: {"matches":[{"number":1,"home":"اسم صاحب الأرض","away":"اسم الضيف","date":"","time":""}]}. يجب أن تكون القائمة 15 عنصراً بالضبط. إذا كان اسم فريق غير مقروء ضع قيمة فارغة بدلاً من التخمين.`;
    const base64=image.slice(image.indexOf(",")+1);
    const content=await askOpenRouter(process.env.MODEL_IMAGE_READER||"google/gemini-3.8-flash",prompt,{image:{mimeType:mime,data:base64},maxTokens:3000});
    const matches=parseFixtureImageAnswer(content);
    res.json({matches,source:"صورة Quiniela · استخراج بالذكاء الاصطناعي",model:process.env.MODEL_IMAGE_READER||"google/gemini-3.8-flash"});
  }catch(e){res.status(422).json({error:e.message||"تعذر استخراج المباريات من الصورة."});}
});

async function askExperiential(model,prompt){
  const key=process.env.EXPLABS_API_KEY;
  if(!key)throw new Error("EXPLABS_API_KEY غير مضبوط في Render.");
  const response=await fetch("https://api.experientiallabs.ai/v1/chat/completions",{
    method:"POST",
    headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},
    // Keep the request minimal: some Experiential models reject sampling parameters.
    body:JSON.stringify({model,messages:[{role:"user",content:prompt}]}),
    signal:AbortSignal.timeout(180000)
  });
  const data=await response.json();
  if(!response.ok)throw new Error(data.error?.message||data.error?.code||"Experiential API error "+response.status);
  const output=data.choices?.[0]?.message?.content;
  const text=typeof output==="string"?output:Array.isArray(output)?output.map(part=>part.text||"").join(""):"";
  if(!text.trim())throw new Error("استجابة فارغة من Experiential Labs.");
  return text.trim();
}
app.get("/api/providers/experiential/models",async(_req,res)=>{
  const key=process.env.EXPLABS_API_KEY;
  if(!key)return res.status(503).json({error:"EXPLABS_API_KEY غير مضبوط في Render."});
  try{
    const response=await fetch("https://api.experientiallabs.ai/v1/models",{
      headers:{"Authorization":"Bearer "+key},
      signal:AbortSignal.timeout(20000)
    });
    const data=await response.json();
    if(!response.ok)return res.status(response.status).json({error:data.error?.message||data.error?.code||"تعذر جلب النماذج."});
    res.json({provider:"experiential",models:(data.data||[]).map(x=>x.id).filter(Boolean)});
  }catch(error){res.status(502).json({error:error.message||"تعذر الاتصال بـ Experiential Labs."});}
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
  const fixtures=matches.map(m=>m.number+". "+m.home+" ضد "+m.away).join("\n");
  let prompt="أنت محلل Quiniela إسبانية. حلل المباريات الـ15 باختصار وبأدلة متاحة. لا تختلق معلومات أو إصابات أو تشكيلات. إذا لم تتوفر معلومة قل غير متوفر. راعِ الفورمة الحديثة، الأرض والخارج، المواجهات، الغيابات المؤكدة، الترتيب والدوافع والإحصائيات. استخدم البحث المباشر إن كان متاحاً. لا تدّعِ أنك تحققت من خبر لا تملك مصدراً له، وضع روابط المصادر التي استخدمتها فعلاً. أعط احتمالات 1 وX و2 مجموعها 100 لكل مباراة.\n";
  prompt+="المباريات:\n"+fixtures+"\n";
  if(sharedResearch)prompt+="ملخص البحث المباشر الذي جمعه نموذج Groq:\n"+sharedResearch.slice(0,5000)+"\n";
  prompt+=`أعد JSON فقط وبأقل كلمات ممكنة بهذا الشكل: {"summary":"خلاصة من جملة واحدة","matches":[{"number":1,"p1":45,"px":28,"p2":27,"confidence":"متوسطة","recent_form":"آخر النتائج","home_away":"أداء الأرض والخارج","h2h":"المواجهات المباشرة","injuries":"الغيابات المؤكدة أو غير متوفر","lineup":"التشكيلة أو غير متوفر","tactics":"ملاحظة تكتيكية قصيرة","motivation":"الترتيب والدوافع","stats":"إحصائية موثوقة أو غير متوفر","reasoning":"سبب مختصر جداً","uncertainties":"أهم شك","sources":["https://..."]}]} . لا تضف حقولاً أخرى. يجب أن تضم matches خمسة عشر عنصراً بالضبط، ومجموع p1 وpx وp2 يساوي 100 لكل مباراة. لا تضع إلا روابط مصادر حقيقية استخدمتها فعلاً، وإلا اترك sources فارغة.`;
  return prompt;
}

async function askOpenRouter(model,prompt,{webSearch=false,maxTokens=1000,image=null}={}){
  const key=process.env.OPENROUTER_API_KEY;
  if(!key)throw new Error("OPENROUTER_API_KEY غير مضبوط في Render.");
  const content=image
    ? [{type:"text",text:prompt},{type:"image_url",image_url:{url:"data:"+image.mimeType+";base64,"+image.data}}]
    : prompt;
  const body={
    model,
    messages:[{role:"user",content}],
    max_tokens:maxTokens,
    temperature:0.2
  };
  if(webSearch)body.tools=[{type:"openrouter:web_search"}];
  const response=await fetch("https://openrouter.ai/api/v1/chat/completions",{
    method:"POST",
    headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json","HTTP-Referer":"https://quiniela-ai-council.onrender.com","X-Title":"Quiniela AI Council"},
    body:JSON.stringify(body),
    signal:AbortSignal.timeout(180000)
  });
  const data=await response.json();
  if(!response.ok)throw new Error(data.error?.message||"OpenRouter API error "+response.status);
  const output=data.choices?.[0]?.message?.content;
  const text=typeof output==="string"?output:Array.isArray(output)?output.map(part=>part.text||"").join(""):"";
  if(!text.trim()){
    const choice=data.choices?.[0]||{};
    const message=choice.message||{};
    throw new Error("استجابة فارغة من OpenRouter؛ finish_reason="+String(choice.finish_reason||"غير معروف")+"؛ message_fields="+Object.keys(message).join(",")+"؛ content_type="+typeof output+"؛ usage="+JSON.stringify(data.usage||{}));
  }
  return text.trim();
}
async function askModel(entry,prompt,{webSearch=false,maxTokens=1000}={}){
  if(activeProvider==="experiential"){
    if(webSearch)throw new Error("البحث المباشر غير مفعل في مسار Experiential الحالي.");
    return askExperiential(entry.model,prompt);
  }
  return askOpenRouter(entry.model,prompt,{webSearch,maxTokens});
}
app.get("/api/providers/test",async(_req,res)=>{
  if(activeProvider==="experiential"){
    const key=process.env.EXPLABS_API_KEY;
    if(!key)return res.status(503).json({error:"EXPLABS_API_KEY غير مضبوط في Render."});
    try{
      // A models-list check is free and does not consume inference tokens.
      const response=await fetch("https://api.experientiallabs.ai/v1/models",{
        headers:{"Authorization":"Bearer "+key},signal:AbortSignal.timeout(20000)
      });
      const data=await response.json();
      if(!response.ok)return res.status(response.status).json({error:data.error?.message||data.error?.code||"تعذر التحقق من المفتاح."});
      const available=new Set((data.data||[]).map(x=>x.id));
      const checks=models.map(entry=>({name:entry.name,model:entry.model,ok:available.has(entry.model),error:available.has(entry.model)?null:"النموذج غير ظاهر ضمن النماذج المتاحة لهذا المفتاح."}));
      return res.json({ok:checks.every(x=>x.ok),provider:activeProvider,checkType:"models-list-only-no-token-usage",checks,availableModelCount:available.size});
    }catch(error){return res.status(502).json({error:error.message||"تعذر الاتصال بـ Experiential Labs."});}
  }
  const checks=[];
  for(const entry of models){
    try{
      const answer=await askOpenRouter(entry.model,"أجب بكلمة OK فقط، ولا تضف أي شيء آخر.",{webSearch:false,maxTokens:160});
      checks.push({name:entry.name,model:entry.model,ok:!!answer,error:null});
    }catch(error){checks.push({name:entry.name,model:entry.model,ok:false,error:error.message});}
  }
  res.json({ok:checks.every(x=>x.ok),provider:activeProvider,checks});
});

app.post("/api/analyze",async(req,res)=>{
  const matches=req.body?.matches;
  if(!Array.isArray(matches)||matches.length!==15||matches.some((m,i)=>Number(m.number)!==i+1||typeof m.home!=="string"||typeof m.away!=="string"||!m.home.trim()||!m.away.trim()))
    return res.status(400).json({error:"يلزم إرسال مباريات الجولة الخمس عشرة بالترتيب الصحيح."});
  res.setTimeout(240000);
  const results=[];
  const searchEntry=models.find(x=>x.webSearch);
  let sharedResearch="";
  if(searchEntry){
    try{
      const raw=await askModel(searchEntry,analysisPrompt(matches,""),{webSearch:true,maxTokens:1400});
      const answer=parseAnswer(raw);
      results.push({name:searchEntry.name,model:searchEntry.model,answer,error:null,webSearch:true});
      sharedResearch=raw.slice(0,6500);
    }catch(error){results.push({name:searchEntry.name,model:searchEntry.model,answer:null,error:error.message,webSearch:true});}
  }
  for(const entry of models.filter(x=>x!==searchEntry)){
    try{
      const raw=await askModel(entry,analysisPrompt(matches,sharedResearch),{webSearch:false,maxTokens:1100});
      const answer=parseAnswer(raw);
      results.push({name:entry.name,model:entry.model,answer,error:null,webSearch:false});
    }catch(error){results.push({name:entry.name,model:entry.model,answer:null,error:error.message,webSearch:false});}
  }
  const valid=results.filter(x=>x.answer);
  const consensus={matches:matches.map((fixture,i)=>{
    const reports=valid.map(x=>({model:x.name,...x.answer.matches[i]}));
    const avg=key=>reports.length?reports.reduce((sum,x)=>sum+x[key],0)/reports.length:null;
    return {...fixture,p1:avg("p1"),px:avg("px"),p2:avg("p2"),reports};
  })};
  res.json({results,consensus,validModels:valid.length,totalModels:models.length,webResearchModels:results.filter(x=>x.webSearch&&x.answer).length});
});

const port=process.env.PORT||3000;
app.listen(port,()=>console.log("Quiniela AI Council running on "+port));
