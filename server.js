import express from "express";
import dotenv from "dotenv";
dotenv.config();
const app = express();
app.use(express.json({limit:"1mb"}));
app.use(express.static("public"));

const openRouterModels = [
  ["OpenAI", process.env.MODEL_OPENAI || "openai/gpt-4.1"],
  ["Claude", process.env.MODEL_CLAUDE || "anthropic/claude-sonnet-4"],
  ["Gemini", process.env.MODEL_GEMINI || "google/gemini-2.5-pro"],
  ["Grok", process.env.MODEL_GROK || "x-ai/grok-3"]
];
const museModel = process.env.MODEL_MUSE || "muse-spark-1.3";
const models = [
  ...openRouterModels.map(([name,model])=>({name,model,provider:"openrouter"})),
  {name:"Meta Muse Spark",model:museModel,provider:"meta"}
];

app.get("/api/health",(_req,res)=>res.json({
  ok:true,
  configured:{
    openrouter:!!process.env.OPENROUTER_API_KEY,
    meta:!!process.env.META_MODEL_API_KEY
  },
  models:models.map(({name,model,provider})=>({name,model,provider}))
}));

// Fetch the published Quiniela fixture list. The source updates its current round automatically.
let fixtureCache={at:0,data:null};
function cleanText(value){
  return value.replace(/<br\\s*\\/?\\s*>/gi," ")
    .replace(/<[^>]*>/g," ")
    .replace(/&nbsp;|&#160;/gi," ")
    .replace(/&amp;/gi,"&").replace(/&quot;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'")
    .replace(/&aacute;/gi,"á").replace(/&eacute;/gi,"é")
    .replace(/&iacute;/gi,"í").replace(/&oacute;/gi,"ó")
    .replace(/&uacute;/gi,"ú").replace(/&ntilde;/gi,"ñ")
    .replace(/\\s+/g," ").trim();
}
async function fetchQuinielaFixtures(){
  const response=await fetch("https://www.eduardolosilla.es/quiniela/ayudas/horarios",{
    headers:{"User-Agent":"Mozilla/5.0 Quiniela-AI-Council/1.0","Accept":"text/html"},
    signal:AbortSignal.timeout(15000)
  });
  if(!response.ok)throw new Error("تعذر جلب جدول المباريات من المصدر ("+response.status+").");
  const html=await response.text();
  const marker=html.indexOf("<app-listado-equipos");
  if(marker<0)throw new Error("لم نعثر على جدول المباريات في المصدر.");
  const tableStart=html.indexOf("<table",marker);
  const tableEnd=html.indexOf("</table>",tableStart);
  if(tableStart<0||tableEnd<0)throw new Error("تنسيق جدول المباريات غير متوقع.");
  const table=html.slice(tableStart,tableEnd+8);
  const before=html.slice(Math.max(0,marker-1800),marker);
  const roundMatch=before.match(/JORNADA\\s+(\\d+)\\s*[-–]\\s*([0-9]{2}\\/[0-9]{2})/i);
  const round=roundMatch?Number(roundMatch[1]):null;
  const season=roundMatch?roundMatch[2]:null;
  const rows=[...table.matchAll(/<tr\\b[^>]*>([\\s\\S]*?)<\\/tr>/gi)];
  const matches=[];
  for(const row of rows){
    const cells=[...row[1].matchAll(/<td\\b[^>]*>([\\s\\S]*?)<\\/td>/gi)].map(x=>cleanText(x[1]));
    if(cells.length<4)continue;
    const number=Number(cells[0]);
    if(!Number.isInteger(number)||number<1||number>15)continue;
    const parts=cells[1].split(/\\s+-\\s+/);
    if(parts.length<2)continue;
    matches.push({number,home:parts[0].trim(),away:parts.slice(1).join(" - ").trim(),date:cells[2],time:cells[3]});
  }
  matches.sort((a,b)=>a.number-b.number);
  if(matches.length!==15)throw new Error("المصدر أعاد "+matches.length+" مباراة فقط؛ لم نعتمد القائمة لتجنب تحليل جولة ناقصة.");
  return {round,season,matches,source:"Eduardo Losilla · Horarios de La Quiniela",sourceUrl:"https://www.eduardolosilla.es/quiniela/ayudas/horarios",updatedAt:new Date().toISOString()};
}
app.get("/api/quiniela/current",async(_req,res)=>{
  try{
    if(fixtureCache.data&&Date.now()-fixtureCache.at<10*60*1000)return res.json({...fixtureCache.data,cached:true});
    const data=await fetchQuinielaFixtures();
    fixtureCache={at:Date.now(),data};
    res.json(data);
  }catch(e){
    res.status(502).json({error:e.message||"تعذر جلب مباريات Quiniela حالياً.",sourceUrl:"https://www.eduardolosilla.es/quiniela/ayudas/horarios"});
  }
});

function parseAnswer(content) {
  const match=content.match(/\\{[\\s\\S]*\\}/);
  if(!match)return null;
  try{
    const x=JSON.parse(match[0]);
    const vals=[x.p1,x.px,x.p2].map(Number);
    if(!vals.every(v=>Number.isFinite(v)&&v>=0&&v<=100))return null;
    return {p1:vals[0],px:vals[1],p2:vals[2],reasoning:x.reasoning||""};
  }catch{return null;}
}

async function askModel(entry,prompt){
  const isMeta=entry.provider==="meta";
  const apiKey=isMeta?process.env.META_MODEL_API_KEY:process.env.OPENROUTER_API_KEY;
  if(!apiKey)throw new Error(isMeta?"META_MODEL_API_KEY غير مضبوط":"OPENROUTER_API_KEY غير مضبوط");
  const url=isMeta?"https://api.meta.ai/v1/chat/completions":"https://openrouter.ai/api/v1/chat/completions";
  const headers={"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"};
  if(!isMeta){
    headers["HTTP-Referer"]=process.env.APP_URL||"http://localhost:3000";
    headers["X-Title"]="Quiniela AI Council";
  }
  const response=await fetch(url,{
    method:"POST",headers,
    body:JSON.stringify({
      model:entry.model,
      messages:[{role:"user",content:prompt}],
      temperature:0.2
    }),
    signal:AbortSignal.timeout(60000)
  });
  const data=await response.json();
  if(!response.ok)throw new Error(data.error?.message||"Provider error "+response.status);
  const content=data.choices?.[0]?.message?.content||"";
  if(!content)throw new Error("لم يرجع النموذج نصاً.");
  return content;
}

app.post("/api/analyze",async(req,res)=>{
  const matches=req.body?.matches;
  if(!Array.isArray(matches)||matches.length<1||matches.length>15||
    matches.some(m=>typeof m.home!=="string"||typeof m.away!=="string"||!m.home.trim()||!m.away.trim())){
    return res.status(400).json({error:"أدخل من 1 إلى 15 مباراة مع اسم الفريقين."});
  }
  const prompt="أنت محلل كرة قدم لمسابقة Quiniela الإسبانية. لا تدّع امتلاك أخبار مباشرة ولا تخترع إصابات أو تشكيلات أو إحصاءات. إذا لم تتوفر بيانات حديثة فاذكر أن تقديرك محدود. أعد JSON فقط بالشكل {\\"p1\\":رقم,\\"px\\":رقم,\\"p2\\":رقم,\\"reasoning\\":\\"سبب مختصر بالعربية\\"}. الاحتمالات أرقام بين 0 و100 ومجموعها 100. 1 فوز صاحب الأرض، X تعادل، 2 فوز الضيف. المباريات:\\n"+matches.map((m,i)=>(i+1)+". "+m.home+" ضد "+m.away).join("\\n");
  const results=await Promise.all(models.map(async entry=>{
    try{
      const raw=await askModel(entry,prompt);
      return {name:entry.name,model:entry.model,provider:entry.provider,answer:parseAnswer(raw),raw,error:null};
    }catch(e){
      return {name:entry.name,model:entry.model,provider:entry.provider,answer:null,raw:"",error:e.message};
    }
  }));
  const valid=results.filter(x=>x.answer);
  const consensus=valid.length?{p1:0,px:0,p2:0}:null;
  if(consensus)for(const x of valid){
    consensus.p1+=x.answer.p1/valid.length;
    consensus.px+=x.answer.px/valid.length;
    consensus.p2+=x.answer.p2/valid.length;
  }
  res.json({results,consensus,validModels:valid.length,totalModels:models.length});
});

const port=process.env.PORT||3000;
app.listen(port,()=>console.log("Quiniela AI Council running on "+port));
