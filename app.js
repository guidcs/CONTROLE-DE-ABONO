/* ==========================================================================
   CONTROLE DE ABONOS — lógica do painel
   Lê os dados de <script id="abonos-data" type="application/json"> no index.html
   ========================================================================== */
(function(){
  "use strict";

  const MES=["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"];
  const DIA=["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
  const PALETTE=["--c1","--c2","--c3","--c4","--c5","--c6"];

  let META, ROWS; // ROWS = array de arrays de 8 strings (DATA em AAAA-MM-DD)
  try{
    const parsed=JSON.parse(document.getElementById("abonos-data").textContent);
    META=parsed.atualizado||null; ROWS=parsed.registros||[];
  }catch(e){ META=null; ROWS=[]; }

  const norm=s=>String(s||"").toUpperCase().trim();
  const pad2=n=>String(n).padStart(2,"0");

  function parseDate(s){
    s=String(s||"").trim();
    if(/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    let m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
    if(m){let[_,d,mo,y]=m; y=+y; if(y<100) y+=2000; return y+"-"+pad2(+mo)+"-"+pad2(+d);}
    if(/^\d{1,6}(\.\d+)?$/.test(s)){ // número de série do Excel
      const base=Date.UTC(1899,11,30); const dt=new Date(base+Math.round(parseFloat(s))*86400000);
      return dt.getUTCFullYear()+"-"+pad2(dt.getUTCMonth()+1)+"-"+pad2(dt.getUTCDate());
    }
    return null;
  }
  function normMatricula(v){ v=String(v||"").trim(); return /^\d+$/.test(v)&&v.length<6 ? v.padStart(6,"0") : v; }

  function toObj(r){
    const dt=new Date(r[5]+"T00:00:00");
    let y=dt.getFullYear(), mo=dt.getMonth();
    if(dt.getDate()>=21){ mo++; if(mo>11){mo=0;y++;} }
    return {m:r[0],nome:r[1],f:r[2],sol:r[3],setor:String(r[4]).trim(),data:r[5],
      motivo:r[6],just:r[7],dt:dt,dia:DIA[dt.getDay()],comp:MES[mo]+"/"+y};
  }
  let RAW=ROWS.map(toObj).filter(x=>!isNaN(x.dt));

  // ---------- seletor de competência ----------
  const compSel=document.getElementById("comp");
  let comps=[], state={comp:null,setor:new Set(),sol:new Set(),motivo:new Set()};

  function rebuildCompList(){
    comps=[...new Set(RAW.map(r=>r.comp))].sort((a,b)=>{
      const pa=a.split("/"),pb=b.split("/");
      return pa[1]-pb[1] || MES.indexOf(pa[0])-MES.indexOf(pb[0]);
    });
    const keep = state.comp && (state.comp==="TODAS"||comps.includes(state.comp));
    const def = comps.map(c=>[c,RAW.filter(r=>r.comp===c).length]).sort((a,b)=>b[1]-a[1])[0];
    state.comp = keep ? state.comp : (def?def[0]:"TODAS");
    compSel.innerHTML="";
    ["TODAS",...comps].forEach(c=>{const o=document.createElement("option");o.value=c;o.textContent=c;compSel.appendChild(o);});
    compSel.value=state.comp;
  }

  const css=v=>getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const baseRows=()=> state.comp==="TODAS"?RAW:RAW.filter(r=>r.comp===state.comp);
  function filtered(){
    return baseRows().filter(r=>
      (state.setor.size===0||state.setor.has(r.setor)) &&
      (state.sol.size===0||state.sol.has(r.sol)) &&
      (state.motivo.size===0||state.motivo.has(r.motivo)));
  }
  function tally(rows,key){
    const m=new Map(); rows.forEach(r=>m.set(r[key],(m.get(r[key])||0)+1));
    return [...m.entries()].sort((a,b)=>b[1]-a[1]);
  }
  const firstName=full=>{const p=String(full).split(" ");return p.length<=2?full:p[0]+" "+p[p.length-1];};
  const shortSetor=s=>String(s).replace("GERÊNCIA DE ","").replace("GERENCIA DE ","");

  function renderFilters(){
    const wrap=document.getElementById("filters");
    const defs=[
      ["setor","Setor",[...new Set(RAW.map(r=>r.setor))].sort()],
      ["sol","Solicitante",[...new Set(RAW.map(r=>r.sol))].sort()],
      ["motivo","Motivo",[...new Set(RAW.map(r=>r.motivo))].sort()],
    ];
    wrap.innerHTML="";
    defs.forEach(([k,cap,vals])=>{
      const g=document.createElement("div");g.className="fgroup";g.dataset.key=k;
      g.innerHTML='<span class="cap">'+cap+'</span>';
      const chips=document.createElement("div");chips.className="chips";
      vals.forEach(v=>{
        const b=document.createElement("button");b.className="chip";b.type="button";
        b.textContent = k==="setor"?shortSetor(v):(k==="sol"?firstName(v):v);
        b.title=v; b.setAttribute("aria-pressed",state[k].has(v));
        b.onclick=()=>{ state[k].has(v)?state[k].delete(v):state[k].add(v); render(); };
        chips.appendChild(b);
      });
      g.appendChild(chips);wrap.appendChild(g);
    });
    const clr=document.createElement("button");clr.className="clearbtn";clr.type="button";
    clr.textContent="limpar filtros";
    clr.onclick=()=>{state.setor.clear();state.sol.clear();state.motivo.clear();render();};
    wrap.appendChild(clr);
  }

  function renderKPIs(rows){
    const people=new Set(rows.map(r=>r.m));
    const setores=new Set(rows.map(r=>r.setor));
    const perPerson=people.size?(rows.length/people.size):0;
    const reincid=tally(rows,"m").filter(x=>x[1]>=2).length;
    const k=[
      [rows.length,"Abonos no período",""],
      [people.size,"Funcionários distintos",""],
      [perPerson.toFixed(2),"Abonos por funcionário",""],
      [reincid,"Funcionários reincidentes","2+ abonos"],
      [setores.size,"Setores envolvidos",""],
    ];
    document.getElementById("kpis").innerHTML=k.map(([n,l,s])=>
      '<div class="kpi"><div class="n">'+n+'</div><div class="l">'+l+'</div>'+(s?'<div class="sub">'+s+'</div>':'')+'</div>').join("");
  }
  function renderBars(elId,pairs,fmtName){
    const el=document.getElementById(elId);
    if(!pairs.length){el.innerHTML='<div class="empty">Sem registros para o filtro atual.</div>';return;}
    const max=Math.max(...pairs.map(p=>p[1]));
    el.innerHTML=pairs.map(([name,v],i)=>{
      const col=css(PALETTE[i%PALETTE.length]);
      return '<div class="bar"><span class="name">'+(fmtName?fmtName(name):name)+'</span>'+
        '<span class="val">'+v+'</span>'+
        '<span class="track"><span class="fill" style="width:'+(v/max*100)+'%;background:'+col+'"></span></span></div>';
    }).join("");
  }
  function renderMotivo(rows){
    const pairs=tally(rows,"motivo"), total=rows.length;
    const svg=document.getElementById("donut"), leg=document.getElementById("legendMotivo");
    if(!total){svg.innerHTML="";leg.innerHTML='<div class="empty">Sem registros.</div>';return;}
    let off=25;
    svg.innerHTML='<circle cx="21" cy="21" r="15.9155" fill="none" stroke="'+css('--surface-2')+'" stroke-width="6"/>'+
      pairs.map(([n,v],i)=>{
        const col=css(PALETTE[i%PALETTE.length]); const pct=v/total*100;
        const c='<circle cx="21" cy="21" r="15.9155" fill="none" stroke="'+col+'" stroke-width="6" stroke-dasharray="'+pct+' '+(100-pct)+'" stroke-dashoffset="'+off+'"/>';
        off=(off-pct+100)%100; return c;
      }).join("");
    leg.innerHTML=pairs.map(([n,v],i)=>{
      const col=css(PALETTE[i%PALETTE.length]);
      return '<div class="li"><span class="dot" style="background:'+col+'"></span><span>'+n+'</span><span class="lv">'+v+' · '+Math.round(v/total*100)+'%</span></div>';
    }).join("");
  }
  function renderRein(rows){
    const byId=new Map();
    rows.forEach(r=>{ if(!byId.has(r.m)) byId.set(r.m,{m:r.m,nome:r.nome,setor:r.setor,n:0}); byId.get(r.m).n++; });
    const arr=[...byId.values()].sort((a,b)=>b.n-a.n||a.nome.localeCompare(b.nome));
    document.getElementById("reinTag").textContent=state.comp;
    const tb=document.getElementById("tbodyRein");
    if(!arr.length){tb.innerHTML='<tr><td colspan="5" class="empty">Sem registros para o filtro atual.</td></tr>';return;}
    tb.innerHTML=arr.map(p=>'<tr><td class="mono">'+p.m+'</td><td>'+p.nome+'</td><td>'+shortSetor(p.setor)+'</td><td class="num">'+p.n+'</td><td>'+
      (p.n>=2?'<span class="badge rein">reincidente</span>':'<span class="badge one">1 ocorrência</span>')+'</td></tr>').join("");
  }
  function renderDet(rows){
    const r=[...rows].sort((a,b)=>a.dt-b.dt);
    document.getElementById("detTag").textContent=rows.length+" registro"+(rows.length===1?"":"s");
    const tb=document.getElementById("tbodyDet");
    if(!r.length){tb.innerHTML='<tr><td colspan="9" class="empty">Sem registros para o filtro atual.</td></tr>';return;}
    const fmtd=d=>pad2(d.getDate())+"/"+pad2(d.getMonth()+1)+"/"+d.getFullYear();
    tb.innerHTML=r.map(x=>'<tr><td class="mono">'+fmtd(x.dt)+'</td><td>'+x.dia+'</td><td class="mono">'+x.m+'</td><td>'+x.nome+'</td><td>'+x.f+'</td><td>'+shortSetor(x.setor)+'</td><td>'+firstName(x.sol)+'</td><td><span class="mtag '+(norm(x.motivo).includes("PESSOAL")?"pessoal":"externo")+'">'+x.motivo+'</span></td><td>'+x.just+'</td></tr>').join("");
  }
  function monthLabel(comp){const[mo,y]=comp.split("/");return pad2(MES.indexOf(mo)+1)+"/"+y;}
  function prevMonthLabel(comp){let[mo,y]=comp.split("/");let i=MES.indexOf(mo)-1;if(i<0){i=11;y=+y-1;}return pad2(i+1)+"/"+y;}
  function renderScope(){
    const n=document.getElementById("scopeNote");
    if(state.comp==="TODAS"){ n.textContent="Acumulado — "+comps.length+" competência(s), "+RAW.length+" registros."; }
    else{
      const inside=RAW.filter(r=>r.comp===state.comp).length;
      n.textContent="Competência "+state.comp+": 21/"+prevMonthLabel(state.comp)+" a 20/"+monthLabel(state.comp)+" · "+inside+" registro"+(inside===1?"":"s")+".";
    }
    document.getElementById("updMeta").textContent = META ? ("base atualizada em "+META.split("-").reverse().join("/")) : "";
  }

  function render(){
    renderScope();
    const rows=filtered();
    renderKPIs(rows);
    renderBars("barsSetor",tally(rows,"setor"),shortSetor);
    renderBars("barsGestor",tally(rows,"sol"),firstName);
    renderMotivo(rows);
    renderBars("barsJust",tally(rows,"just").slice(0,8));
    renderRein(rows);
    renderDet(rows);
    document.querySelectorAll(".fgroup").forEach(g=>{
      const key=g.dataset.key;
      g.querySelectorAll(".chip").forEach(ch=>ch.setAttribute("aria-pressed",state[key].has(ch.title)));
    });
  }

  compSel.onchange=()=>{ state.comp=compSel.value; render(); };

  function fullRender(){ rebuildCompList(); renderFilters(); render(); }
  fullRender();

  /* ================= PAINEL DE ATUALIZAÇÃO ================= */
  const fb=document.getElementById("ufb"), taEl=document.getElementById("upaste");
  const btnPrev=document.getElementById("ubtnPreview"), btnSave=document.getElementById("ubtnSave");
  let pending=null; // {rows, mode}

  // ---- o painel só aparece para o administrador (botão "Administração" ou ?admin na URL) ----
  const updater=document.getElementById("updater");
  const adminToggle=document.getElementById("adminToggle");
  let isAdmin=false;
  try{ isAdmin = localStorage.getItem("abonos-admin")==="1"; }catch(e){}
  try{ if(/[?&#]admin(=1)?(&|$|#)/i.test(location.search+location.hash)){ isAdmin=true; localStorage.setItem("abonos-admin","1"); } }catch(e){}
  function applyAdmin(){
    updater.hidden=!isAdmin;
    adminToggle.classList.toggle("on",isAdmin);
    adminToggle.textContent = isAdmin ? "Administração — modo edição ligado" : "Administração";
  }
  adminToggle.onclick=()=>{
    isAdmin=!isAdmin;
    try{ localStorage.setItem("abonos-admin", isAdmin?"1":"0"); }catch(e){}
    applyAdmin();
    if(isAdmin){ updater.open=true; updater.scrollIntoView({behavior:"smooth",block:"center"}); }
  };
  applyAdmin();

  function showFb(cls,html){ fb.className="ufeedback show "+cls; fb.innerHTML=html; }

  function parsePaste(txt){
    const lines=txt.replace(/\r/g,"").split("\n").filter(l=>l.trim()!=="");
    if(!lines.length) return {rows:[],errors:["Nada para ler."]};
    let start=0;
    const firstCells=lines[0].split("\t");
    if(norm(firstCells[0])==="MATRICULA") start=1;
    const rows=[], errors=[];
    for(let i=start;i<lines.length;i++){
      let cells=lines[i].split("\t");
      if(cells.length<8 && lines[i].indexOf(";")>-1) cells=lines[i].split(";");
      cells=cells.map(c=>c.trim());
      if(cells.length<6){ errors.push("Linha "+(i+1)+": só "+cells.length+" colunas (esperado 8)."); continue; }
      const dISO=parseDate(cells[5]);
      if(!dISO){ errors.push("Linha "+(i+1)+': data inválida ("'+cells[5]+'").'); continue; }
      rows.push([
        normMatricula(cells[0]),
        (cells[1]||"").toUpperCase(),
        (cells[2]||"").toUpperCase(),
        (cells[3]||"").toUpperCase(),
        (cells[4]||"").toUpperCase().trim(),
        dISO,
        (cells[6]||"").toUpperCase(),
        (cells[7]||"").toUpperCase()
      ]);
    }
    return {rows,errors};
  }

  btnPrev.onclick=()=>{
    const mode=document.querySelector('input[name="umode"]:checked').value;
    const {rows,errors}=parsePaste(taEl.value);
    if(!rows.length){
      pending=null; btnSave.disabled=true;
      showFb("warn","<strong>Nenhuma linha válida.</strong>"+(errors.length?"<ul><li>"+errors.slice(0,8).join("</li><li>")+"</li></ul>":""));
      return;
    }
    const finalRows = mode==="append" ? ROWS.concat(rows) : rows;
    const byComp={};
    finalRows.map(toObj).filter(x=>!isNaN(x.dt)).forEach(o=>byComp[o.comp]=(byComp[o.comp]||0)+1);
    const compTxt=Object.keys(byComp).sort().map(c=>c+" ("+byComp[c]+")").join(" · ");
    pending={rows:finalRows,mode};
    btnSave.disabled=false;
    showFb("info",
      "<strong>"+rows.length+" linha(s) lida(s)</strong> — modo: "+(mode==="append"?"adicionar":"substituir")+
      ".<br>Base resultante: <strong>"+finalRows.length+" registros</strong> em "+Object.keys(byComp).length+" competência(s):<br>"+compTxt+
      (errors.length?"<br><br>⚠ "+errors.length+" linha(s) ignorada(s):<ul><li>"+errors.slice(0,6).join("</li><li>")+"</li></ul>":"")+
      "<br>Revise e clique em <strong>Gerar dados atualizados</strong>.");
  };

  taEl.addEventListener("input",()=>{ pending=null; btnSave.disabled=true; });
  document.querySelectorAll('input[name="umode"]').forEach(r=>r.addEventListener("change",()=>{ pending=null; btnSave.disabled=true; }));

  function dataBlock(newRows){
    const linhas=newRows.map(r=>JSON.stringify(r)).join(",\n");
    const hoje=new Date().toISOString().slice(0,10);
    return '<script id="abonos-data" type="application/json">\n{"atualizado":"'+hoje+'","registros":[\n'+linhas+'\n]}\n<\/script>';
  }

  function applyLocal(newRows){
    ROWS=newRows;
    RAW=ROWS.map(toObj).filter(x=>!isNaN(x.dt));
    META=new Date().toISOString().slice(0,10);
    state.setor.clear();state.sol.clear();state.motivo.clear();
    fullRender();
  }

  btnSave.onclick=()=>{
    if(!pending) return;
    applyLocal(pending.rows);
    const block=dataBlock(pending.rows);
    showFb("ok",
      "Pré-visualização atualizada nesta tela. Para gravar de forma permanente, "+
      "<strong>substitua no arquivo <code>index.html</code></strong> o bloco "+
      "<code>&lt;script id=\"abonos-data\"&gt;…&lt;/script&gt;</code> pelo texto abaixo e reenvie o arquivo para o servidor:"+
      '<textarea id="ublockout" readonly spellcheck="false"></textarea>'+
      '<div class="ubtns"><button class="act" type="button" id="ubtnCopy">Copiar</button></div>');
    const out=document.getElementById("ublockout");
    out.value=block;
    document.getElementById("ubtnCopy").onclick=async()=>{
      try{ await navigator.clipboard.writeText(block); document.getElementById("ubtnCopy").textContent="Copiado!"; }
      catch(e){ out.focus(); out.select(); }
    };
    btnSave.disabled=true;
  };
})();
