import express from "express";
import dotenv from "dotenv";
dotenv.config();
const app=express();
app.use(express.json({limit:"12mb"}));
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
  if(matches.some(m=>!m.home||!m.away))throw new Error("تعذّر تمييز بعض الفرق. جرّب صورة أوضح.");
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
    if(!process.env.OPENROUTER_API_KEY)return res.status(503).json({error:"مفتاح OpenRouter غير مضبوط."});
    const prompt="اقرأ ورقة Quiniela الإسبانية المرفقة بصرياً. استخرج المباريات الخمس عشرة فقط حسب ترتيب الأرقام 1 إلى 15. لا تستنتج فرقاً غير ظاهرة ولا تخترع أسماء. أعد JSON صالحاً فقط بهذا الشكل: {\"matches\":[{\"number\":1,\"home\":\"اسم صاحب الأرض\",\"away\":\"اسم الضيف\",\"date\":\"\",\"time\":\"\"}]}. يجب أن تكون القائمة 15 عنصراً بالضبط. إذا كان اسم فريق غير مقروء ضع قيمة فارغة بدلاً من التخمين.";
    const response=await fetch("https://openrouter.ai/api/v1/chat/completions",{
      method:"POST",
      headers:{"Authorization":"Bearer "+process.env.OPENROUTER_API_KEY,"Content-Type":"application/json","HTTP-Referer":process.env.APP_URL||"https://quiniela-ai-council.onrender.com","X-Title":"Quiniela AI Council"},
      body:JSON.stringify({model:process.env.MODEL_IMAGE_READER||"google/gemini-2.5-flash",messages:[{role:"user",content:[{type:"text",text:prompt},{type:"image_url",image_url:{url:image}}]}],temperature:0,max_tokens:3000}),
      signal:AbortSignal.timeout(90000)
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error?.message||"فشل تحليل الصورة ("+response.status+").");
    const content=data.choices?.[0]?.message?.content;
    if(typeof content!=="string"||!content.trim())throw new Error("لم يرجع نموذج قراءة الصور نتيجة.");
    const matches=parseFixtureImageAnswer(content);
    res.json({matches,source:"صورة Quiniela · استخراج بالذكاء الاصطناعي",model:process.env.MODEL_IMAGE_READER||"google/gemini-2.5-flash"});
  }catch(e){res.status(422).json({error:e.message||"تعذر استخراج المباريات من الصورة."});}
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
