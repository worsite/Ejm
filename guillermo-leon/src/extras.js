/* ===== Muñequitos (SVG) ===== */
function charSVG(p){
  var I='#15203B',E={
   wide:'<circle cx="38" cy="46" r="8" fill="#fff" stroke="'+I+'" stroke-width="2.5"/><circle cx="62" cy="46" r="8" fill="#fff" stroke="'+I+'" stroke-width="2.5"/><circle cx="38" cy="47" r="3.2" fill="'+I+'"/><circle cx="62" cy="47" r="3.2" fill="'+I+'"/>',
   dot:'<circle cx="38" cy="48" r="3.6" fill="'+I+'"/><circle cx="62" cy="48" r="3.6" fill="'+I+'"/>',
   closed:'<path d="M31 49q7 7 14 0M55 49q7 7 14 0" fill="none" stroke="'+I+'" stroke-width="3" stroke-linecap="round"/>',
   angry:'<circle cx="38" cy="50" r="3.6" fill="'+I+'"/><circle cx="62" cy="50" r="3.6" fill="'+I+'"/><path d="M29 40l14 6M71 40l-14 6" stroke="'+I+'" stroke-width="3.2" stroke-linecap="round"/>',
   down:'<circle cx="38" cy="52" r="3.4" fill="'+I+'"/><circle cx="62" cy="52" r="3.4" fill="'+I+'"/><path d="M30 46q8-4 15 0M55 46q8-4 15 0" fill="none" stroke="'+I+'" stroke-width="2.4" stroke-linecap="round"/><circle cx="29" cy="60" r="4.5" fill="#f4a3a3" opacity=".55"/><circle cx="71" cy="60" r="4.5" fill="#f4a3a3" opacity=".55"/>',
   droop:'<circle cx="38" cy="50" r="3.4" fill="'+I+'"/><circle cx="62" cy="50" r="3.4" fill="'+I+'"/><path d="M30 47l14 -5M70 47l-14 -5" stroke="'+I+'" stroke-width="3" stroke-linecap="round"/>'
  },M={
   wavy:'<path d="M35 68q4-6 7 0t7 0t7 0t7 0" fill="none" stroke="'+I+'" stroke-width="3" stroke-linecap="round"/>',
   flat:'<path d="M40 69h20" stroke="'+I+'" stroke-width="3" stroke-linecap="round"/>',
   frown:'<path d="M38 73q12-10 24 0" fill="none" stroke="'+I+'" stroke-width="3" stroke-linecap="round"/>',
   smile:'<path d="M37 66q13 14 26 0" fill="none" stroke="'+I+'" stroke-width="3" stroke-linecap="round"/>',
   small:'<path d="M42 68q8 6 16 0" fill="none" stroke="'+I+'" stroke-width="3" stroke-linecap="round"/>',
   o:'<ellipse cx="50" cy="70" rx="5" ry="6" fill="'+I+'"/>'
  },X={
   sweat:'<path d="M80 30q-7 11 0 15t0-15z" fill="#9fd3f0" stroke="'+I+'" stroke-width="2"/>',
   steam:'<path d="M32 12q-6-5 0-10M50 10q-6-5 0-10M68 12q-6-5 0-10" fill="none" stroke="'+I+'" stroke-width="3" stroke-linecap="round" transform="translate(0 4)"/>',
   crack:'<path d="M46 82l5-7-5-5 6-6" fill="none" stroke="'+I+'" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><rect x="62" y="56" width="16" height="7" rx="3" fill="#F3D7B0" stroke="'+I+'" stroke-width="2" transform="rotate(-30 70 60)"/>',
   knot:'<path d="M50 14C41 -2 26 4 26 12c0 8 15 12 24 2 9-10 24-6 24 2 0 8-15 14-24-2z" fill="none" stroke="'+I+'" stroke-width="3.2" stroke-linejoin="round" transform="translate(0 2)"/>',
   heart:'<path d="M50 90C40 82 35 76 35 71a7 7 0 0 1 15-2 7 7 0 0 1 15 2c0 5-5 11-15 19z" fill="#f08a9f" stroke="'+I+'" stroke-width="2.4" transform="scale(.8) translate(12.5 12)"/>',
   stones:'<ellipse cx="50" cy="12" rx="13" ry="5" fill="#d9d3c4" stroke="'+I+'" stroke-width="2.4"/><ellipse cx="50" cy="3" rx="8" ry="4" fill="#cfc8b6" stroke="'+I+'" stroke-width="2.4"/>',
   sprout:'<path d="M50 16V4M50 8c-2-9-12-9-14-6 3 5 9 7 14 6zM50 8c2-9 12-9 14-6-3 5-9 7-14 6z" fill="#7fb77e" stroke="'+I+'" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>',
   rain:'<path d="M28 14a9 9 0 0 1 8-9 11 11 0 0 1 21-1 8 8 0 0 1 17 6c4 1 5 5 3 7H27c-3-1-3-3 1-3z" fill="#8f9bb8" stroke="'+I+'" stroke-width="2.4" stroke-linejoin="round" transform="translate(0 -2)"/><path d="M40 28l-2 6M54 28l-2 6M66 28l-2 6" stroke="#5b8fd1" stroke-width="2.6" stroke-linecap="round"/>',
   q:'<text x="50" y="14" text-anchor="middle" font-family="Nunito,sans-serif" font-weight="800" font-size="24" fill="'+I+'">?</text>'
  };
  return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">'+
   '<ellipse cx="35" cy="92" rx="9" ry="5" fill="'+I+'"/><ellipse cx="65" cy="92" rx="9" ry="5" fill="'+I+'"/>'+
   '<ellipse cx="14" cy="62" rx="7" ry="11" fill="'+p.col+'" stroke="'+I+'" stroke-width="3" transform="rotate(14 14 62)"/><ellipse cx="86" cy="62" rx="7" ry="11" fill="'+p.col+'" stroke="'+I+'" stroke-width="3" transform="rotate(-14 86 62)"/>'+
   '<path d="M50 20C27 20 17 38 18 60c1 19 14 29 32 29s31-10 32-29C83 38 73 20 50 20z" fill="'+p.col+'" stroke="'+I+'" stroke-width="3"/>'+
   E[p.eyes]+M[p.mouth]+(X[p.extra]||'')+'</svg>';
}

/* ===== Juegos: pestañas ===== */
(function(){
  var tabs=[$('tab-tetris'),$('tab-sopa')],panels=[$('panel-tetris'),$('panel-sopa')];
  function sel(i){
    tabs.forEach(function(t,j){t.setAttribute('aria-selected',j===i);t.tabIndex=j===i?0:-1;panels[j].hidden=j!==i});
    if(i!==0&&window.__tetrisPause)window.__tetrisPause();
  }
  tabs.forEach(function(t,i){
    t.onclick=function(){sel(i)};
    t.onkeydown=function(e){if(e.key==='ArrowRight'||e.key==='ArrowLeft'){var j=(i+1)%2;sel(j);tabs[j].focus();e.preventDefault()}};
  });
})();

/* ===== Tetris emocional ===== */
(function(){
  var COLS=10,ROWS=20,C=30;
  var cv=$('board'),ctx=cv.getContext('2d'),nx=$('next'),nctx=nx.getContext('2d');
  var SYM={
   corazon:'M50 84C26 66 16 52 16 38a17 17 0 0 1 34-4 17 17 0 0 1 34 4c0 14-10 28-34 46z',
   cerebro:'M50 22C34 10 14 24 22 42C10 50 16 72 34 72C42 84 60 84 66 72C84 72 90 50 78 42C86 24 66 10 50 22ZM50 24V80',
   nudo:'M50 50C30 18 8 30 8 50C8 70 30 82 50 50C70 18 92 30 92 50C92 70 70 82 50 50Z',
   sol:'M50 34a16 16 0 1 0 .1 0zM50 8v12M50 80v12M8 50h12M80 50h12M20 20l8 8M72 72l8 8M80 20l-8 8M28 72l-8 8',
   hoja:'M20 80C20 40 44 18 80 18 80 56 60 80 20 80zM20 80C38 62 52 48 66 34',
   estrella:'M50 12l9 26 27 1-21 17 8 27-23-16-23 16 8-27-21-17 27-1z',
   llave:'M34 20a16 16 0 1 0 .1 0zM46 48l36 36M68 70l8-8M60 62l8-8'
  };
  var PIECES={
   T:{m:[[0,1,0],[1,1,1]],k:'corazon',n:'Corazón',s:'Emociones',c:'#F4B6A6'},
   O:{m:[[1,1],[1,1]],k:'cerebro',n:'Cerebro',s:'Pensamientos',c:'#B9C8F2'},
   S:{m:[[0,1,1],[1,1,0]],k:'nudo',n:'Nudo',s:'Patrones que se repiten',c:'#F3E2A9'},
   Z:{m:[[1,1,0],[0,1,1]],k:'sol',n:'Sol',s:'Energía',c:'#FFD27F'},
   L:{m:[[1,0],[1,0],[1,1]],k:'hoja',n:'Hoja',s:'Calma',c:'#BFE0BC'},
   J:{m:[[0,1],[0,1],[1,1]],k:'estrella',n:'Estrella',s:'Esperanza',c:'#E2C7F0'},
   I:{m:[[1,1,1,1]],k:'llave',n:'Llave',s:'Soluciones',c:'#BFE6E8'}
  };
  var KEYS=Object.keys(PIECES);
  var PATH={};KEYS.forEach(function(k){PATH[k]=new Path2D(SYM[PIECES[k].k])});
  var FRASES=["Cuando lo hablas, empieza a acomodarse.","Una emoción nombrada pesa menos.","Un paso pequeño también es avanzar.","No tienes que ordenarlo todo de una vez.","Respirar también es avanzar.","Pedir ayuda es una forma de cuidarte."];
  // leyenda
  var lg=$('legend');KEYS.forEach(function(k){var P=PIECES[k],li=document.createElement('li');
    li.innerHTML='<svg viewBox="0 0 100 100" style="background:'+P.c+'" aria-hidden="true"><path d="'+SYM[P.k]+'"/></svg><span><b>'+P.n+'</b>: '+P.s+'</span>';lg.appendChild(li)});

  var board,cur,nextK,score,lines,over,running,raf,last,acc,bag=[];
  function rot(m){var r=m.length,c=m[0].length,o=[];for(var i=0;i<c;i++){o[i]=[];for(var j=0;j<r;j++)o[i][j]=m[r-1-j][i]}return o}
  function take(){if(!bag.length){bag=KEYS.slice();for(var i=bag.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=bag[i];bag[i]=bag[j];bag[j]=t}}return bag.pop()}
  function fits(m,x,y){for(var r=0;r<m.length;r++)for(var c=0;c<m[r].length;c++)if(m[r][c]){var bx=x+c,by=y+r;if(bx<0||bx>=COLS||by>=ROWS||(by>=0&&board[by][bx]))return false}return true}
  function spawn(){var k=nextK||take();nextK=take();var m=PIECES[k].m;cur={k:k,m:m,x:Math.floor((COLS-m[0].length)/2),y:0};drawNext();$('nextName').textContent=PIECES[nextK].n+' · '+PIECES[nextK].s;if(!fits(cur.m,cur.x,cur.y))end()}
  function reset(){board=[];for(var r=0;r<ROWS;r++)board.push(new Array(COLS).fill(null));score=0;lines=0;over=false;nextK=null;acc=0;upd();spawn()}
  function upd(){$('tScore').textContent=score;$('tLines').textContent=lines}
  function lock(){
    cur.m.forEach(function(row,r){row.forEach(function(v,c){if(v&&cur.y+r>=0)board[cur.y+r][cur.x+c]=cur.k})});
    var n=0;for(var r=ROWS-1;r>=0;r--){if(board[r].every(Boolean)){board.splice(r,1);board.unshift(new Array(COLS).fill(null));n++;r++}}
    if(n){lines+=n;score+=[0,100,300,500,800][n]*(1+Math.floor(lines/10));$('tMsg').textContent=FRASES[Math.floor(Math.random()*FRASES.length)]}
    upd();spawn();
  }
  function move(dx){if(!running)return;if(fits(cur.m,cur.x+dx,cur.y))cur.x+=dx;draw()}
  function turn(){if(!running)return;var m=rot(cur.m),o=[0,-1,1,-2,2];for(var i=0;i<o.length;i++){if(fits(m,cur.x+o[i],cur.y)){cur.m=m;cur.x+=o[i];break}}draw()}
  function down(){if(!running)return;if(fits(cur.m,cur.x,cur.y+1)){cur.y++;score+=1;upd()}else lock();acc=0;draw()}
  function drop(){if(!running)return;while(fits(cur.m,cur.x,cur.y+1)){cur.y++;score+=2}lock();acc=0;draw();upd()}
  function icon(c2,k,x,y,s){c2.save();c2.translate(x,y);c2.scale(s/100,s/100);c2.strokeStyle='#15203B';c2.lineWidth=9;c2.lineJoin='round';c2.lineCap='round';c2.stroke(PATH[k]);c2.restore()}
  function cell(c2,k,x,y,s){c2.fillStyle=PIECES[k].c;c2.beginPath();c2.roundRect?c2.roundRect(x+1,y+1,s-2,s-2,7):c2.rect(x+1,y+1,s-2,s-2);c2.fill();icon(c2,k,x+s*.18,y+s*.18,s*.64)}
  function draw(){
    ctx.clearRect(0,0,cv.width,cv.height);
    ctx.strokeStyle='rgba(255,255,255,.07)';ctx.lineWidth=1;
    for(var i=1;i<COLS;i++){ctx.beginPath();ctx.moveTo(i*C,0);ctx.lineTo(i*C,ROWS*C);ctx.stroke()}
    for(var j=1;j<ROWS;j++){ctx.beginPath();ctx.moveTo(0,j*C);ctx.lineTo(COLS*C,j*C);ctx.stroke()}
    for(var r=0;r<ROWS;r++)for(var c=0;c<COLS;c++)if(board[r][c])cell(ctx,board[r][c],c*C,r*C,C);
    if(cur&&!over){var gy=cur.y;while(fits(cur.m,cur.x,gy+1))gy++;
      ctx.globalAlpha=.18;cur.m.forEach(function(row,r){row.forEach(function(v,c){if(v)cell(ctx,cur.k,(cur.x+c)*C,(gy+r)*C,C)})});ctx.globalAlpha=1;
      cur.m.forEach(function(row,r){row.forEach(function(v,c){if(v)cell(ctx,cur.k,(cur.x+c)*C,(cur.y+r)*C,C)})})}
  }
  function drawNext(){nctx.clearRect(0,0,72,72);var P=PIECES[nextK],m=P.m,s=16,ox=(72-m[0].length*s)/2,oy=(72-m.length*s)/2;
    m.forEach(function(row,r){row.forEach(function(v,c){if(v)cell(nctx,nextK,ox+c*s,oy+r*s,s)})})}
  function frame(ts){
    if(!running)return;
    var dt=ts-last;last=ts;acc+=dt;var sp=Math.max(110,720-Math.floor(lines/10)*70);
    if(acc>sp)down();else draw();
    raf=requestAnimationFrame(frame);
  }
  function show(msg,btn){$('tOverlayMsg').textContent=msg;$('tStart').textContent=btn;$('tOverlay').hidden=false}
  function start(){if(over||!board||!cur)reset();running=true;$('tOverlay').hidden=true;last=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);$('boardWrap').focus();$('bPause').textContent='Pausa'}
  function pause(){if(!running)return;running=false;cancelAnimationFrame(raf);show('Pausa. Respira un momento.','Seguir jugando');$('bPause').textContent='Seguir'}
  function end(){over=true;running=false;cancelAnimationFrame(raf);draw();show('Se llenó el tablero. Con '+score+' puntos y '+lines+' líneas. Siempre puedes empezar de nuevo.','Jugar otra vez')}
  window.__tetrisPause=pause;
  $('tStart').onclick=function(){if(over){over=false;board=null}start()};
  $('bPause').onclick=function(){running?pause():(board&&!over?start():start())};
  $('bL').onclick=function(){move(-1)};$('bR').onclick=function(){move(1)};$('bRot').onclick=turn;$('bD').onclick=down;$('bDrop').onclick=drop;
  $('boardWrap').addEventListener('keydown',function(e){
    var k=e.key,h=true;
    if(k==='ArrowLeft')move(-1);else if(k==='ArrowRight')move(1);else if(k==='ArrowUp'||k==='x')turn();
    else if(k==='ArrowDown')down();else if(k===' ')drop();else if(k==='p'||k==='P')running?pause():start();else h=false;
    if(h&&(running||k==='p'||k==='P'))e.preventDefault();
  });
  document.addEventListener('visibilitychange',function(){if(document.hidden)pause()});
  if('IntersectionObserver' in window)new IntersectionObserver(function(es){if(!es[0].isIntersecting)pause()},{threshold:0}).observe($('panel-tetris'));
  reset();draw();
})();

/* ===== Sopa de letras ===== */
(function(){
  var N=10,WORDS=[["CALMA","Calma"],["APOYO","Apoyo"],["EMOCION","Emoción"],["RESPIRAR","Respirar"],["CONFIANZA","Confianza"],["ESCUCHAR","Escuchar"]];
  var DIRS=[[0,1],[1,0],[1,1]],ABC="ABCDEFGHIJLMNOPRSTUV";
  var grid,cells,found,startCell;
  function make(){
    var g,ok;
    do{ok=true;g=[];for(var r=0;r<N;r++)g.push(new Array(N).fill(''));
      for(var w=0;w<WORDS.length&&ok;w++){var W=WORDS[w][0],placed=false;
        for(var t=0;t<300&&!placed;t++){var d=DIRS[Math.floor(Math.random()*3)],r0=Math.floor(Math.random()*N),c0=Math.floor(Math.random()*N),er=r0+d[0]*(W.length-1),ec=c0+d[1]*(W.length-1);
          if(er>=N||ec>=N)continue;var good=true;
          for(var i=0;i<W.length;i++){var v=g[r0+d[0]*i][c0+d[1]*i];if(v&&v!==W[i]){good=false;break}}
          if(!good)continue;for(var i2=0;i2<W.length;i2++)g[r0+d[0]*i2][c0+d[1]*i2]=W[i2];placed=true}
        if(!placed)ok=false}
    }while(!ok);
    for(var r2=0;r2<N;r2++)for(var c2=0;c2<N;c2++)if(!g[r2][c2])g[r2][c2]=ABC[Math.floor(Math.random()*ABC.length)];
    return g;
  }
  function build(){
    grid=make();found={};startCell=null;var el=$('sopaGrid');el.innerHTML='';cells=[];
    for(var r=0;r<N;r++){cells[r]=[];for(var c=0;c<N;c++){var b=document.createElement('button');b.type='button';b.className='cell';b.textContent=grid[r][c];
      b.setAttribute('aria-label','Letra '+grid[r][c]+', fila '+(r+1)+', columna '+(c+1));b.dataset.r=r;b.dataset.c=c;b.onclick=pick;el.appendChild(b);cells[r][c]=b}}
    var ul=$('words');ul.innerHTML='';WORDS.forEach(function(w){var li=document.createElement('li');li.id='w-'+w[0];li.textContent=w[1];ul.appendChild(li)});
    $('sMsg').textContent='';
  }
  function pick(e){
    var r=+e.currentTarget.dataset.r,c=+e.currentTarget.dataset.c;
    if(!startCell){startCell=[r,c];cells[r][c].classList.add('start');$('sMsg').textContent='Ahora toca la última letra.';return}
    var r1=startCell[0],c1=startCell[1];cells[r1][c1].classList.remove('start');startCell=null;
    var dr=r-r1,dc=c-c1,n=Math.max(Math.abs(dr),Math.abs(dc));
    if(n===0){$('sMsg').textContent='';return}
    if(!(dr===0||dc===0||Math.abs(dr)===Math.abs(dc))){$('sMsg').textContent='Esa selección no es una línea recta. Intenta de nuevo.';return}
    var sr=Math.sign(dr),sc=Math.sign(dc),str='',list=[];
    for(var i=0;i<=n;i++){str+=grid[r1+sr*i][c1+sc*i];list.push([r1+sr*i,c1+sc*i])}
    var rev=str.split('').reverse().join(''),hit=null;
    WORDS.forEach(function(w){if(!found[w[0]]&&(w[0]===str||w[0]===rev))hit=w});
    if(!hit){$('sMsg').textContent='Esa no está en la lista. Sigue buscando.';return}
    found[hit[0]]=true;list.forEach(function(p){cells[p[0]][p[1]].classList.add('found')});
    var li=$('w-'+hit[0]);li.classList.add('ok');li.setAttribute('aria-label',hit[1]+', encontrada');
    var left=WORDS.filter(function(w){return !found[w[0]]}).length;
    $('sMsg').textContent=left?'¡Encontraste «'+hit[1]+'»! Faltan '+left+'.':'¡Las encontraste todas! Buscar con calma también funciona.';
  }
  $('sNew').onclick=build;build();
})();
