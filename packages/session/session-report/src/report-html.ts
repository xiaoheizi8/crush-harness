/**
 * Self-contained dynamic HTML report: one string, embedded JSON data, vanilla
 * JS and hand-drawn SVG. Hover tooltips and range tabs recompute every chart
 * client-side; the file loads no network resources.
 *
 * @module @deepseek-ai/dsh-session-report/report-html
 */

import type { SessionReportData } from './types.ts'

const STYLE = [
  ':root{--bg:#f6f7f9;--card:#fff;--ink:#1a1c22;--sub:#6b7280;--line:#e5e7eb;--user:#2f6fed;--ta:#e8558f;--token:#7c5cff;--cache:#34c7a3;--heat0:#eef0f4;--shadow:0 1px 3px rgba(20,22,30,.08)}',
  '@media (prefers-color-scheme:dark){:root{--bg:#131418;--card:#1c1e24;--ink:#e8eaf0;--sub:#9aa0ac;--line:#2b2e37;--user:#5b8def;--ta:#ef7ba9;--token:#9c86ff;--cache:#4ad9b6;--heat0:#23262e;--shadow:0 1px 3px rgba(0,0,0,.35)}}',
  '*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.55 -apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}',
  '.wrap{max-width:1080px;margin:0 auto;padding:28px 20px 48px}header{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap}',
  'h1{font-size:22px;margin:0}h1 .mark{color:var(--ta)}.sub{color:var(--sub);font-size:12px}',
  '.tabs{display:flex;gap:6px;margin:14px 0 18px}.tabs button{border:1px solid var(--line);background:var(--card);color:var(--sub);border-radius:999px;padding:5px 14px;cursor:pointer;font-size:13px}',
  '.tabs button.on{color:var(--ink);border-color:var(--ink);font-weight:600}',
  '.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px}',
  '.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin:0 0 14px}',
  '.kpi,.card{background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow)}',
  '.kpi{padding:12px 14px}.kpi b{display:block;font-size:20px}.kpi span{color:var(--sub);font-size:12px}',
  '.card{padding:16px}.card h2{margin:0 0 10px;font-size:14px;font-weight:600}',
  'svg{display:block;width:100%;height:auto}.bar,.cell,.seg{transition:opacity .12s;cursor:default}.bar:hover,.cell:hover,.seg:hover{opacity:.75}',
  '.legend{display:flex;gap:14px;margin-top:8px;color:var(--sub);font-size:12px;flex-wrap:wrap}.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}',
  '#tip{position:fixed;pointer-events:none;background:var(--ink);color:var(--bg);padding:4px 9px;border-radius:7px;font-size:12px;opacity:0;transition:opacity .1s;z-index:9}footer{color:var(--sub);font-size:12px;margin-top:22px}',
].join('')

/**
 * The report script, written with plain string concatenation so it embeds in
 * this module without nested template literals. Reads `window.__CRUSH_STATS__`
 * and re-renders every chart on range-tab clicks.
 */
const SCRIPT = [
  'var D=window.__CRUSH_STATS__,tip=document.getElementById("tip");',
  'var ZH=(navigator.language||"").toLowerCase().indexOf("zh")===0;',
  'var L=ZH?{title:"Crush 陪伴统计",foot:"全部统计在本地生成，不包含任何对话内容。",r7:"近 7 天",r30:"近 30 天",rAll:"全部",sessions:"会话",turns:"轮次",msgs:"消息",user:"你",ta:"ta",days:"活跃天数",streak:"连续天数",tokens:"总 tokens",hit:"缓存命中",heat:"互动日历",trend:"每日消息趋势",hour:"一天中的时段",weekday:"一周分布",init:"谁先开口",tokensCard:"token 构成",uncached:"新输入",output:"输出",cacheRead:"缓存读取",cacheWrite:"缓存写入",models:"模型使用",calls:"次",ops:"运维",llmCalls:"模型调用",tool:"工具调用",toolFail:"工具失败",injected:"系统注入",avgStep:"平均步骤耗时",avgTtft:"平均首 token 延迟",tps:"解码 tokens/s",noData:"暂无数据",startedYou:"你发起",startedOther:"其他发起"}',
  ':{title:"Crush companion stats",foot:"All figures computed locally; no conversation content included.",r7:"7 days",r30:"30 days",rAll:"All",sessions:"Sessions",turns:"Turns",msgs:"Messages",user:"You",ta:"them",days:"Active days",streak:"Streak",tokens:"Total tokens",hit:"Cache hit",heat:"Interaction calendar",trend:"Daily messages",hour:"Hours of the day",weekday:"Weekday spread",init:"Who started",tokensCard:"Token breakdown",uncached:"Uncached in",output:"Output",cacheRead:"Cache read",cacheWrite:"Cache write",models:"Model usage",calls:"calls",ops:"Operations",llmCalls:"LLM calls",tool:"Tool calls",toolFail:"Tool failures",injected:"System injections",avgStep:"avg step time",avgTtft:"avg first-token time",tps:"decode tokens/s",noData:"no data yet",startedYou:"you started",startedOther:"other"};',
  'document.title=L.title;',
  'document.getElementById("ttl").textContent=L.title;',
  'document.getElementById("foot").textContent=L.foot;',
  'function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;"}[c]})}',
  'function fmt(n){return n>=1e6?(n/1e6).toFixed(1)+"M":n>=1e3?(n/1e3).toFixed(1)+"k":String(Math.round(n))}',
  'var DAY=86400000;',
  'function localDay(t){var d=new Date(t);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}',
  'var range="all";',
  'function cutoff(){return range==="all"?0:Date.now()-Number(range)*DAY}',
  'function filt(){var c=cutoff();var ss=D.sessions.filter(function(s){return c===0||s.lastActiveAt>=c});var days=D.days.filter(function(d){return c===0||Date.parse(d.date+"T23:59:59")>=c});',
  'function sum(f){return ss.reduce(function(a,s){return a+f(s)},0)}',
  'var u={in:sum(function(s){return s.usage.uncachedInputTokens}),out:sum(function(s){return s.usage.outputTokens}),cr:sum(function(s){return s.usage.cacheReadTokens}),cw:sum(function(s){return s.usage.cacheWriteTokens})};',
  'var hours=Array(24).fill(0).map(function(_,h){return{user:0,ta:0}});var wd=Array(7).fill(0);',
  'ss.forEach(function(s){s.hours.forEach(function(h){hours[h.hour].user+=h.userMessages;hours[h.hour].ta+=h.assistantMessages});s.weekdays.forEach(function(n,i){wd[i]+=n})});',
  'var models={};ss.forEach(function(s){s.models.forEach(function(m){var k=m.provider+"/"+m.model;models[k]=(models[k]||0)+m.calls})});',
  'var user=sum(function(s){return s.userMessages}),ta=sum(function(s){return s.assistantMessages});',
  'return{ss:ss,days:days,u:u,hours:hours,wd:wd,models:models,user:user,ta:ta,',
  'turns:sum(function(s){return s.turns}),tool:sum(function(s){return s.toolCalls}),toolFail:sum(function(s){return s.toolFailures}),',
  'injected:sum(function(s){return s.injectedMessages}),llmCalls:sum(function(s){return s.llmCalls}),',
  'llmMs:sum(function(s){return s.llmMs}),ttftMs:sum(function(s){return s.ttftMs}),ttftSteps:sum(function(s){return s.ttftSteps}),',
  'decodeMs:sum(function(s){return s.decodeMs}),decodeTokens:sum(function(s){return s.decodeTokens}),',
  'startedYou:sum(function(s){return s.turnsUserStarted}),startedOther:sum(function(s){return s.turns-s.turnsUserStarted}),',
  'tokens:u.in+u.out+u.cr+u.cw,hit:(u.cr+u.in)?u.cr/(u.cr+u.in):0,activeDays:days.length}}',
  'function card(t,b,lg){return "<div class=\\"card\\"><h2>"+esc(t)+"</h2>"+b+(lg||"")+"</div>"}',
  'function legend(p){return "<div class=\\"legend\\">"+p.map(function(x){return "<span><i style=\\"background:"+x[0]+"\\"></i>"+esc(x[1])+"</span>"}).join("")+"</div>"}',
  'function heat(v){var m={};v.days.forEach(function(d){m[d.date]=d.userMessages+d.assistantMessages});',
  'var end=new Date();end.setHours(0,0,0,0);var start=new Date(end.getTime()-181*DAY);start.setDate(start.getDate()-start.getDay());',
  'var max=1;for(var k in m){if(m[k]>max)max=m[k]}var cell=13,gap=3,cols=Math.ceil((end-start)/DAY/7)+1;',
  'var s="<svg viewBox=\\"0 0 "+(cols*(cell+gap))+" "+(7*(cell+gap)+14)+"\\">";',
  'for(var t=start.getTime();t<=end.getTime();t+=DAY){var key=localDay(t),n=m[key]||0;',
  'var col=Math.floor((t-start.getTime())/(7*DAY)),row=new Date(t).getDay();',
  'var lvl=n===0?0:Math.min(4,Math.ceil(n/max*4));',
  's+=\'<rect class="cell" x="\'+col*(cell+gap)+\'" y="\'+(row*(cell+gap)+12)+\'" width="\'+cell+\'" height="\'+cell+\'" rx="3" fill="\'+(n===0?"var(--heat0)":"var(--ta)")+\'" fill-opacity="\'+(n===0?1:0.25+lvl*0.19)+\'"><title>\'+key+": "+n+"</title></rect>"}',
  'return s+"</svg>"}',
  'function trend(v){var d=v.days;if(!d.length)return "<div class=sub>"+L.noData+"</div>";',
  'var w=300,h=110,max=1;d.forEach(function(x){if(x.userMessages+x.assistantMessages>max)max=x.userMessages+x.assistantMessages});',
  'var step=d.length>1?(w-10)/(d.length-1):0;',
  'function line(key,color){var pts=d.map(function(x,i){return(5+i*step)+","+(h-x[key]/max*h)}).join(" ");return "<polyline points=\\""+pts+"\\" fill=\\"none\\" stroke=\\""+color+"\\" stroke-width=\\"2\\" stroke-linejoin=\\"round\\"/>"}',
  'var s="<svg viewBox=\\"0 0 "+w+" "+(h+14)+"\\">"+line("userMessages","var(--user)")+line("assistantMessages","var(--ta)");',
  'd.forEach(function(x,i){s+=\'<circle class="bar" cx="\'+(5+i*step)+\'" cy="\'+(h-(x.userMessages+x.assistantMessages)/max*h)+\'" r="4" fill="transparent"><title>\'+x.date+"："+L.user+" "+x.userMessages+" · "+L.ta+" "+x.assistantMessages+"</title></circle>"});',
  'return s+"</svg>"+legend([["var(--user)",L.user],["var(--ta)",L.ta]])}',
  'function bars(series,keys,colors,labels,w,h){w=w||300;h=h||110;var pad=4;',
  'var max=1;series.forEach(function(s){var t=0;keys.forEach(function(k){t+=s[k]||0});if(t>max)max=t});',
  'var bw=Math.min(22,(w-pad)/Math.max(1,series.length)-2);',
  'var s="<svg viewBox=\\"0 0 "+w+" "+(h+16)+"\\">";',
  'series.forEach(function(row,i){var y=h+8;keys.forEach(function(k,j){var val=row[k]||0;if(!val)return;var hh=val/max*h;y-=hh;',
  's+=\'<rect class="bar" x="\'+(i*(bw+2)+pad)+\'" y="\'+y+\'" width="\'+bw+\'" height="\'+hh+\'" fill="\'+colors[j]+\'" rx="1.5"><title>\'+(row.label!==undefined?row.label+"：":"")+esc(labels[j])+" "+val+"</title></rect>"})});',
  'return s+"</svg>"+legend(keys.map(function(k,j){return[colors[j],labels[j]]}))}',
  'function hourChart(v){return bars(v.hours.map(function(h,i){return{label:String(i).padStart(2,"0"),user:h.user,ta:h.ta}}),["user","ta"],["var(--user)","var(--ta)"],[L.user,L.ta])}',
  'function weekdayChart(v){var names=ZH?["日","一","二","三","四","五","六"]:["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];',
  'return bars(v.wd.map(function(n,i){return{label:names[i],msgs:n}}),["msgs"],["var(--cache)"],[L.msgs],300,90)}',
  'function initChart(v){var t=Math.max(1,v.startedYou+v.startedOther),p=v.startedYou/t*100;',
  'var s="<div style=\\"margin:6px 0\\"><div style=\\"display:flex;height:14px;border-radius:999px;overflow:hidden;background:var(--heat0)\\">";',
  's+="<div class=\\"seg\\" style=\\"width:"+p+"%;background:var(--user)\\"></div><div class=\\"seg\\" style=\\"width:"+(100-p)+"%;background:var(--ta)\\"></div></div>";',
  'return s+legend([["var(--user)",L.startedYou+" "+v.startedYou],["var(--ta)",L.startedOther+" "+v.startedOther]])+"</div>"}',
  'function tokensCard(v){var u=v.u,t=Math.max(1,u.in+u.out+u.cr+u.cw);',
  'var segs=[[u.in,"var(--user)",L.uncached],[u.out,"var(--ta)",L.output],[u.cr,"var(--cache)",L.cacheRead],[u.cw,"var(--token)",L.cacheWrite]];',
  'var barsHtml="<div style=\\"margin:6px 0\\"><div style=\\"display:flex;height:14px;border-radius:999px;overflow:hidden;background:var(--heat0)\\">";',
  'segs.forEach(function(x){barsHtml+=\'<div class="seg" style="width:\'+(x[0]/t*100)+\'%;background:\'+x[1]+\'"></div>\'});',
  'return barsHtml+"</div>"+legend(segs.map(function(x){return[x[1],x[2]+" "+fmt(x[0])]}))+"</div>"}',
  'function modelChart(v){var es=Object.keys(v.models).map(function(k){return[k,v.models[k]]}).sort(function(a,b){return b[1]-a[1]});',
  'if(!es.length)return "<div class=sub>"+L.noData+"</div>";var max=es[0][1];',
  'return es.map(function(e){var s="<div style=\\"margin:4px 0\\"><div style=\\"display:flex;justify-content:space-between;font-size:12px;color:var(--sub)\\"><span>"+esc(e[0])+"</span><span>"+e[1]+" "+L.calls+"</span></div>";',
  's+="<div style=\\"height:8px;border-radius:4px;background:var(--heat0);overflow:hidden\\"><div class=\\"seg\\" style=\\"width:"+(e[1]/max*100)+"%;height:100%;background:var(--token)\\"></div></div></div>";',
  'return s}).join("")}',
  'function opsCard(v){var rows=[[v.llmCalls,L.llmCalls],[v.tool,L.tool],[v.toolFail,L.toolFail],[v.injected,L.injected],',
  '[v.llmCalls?Math.round(v.llmMs/v.llmCalls)+"ms":"—",L.avgStep],[v.ttftSteps?Math.round(v.ttftMs/v.ttftSteps)+"ms":"—",L.avgTtft],',
  '[v.decodeMs?(v.decodeTokens/(v.decodeMs/1000)).toFixed(1):"—",L.tps],',
  '[v.turns?((v.user+v.ta)/v.turns).toFixed(1):0,L.msgs+" / "+L.turns],[v.activeDays?((v.user+v.ta)/v.activeDays).toFixed(1):0,L.msgs+" / "+L.days]];',
  'return rows.map(function(r){return "<div style=\\"display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid var(--line)\\"><span style=\\"color:var(--sub)\\">"+esc(r[1])+"</span><b>"+esc(r[0])+"</b></div>"}).join("")}',
  'function render(){var v=filt();',
  'document.getElementById("genAt").textContent=new Date(D.generatedAt).toLocaleString();',
  'document.getElementById("tabs").innerHTML=[[7,L.r7],[30,L.r30],["all",L.rAll]].map(function(r){return"<button data-r=\\""+r[0]+"\\" class=\\""+(String(range)===String(r[0])?"on":"")+"\\">"+esc(r[1])+"</button>"}).join("");',
  'Array.prototype.forEach.call(document.querySelectorAll("#tabs button"),function(b){b.onclick=function(){range=b.dataset.r==="all"?"all":Number(b.dataset.r);render()}});',
  'var kpis=[[v.ss.length,L.sessions],[v.turns,L.turns],[v.user+" / "+v.ta,L.msgs+"（"+L.user+"/"+L.ta+"）"],[v.activeDays,L.days],[D.streak.current,L.streak],[fmt(v.tokens),L.tokens],[(v.hit*100).toFixed(0)+"%",L.hit]];',
  'document.getElementById("kpis").innerHTML=kpis.map(function(k){return"<div class=\\"kpi\\"><b>"+esc(k[0])+"</b><span>"+esc(k[1])+"</span></div>"}).join("");',
  'document.getElementById("grid").innerHTML=[card(L.heat,heat(v)),card(L.trend,trend(v)),card(L.hour,hourChart(v)),card(L.weekday,weekdayChart(v)),',
  'card(L.init,initChart(v)),card(L.tokensCard,tokensCard(v)),card(L.models,modelChart(v)),card(L.ops,opsCard(v))].join("");',
  'Array.prototype.forEach.call(document.querySelectorAll(".bar,.cell,.seg"),function(el){',
  'el.addEventListener("mousemove",function(e){var t=el.querySelector("title");if(t){tip.textContent=t.textContent;tip.style.opacity=1;tip.style.left=Math.min(e.clientX+12,innerWidth-220)+"px";tip.style.top=(e.clientY-34)+"px"}});',
  'el.addEventListener("mouseleave",function(){tip.style.opacity=0})});}',
  'addEventListener("scroll",function(){tip.style.opacity=0});',
  'render();',
].join('')

/** The static page shell around {@link STYLE} and {@link SCRIPT}. */
const SHELL = [
  '<!doctype html><html lang="zh"><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '<title>Crush</title><style>', STYLE, '</style></head><body><div class="wrap">',
  '<header><h1><span class="mark">◉</span> <span id="ttl"></span></h1><div class="sub" id="genAt"></div></header>',
  '<div class="tabs" id="tabs"></div><div class="kpis" id="kpis"></div>',
  '<div class="grid" id="grid"></div><footer id="foot"></footer></div><div id="tip"></div>',
  '<script id="data"></script><script>', SCRIPT, '</script></body></html>',
].join('')

/**
 * Render the report as one self-contained HTML document.
 * @param report - the folded report data, embedded verbatim as JSON.
 * @returns the complete document; no external requests, no conversation text.
 */
export function renderReportHtml(report: SessionReportData): string {
  const json = JSON.stringify(report).replace(/<\//g, '<\\/')
  return SHELL.replace('<script id="data"></script>', '<script>window.__CRUSH_STATS__=' + json + '</script>')
}
