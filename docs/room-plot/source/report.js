const C=require('./core.js'),d=require('./data.json'),fs=require('fs');
const m=C.buildModel(d,{labHours:3});
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cls=new Map(m.classes.map(c=>[c.id,c]));
const noT=m.classes.filter(c=>!c.off&&!c.teacher);
const hrs=m.sessions.filter(s=>s.day!=null).reduce((a,s)=>a+s.dur,0)/60;
const lab={high:'Must fix',med:'Check',low:'Minor'},ord={high:0,med:1,low:2};
const areas=[['Teachers','Teachers'],['Rooms','Rooms'],['Subjects','Subjects (2nd-sem prospectus)'],['Not plotted','Subjects not given a room']];
const count=s=>m.flags.filter(f=>f.sev===s).length;
let sec='';
areas.forEach(([k,title])=>{
  const list=m.flags.filter(f=>f.cat===k).sort((a,b)=>ord[a.sev]-ord[b.sev]);
  sec+=`<section><h2>${esc(title)} <span class="n">${list.length}</span></h2><table><thead><tr><th style="width:44px">#</th><th style="width:92px">Level</th><th>Finding</th></tr></thead><tbody>`+
  list.map((f,i)=>`<tr><td class="num">${i+1}</td><td><span class="pill ${f.sev}">${lab[f.sev]}</span></td><td><b>${esc(f.title)}</b><br>${esc(f.detail)}</td></tr>`).join('')+'</tbody></table></section>';
});
const byBlock={};noT.forEach(c=>(byBlock[c.block]=byBlock[c.block]||[]).push(c));
let nt='<section><h2>Subjects with no teacher <span class="n">'+noT.length+'</span></h2><p class="lead">These 2nd-sem subjects were not taught under the same code and title in 1st sem, so the workbook gives no teacher for them.</p><table><thead><tr><th style="width:200px">Program and year</th><th style="width:60px" class="num">Count</th><th>Subjects</th></tr></thead><tbody>'+
Object.keys(byBlock).map(b=>`<tr><td><b>${esc(b)}</b></td><td class="num">${byBlock[b].length}</td><td>${byBlock[b].map(c=>esc(c.code+' – '+c.title+(/lab/i.test(c.type)?' (Lab)':''))).join('<br>')}</td></tr>`).join('')+'</tbody></table></section>';
const html=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>LCC 2nd Sem Schedule Data – Findings</title><style>
:root{--ink:#1c2430;--muted:#667085;--line:#e3e6eb;--accent:#1f4e8c}
*{box-sizing:border-box}body{margin:0;font:14.5px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:var(--ink);background:#f5f6f8}
main{max-width:1100px;margin:0 auto;padding:clamp(16px,3vw,40px)}
h1{font-size:24px;margin:0 0 4px}h2{font-size:17px;margin:0 0 10px}.sub{color:var(--muted);margin:0 0 20px}
section,.card{background:#fff;border:1px solid var(--line);border-radius:10px;padding:18px 20px;margin-bottom:16px}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:16px}
.stat{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px 14px}.stat b{display:block;font-size:24px}.stat span{color:var(--muted);font-size:12.5px}
table{border-collapse:collapse;width:100%}th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{font-size:12px;color:var(--muted)}tr:last-child td{border-bottom:0}
.num{text-align:right;font-variant-numeric:tabular-nums;color:var(--muted)}
.pill{display:inline-block;border-radius:999px;padding:1px 9px;font-size:11.5px;font-weight:600;white-space:nowrap}
.high{background:#fdecec;color:#c62828}.med{background:#fff4e0;color:#b26a00}.low{background:#eef1f5;color:#5b6b7f}
.n{font-size:12px;background:#eef1f5;color:#5b6b7f;border-radius:10px;padding:2px 8px;vertical-align:2px}
ol{margin:0;padding-left:22px}ol li{margin-bottom:8px}.lead{margin:0 0 12px;color:#3a4553}
.bar{display:flex;gap:8px;margin-bottom:16px}button{font:inherit;border:1px solid var(--line);background:#fff;border-radius:8px;padding:7px 12px;cursor:pointer}
@media print{body{background:#fff}.bar{display:none}section,.card,.stat{break-inside:auto;border-color:#ccc}tr{break-inside:avoid}main{padding:0;max-width:none}}
</style></head><body><main>
<h1>LCC 2nd Semester Schedule Data – Findings</h1>
<p class="sub">SY 2026–2027 · source: LCC_Teachers_1stSem_and_2ndSem_Subjects_SY2026-2027.xlsx · checked 15 December 2026</p>
<div class="bar"><button onclick="print()">Print / save as PDF</button><button onclick="location.href='plot.html'">Open the room plot</button></div>
<div class="stats">
<div class="stat"><b>${m.flags.length}</b><span>findings in the workbook</span></div>
<div class="stat"><b style="color:#c62828">${count('high')}</b><span>must fix</span></div>
<div class="stat"><b style="color:#b26a00">${count('med')}</b><span>to check</span></div>
<div class="stat"><b>${count('low')}</b><span>minor</span></div>
<div class="stat"><b>${noT.length} of ${m.classes.filter(c=>!c.off).length}</b><span>plotted subjects with no teacher</span></div>
<div class="stat"><b>${Math.round(hrs)} of ${m.rooms.length*84}</b><span>room-hours used a week (${Math.round(hrs/(m.rooms.length*84)*100)}%)</span></div>
</div>
<div class="card"><h2>Summary</h2><p class="lead">The workbook lists 1st-sem teachers, the rooms and the 2nd-sem prospectus. It has <b>no days, times, sections or 2nd-sem teaching loads</b>, so no real schedule could be checked. A trial plot was generated instead: ${m.classes.filter(c=>!c.off).length} of ${m.classes.length} subjects fit into ${m.rooms.length} rooms, Monday–Saturday 7am–9pm, with no room or section double-booked. That trial assumes one section per program and year level, 1 hour per lecture unit and 3 hours per lab unit.</p><p class="lead" style="margin:0">Rooms are therefore not the constraint on paper. The findings below are what stands in the way of a schedule that can be trusted.</p></div>
<div class="card"><h2>What to do, in order</h2><ol>
<li><b>Confirm the room list.</b> Eight rooms appear under two names and there are seven computer-lab names. Say which are really separate rooms.</li>
<li><b>Supply the 2nd-sem teaching loads</b> (teacher → subject → section). ${noT.length} subjects have no teacher, so teacher clashes cannot be checked for them.</li>
<li><b>Supply the section counts</b> per program and year level. More than one section multiplies the room-hours needed.</li>
<li><b>Decide on the ${m.classes.filter(c=>c.off).length} practicum / internship rows.</b> They were left out of the plot as off-campus.</li>
<li><b>Fix the reused course codes</b> in the prospectus. Spelling and wording differences can wait.</li>
</ol></div>
${sec}${nt}
</main></body></html>`;
fs.writeFileSync(process.argv[2],html);console.log(html.length,m.flags.length,noT.length,Object.keys(byBlock).length);
