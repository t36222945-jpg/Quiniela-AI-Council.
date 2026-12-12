import express from "express";
import dotenv from "dotenv";
dotenv.config();
const app = express();
app.use(express.json({limit:"1mb"}));
app.use(express.static("public"));
const models = [
  ["OpenAI", process.env.MODEL_OPENAI || "openai/gpt-4.1"],
  ["Claude", process.env.MODEL_CLAUDE || "anthropic/claude-sonnet-4"],
  ["Gemini", process.env.MODEL_GEMINI || "google/gemini-2.5-pro"],
  ["Grok", process.env.MODEL_GROK || "x-ai/grok-3"],
  ["Mistral (بديل Muse)", process.env.MODEL_MUSE || "mistralai/mistral-large"]
];
app.get("/api/health", (_req,res)=>res.json({ok:true,configured:!!process.env.OPENROUTER_API_KEY,models:models.map(([name,id])=>({name,id}))}));
function parseAnswer(content) {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const x=JSON.parse(match[0]);
    const vals=[x.p1,x.px,x.p2].map(Number);
    if(!vals.every(v=>Number.isFinite(v)&&v>=0&&v<=100)) return null;
    return {p1:vals[0],px:vals[1],p2:vals[2],reasoning:x.reasoning||""};
  } catch { return null; }
}
app.post("/api/analyze", async (req,res)=>{
  const matches=req.body?.matches;
  if (!Array.isArray(matches)||matches.length<1||matches.length>15||matches.some(m=>typeof m.home!=="string"||typeof m.away!=="string"||!m.home.trim()||!m.away.trim())) return res.status(400).json({error:"أدخل من 1 إلى 15 مباراة مع اسم الفريقين."});
  if (!process.env.OPENROUTER_API_KEY) return res.status(503).json({error:"أضف OPENROUTER_API_KEY في متغيرات البيئة على الاستضافة."});
  const prompt = "أنت محلل كرة قدم لمسابقة Quiniela الإسبانية. حلل المباريات دون اختلاق معلومات أو ادعاء أنك تحققت من أخبار مباشرة. أعد JSON فقط بالشكل {\"p1\":رقم,\"px\":رقم,\"p2\":رقم,\"reasoning\":\"سبب مختصر بالعربية\"}. الاحتمالات يجب أن تكون أرقاماً مجموعها 100. 1 فوز صاحب الأرض، X تعادل، 2 فوز الضيف. وضح عدم اليقين. المباريات:\n"+matches.map((m,i)=>(i+1)+". "+m.home+" ضد "+m.away).join("\n");
  const results=await Promise.all(models.map(async ([name,model])=>{
    try {
      const r=await fetch("https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Authorization":"Bearer "+process.env.OPENROUTER_API_KEY,"Content-Type":"application/json","HTTP-Referer":process.env.APP_URL||"http://localhost:3000","X-Title":"Quiniela AI Council"},body:JSON.stringify({model,messages:[{role:"user",content:prompt}],temperature:0.25})});
      const data=await r.json();
      if(!r.ok) throw new Error(data.error?.message||"Provider error "+r.status);
      const content=data.choices?.[0]?.message?.content||"";
      return {name,model,answer:parseAnswer(content),raw:content,error:null};
    } catch(e) { return {name,model,answer:null,raw:"",error:e.message}; }
  }));
  const valid=results.filter(x=>x.answer);
  const consensus=valid.length?{p1:0,px:0,p2:0}:null;
  if(consensus){for(const x of valid){consensus.p1+=x.answer.p1/valid.length;consensus.px+=x.answer.px/valid.length;consensus.p2+=x.answer.p2/valid.length;}}
  res.json({results,consensus,validModels:valid.length,totalModels:models.length});
});
const port=process.env.PORT||3000;
app.listen(port,()=>console.log("Quiniela AI Council running on "+port));