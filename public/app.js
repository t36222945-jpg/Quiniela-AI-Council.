const root=document.querySelector("#matches"),statusEl=document.querySelector("#status");
function addMatch(home="",away=""){const row=document.createElement("div");row.className="match";row.innerHTML='<input aria-label="الفريق صاحب الأرض" placeholder="الفريق صاحب الأرض"><input aria-label="الفريق الضيف" placeholder="الفريق الضيف"><button class="remove" type="button">حذف</button>';row.children[0].value=home;row.children[1].value=away;row.querySelector("button").onclick=()=>row.remove();root.append(row);}
addMatch();addMatch();document.querySelector("#add").onclick=()=>{if(root.children.length<15)addMatch();};
const pct=n=>Number(n).toFixed(1)+"%";
document.querySelector("#analyze").onclick=async()=>{
 const matches=[...root.querySelectorAll(".match")].map(x=>({home:x.children[0].value.trim(),away:x.children[1].value.trim()})).filter(x=>x.home&&x.away);
 if(!matches.length){statusEl.textContent="أدخل مباراة واحدة على الأقل.";return;}
 statusEl.textContent="جارٍ استدعاء النماذج…";document.querySelector("#analyze").disabled=true;
 try{
  const r=await fetch("/api/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({matches})});const data=await r.json();if(!r.ok)throw new Error(data.error||"حدث خطأ");
  document.querySelector("#output").hidden=false;
  const c=document.querySelector("#consensus");c.innerHTML=data.consensus?'<div class="muted">متوسط تقديرات النماذج الناجحة ('+data.validModels+'/'+data.totalModels+')</div><div class="grid"><div class="metric"><span>1 · فوز الأرض</span><b>'+pct(data.consensus.p1)+'</b></div><div class="metric"><span>X · تعادل</span><b>'+pct(data.consensus.px)+'</b></div><div class="metric"><span>2 · فوز الضيف</span><b>'+pct(data.consensus.p2)+'</b></div></div>':'لم يقدم أي نموذج تحليلاً صالحاً.';
  document.querySelector("#results").innerHTML=data.results.map(x=>'<article class="card"><h3>'+x.name+'</h3><div class="muted">'+x.model+'</div>'+(x.error?'<p class="error">'+x.error+'</p>':x.answer?'<div class="grid"><div class="metric">1<b>'+pct(x.answer.p1)+'</b></div><div class="metric">X<b>'+pct(x.answer.px)+'</b></div><div class="metric">2<b>'+pct(x.answer.p2)+'</b></div></div><p>'+x.answer.reasoning+'</p>':'<p class="muted">تعذر قراءة النتيجة.</p>')+'</article>').join("");
  statusEl.textContent="اكتمل التحليل.";
 }catch(e){statusEl.textContent=e.message;}finally{document.querySelector("#analyze").disabled=false;}
};
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));