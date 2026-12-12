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

function parseAnswer(content) {
  const match=content.match(/\{[\s\S]*\}/);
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
    })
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
  const prompt="أنت محلل كرة قدم لمسابقة Quiniela الإسبانية. لا تدّع امتلاك أخبار مباشرة ولا تخترع إصابات أو تشكيلات أو إحصاءات. إذا لم تتوفر بيانات حديثة فاذكر أن تقديرك محدود. أعد JSON فقط بالشكل {\"p1\":رقم,\"px\":رقم,\"p2\":رقم,\"reasoning\":\"سبب مختصر بالعربية\"}. الاحتمالات أرقام بين 0 و100 ومجموعها 100. 1 فوز صاحب الأرض، X تعادل، 2 فوز الضيف. المباريات:\n"+matches.map((m,i)=>(i+1)+". "+m.home+" ضد "+m.away).join("\n");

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
