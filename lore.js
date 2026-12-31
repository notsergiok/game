'use strict';

// This book can be reread in any run. Turning a page never advances the
// simulation, draws from the loot RNG or reveals the last page ahead of time.
const ironLegend=[
  ['Трактирная байка','На горной дороге путник с посохом идёт к огням трактира.',[
    'Давным-давно жил на свете Генри. Он любил путешествовать и в каждом трактире спрашивал, куда здешние люди ходить не советуют.',
    'Однажды ему рассказали про древнее святилище. Там, говорили, заточили великое Зло. За давностью лет забылись и имя его, и все его злодеяния.',
    'Дорогу, впрочем, помнили.'
  ]],
  ['Глухая стена','Генри у подножия святилища без дверей.',[
    'Генри нашёл святилище к исходу дня. Дважды обошёл его кругом. Входа не было.',
    'Он присел у стены и заметил, что в щели между камнями дрожит сухая травинка. А в лесу ни один листок не шевелился.',
    'За камнем открылся узкий лаз, по которому внутрь поступал воздух. Генри снял дорожную сумку и полез следом за сквозняком.'
  ]],
  ['Последняя капля','Крошечный демон пьёт силу спящего рогатого исполина.',[
    'А Зла в святилище давно уже не было.',
    'В заточении оно уснуло. Этим воспользовался младший демон-паразит. Он присосался к спящему и тысячи лет пил его силу, пока не выпил досуха.',
    'Когда от Зла ничего не осталось, демон попробовал уйти. Печати его не пустили. За столько лет чары привыкли считать Паразита и его жертву одним существом.'
  ]],
  ['Точно в цель','Генри падает из лаза в середину светящихся печатей.',[
    'Генри полз в темноте, пока под ладонями не кончился камень. Оказалось, что лаз выходит под самый потолок.',
    'За недолгое время полёта Генри успел разглядеть на полу древние печати и что-то маленькое в самом центре.',
    'На это маленькое он и свалился.',
    'Впервые за тысячи лет Паразит услышал, как у кого-то стучит сердце.'
  ]],
  ['Саркофаг','Чёрный железный шлем и лопнувшие звенья цепи.',[
    'Печати тут же заковали обоих в нерушимый саркофаг. Чёрные доспехи пришлись Генри впору. Он не мог согнуть даже пальца.',
    'Паразит ударил по печатям всей силой, что украл у Зла. По камню пробежала тонкая трещина.',
    'Генри согнул палец. Потом сжал кулак. Потом встал.',
    'Саркофаг теперь умел ходить. Открываться он так и не научился.'
  ]],
  ['Старые знакомые','Узник и лучница в потёртом шарфе под чёрным солнцем.',[
    'Как же они выбрались из доспеха?',
    'Это уже другая история.',
    'С Генри вы знакомы. Теперь его зовут Узником. А Паразита вы встретили в той же камере. Она стояла рядом с ним, в потёртом шарфе, с луком в руке.',
    'Помните, как она представилась?',
    '— Зови меня Друг.'
  ]]
];

// A small woodcut for each leaf. All coordinates are local to the same plate.
function lorePlate(page){
  const ink='#121517',shade='#332e2b',gold='#d3a564',pale='#f9d99b',fire='#f97743';
  const lines=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
  const path=(d,fill=ink,stroke='none',w=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
  const stroke=(d,color=gold,w=1)=>path(d,'none',color,w);
  const circle=(x,y,r,fill,col='none',w=1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+col+'" stroke-width="'+w+'"/>';
  const group=(t,body)=>'<g transform="'+t+'">'+body+'</g>';
  const move=(x,y,s,body)=>group('translate('+x+' '+y+') scale('+s+')',body);
  const twin=body=>body+group('translate(360 0) scale(-1 1)',body);
  const wheel=(n,body)=>lines(n,i=>group('rotate('+(i*360/n)+')',body));
  const hatch='url(#lore-hatch)',glow='url(#lore-glow)',coal='url(#lore-coal)';
  let seed=1709;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const art=[];
  function moon(x,y,r){
    art.push(circle(x,y,r*2.7,glow),move(x,y,1,
      circle(0,0,r+10,'none',gold,.6)+wheel(72,stroke('M0 '+(-r-3)+'v-5',pale,.8))+
      circle(0,0,r,'url(#lore-moon)',pale,1.2)+circle(0,0,r,hatch)));
  }
  function fir(x,y,h,tone){
    art.push(move(x,y,h/100,path('M-3 0L-2-8L-26-5L-9-26L-21-19L-12-34L-18-32L-8-51L-14-46L-5-67L-9-62L0-100L7-67L4-69L13-46L8-48L17-30L12-34L22-18L11-25L25-6L3-11L3 0Z',tone)));
  }
  function hillside(y,amplitude,color,firSize){
    let d='M-10 450';
    for(let i=0;i<39;i++){
      const x=-10+i*10,h=y+Math.sin(i*.22)*amplitude+rand()*9;
      d+='L'+x+' '+h.toFixed(1);
      if(firSize)fir(x,h+6,firSize*(.5+rand()),color);
    }
    art.push(path(d+'L375 450Z',color),path(d+'L375 450Z',hatch));
  }
  function traveller(x,y,s){
    art.push(move(x,y,s,
      path('M-6 0L-6-4L-4-5L-6-21H5L4-7L8-2L7 0H2L0-4L-1-12L-3 0Z')+
      path('M-7-32L-3-37L-4-41Q1-47 4-40L3-36L6-33L10-28L13-30L13-26L9-25L6-27L5-15L7-8L-5-10L-17-13L-10-25Z',ink,gold,.75)+
      stroke('M14-41L12-1',ink,2.1)+stroke('M-11-15L-6-24M-5-13L-2-30M-3-34L3-34',gold,1)));
  }
  function windowLight(x,y){
    art.push(circle(x,y,26,coal),move(x,y,1,path('M-4-6H4V6H-4Z',pale,ink,1.3)+stroke('M0-6V6M-4-1H4',shade)));
  }
  function road(){
    moon(217,150,56);
    art.push(path('M-10 230L27 121L40 137L70 83L94 111L99 106L146 189L182 166L224 200L265 152L288 155L327 95L391 194V350H-10Z','#72573d'),
      path('M22 131L70 83L86 103L75 94L91 135L66 104L54 160L56 127L19 190L32 155ZM269 149L288 155L327 95L305 146L317 149L308 180L288 163Z',gold),
      path('M-10 233L70 84L67 127L104 116L142 192L169 178L220 216L304 153L327 95L382 180V376H-10Z',hatch),
      stroke('M131 110q6-5 10 1q2-7 11-7M157 129q5-4 8 0q1-4 6-5M155 97q4-3 6 1q3-4 6-4',ink,1.5));
    hillside(224,-27,'#60503d',0);
    hillside(244,26,'#393634',37);
    hillside(282,-24,'#1f2222',36);
    art.push(path('M0 308Q81 241 172 270T360 259V440H0Z','#47392d'),
      path('M230 262Q233 275 161 284Q114 291 189 309T80 433H-38Q212 345 148 311T147 282T224 262Z','#ac7441'),
      path('M230 262Q227 276 157 285Q114 291 180 309T80 433H-38Q212 345 148 311T147 282T224 262Z',hatch));
    // Tavern gable, glowing windows and a lean-to against the hill.
    art.push(path('M173 211L211 160L239 168L239 149H252L252 175L275 180L295 225L281 224V260L223 271L179 261V219Z',ink,gold,1),
      path('M180 217L210 179L237 226V265L180 260Z','#7c4c31'),
      path('M239 224L280 218V257L239 265Z','#51372d'),
      path('M169 220L210 161L245 227L236 226L210 178L179 219Z',ink,gold,1.8),
      path('M211 162L275 180L295 225L245 227Z',hatch),
      stroke('M180 219L237 225M180 241L237 244L279 238M211 180V222M183 232H237L278 228M202 227V260M222 226V265M237 223L237 266M260 220V260M213 219L226 210M208 220L195 208',ink,3.8),
      stroke('M241 150Q230 133 246 119T231 90M248 150Q266 134 251 114T257 87','#edc58270',2),
      path('M205 264V243Q211 237 218 244V266Z','#e7a249'));
    for(const [x,y] of [[211,204],[192,248],[230,250],[250,248],[270,244]])windowLight(x,y);
    art.push(circle(211,261,40,coal),stroke('M209 243V264M215 242V264',ink,1.2));
    for(let i=0;i<29;i++)fir(i%2?rand()*80:290+rand()*70,346+rand()*80,60+rand()*161,ink);
    fir(45,291,180,ink);fir(330,313,189,ink);fir(100,276,88,ink);
    traveller(144,355,1.85);
  }
  function sanctuary(){
    moon(245,127,81);
    hillside(228,47,'#473c32',46);
    hillside(247,-35,'#25272a',62);
    art.push(path('M73 319L91 120L107 115L108 96L131 92L131 66L188 47L225 72L227 89L247 101L249 120L269 132L285 315Z',ink,gold,1.6),
      path('M131 98V66L188 47L189 75L216 87L216 111L233 118L234 314L75 315L93 123L108 117L110 103Z','#534437'),
      path('M188 48L216 77L217 89L227 96L225 72Z','#92633e'),
      path('M131 98V66L188 47L189 75L216 87L216 111L233 118L234 314L75 315L93 123L108 117L110 103Z',hatch),
      stroke('M110 101L191 81M90 123L217 99M91 130L218 107M188 47L197 314M165 58L167 86M145 60L146 90M106 127L91 310M226 115L233 313M192 116L232 130L264 142',ink,4),
      lines(12,i=>stroke('M88 '+(146+16*i)+'l110 -17 78 19M'+(120+(i%3)*26)+' '+(140+16*i)+'v16',ink,1.5)),
      path('M117 281L124 185L145 159L166 180L178 276Z',ink,gold),
      path('M124 277L131 190L145 171L160 184L171 272Z','#4a4136'),
      move(147,221,1,circle(0,0,20,'none',ink,6)+circle(0,0,20,'none',gold,1)+wheel(8,path('M-4-8L0-30L4-8Z',gold))+circle(0,0,9,ink,gold)),
      stroke('M205 136L223 139L224 151L206 147Z',ink,4),
      path('M206 136L223 139L224 150L206 147Z',ink),stroke('M225 149L206 146M274 211L267 134L248 121L247 104L225 90',pale,1.5));
    hillside(317,13,'#6d5038',0);hillside(338,-17,'#322c27',0);
    for(let i=0;i<13;i++)fir(i%2?rand()*73:274+rand()*80,326+rand()*48,120+rand()*170,ink);
    traveller(166,316,1.13);
  }
  function demon(){
    return path('M-6-10Q-16-9-13-24Q-9-15 0-17Q10-14 14-24Q14-10 6-9L5-5Q16 4 5 15L2 20L-6 14Q-14 6-5-5Z',ink,fire,1.1)+
      stroke('M-5-4L-13-3L-25 9L-19 6M-8 5L-20 13L-23 23M5-5L16-6L24 0M8 5L21 8L24 14M-4 13Q-7 20 3 21T2 35',ink,2.2)+
      stroke('M-5-12L-1-10M5-12L1-10',pale,1.3);
  }
  function sleeper(){
    art.push(circle(180,198,181,coal),move(180,202,1,circle(0,0,117,'none',gold)+circle(0,0,113,'none',gold,.5)+wheel(48,stroke('M0-118L0-135',gold,1.4))),
      path('M0 214L53 235L119 214H241L333 238L360 200V421H0Z',ink),
      twin(path('M181 145Q117 116 84 167Q21 129 93 47Q-1 67 21 164Q33 238 120 224L181 194Z',ink,gold,2)+
      path('M53 74Q-5 193 111 206Q56 188 52 146T53 74',shade)+
      lines(11,i=>group('rotate('+(-54+i*11)+' 102 130)',stroke('M28 142Q47 146 65 134','#9d744c',1.8)))+
      path('M181 120L145 99L142 130L116 110L120 143L78 155L92 220L78 245L108 247L133 302L180 325Z',shade,ink,4)+
      path('M179 129L125 153L97 149L115 172L100 161L101 192L135 206L175 261L151 198L172 177Z',ink)+
      path('M83 171L106 196L164 227L153 237L120 223L99 228Z',ink)+
      stroke('M109 212Q126 224 155 223M90 180L109 199L146 218M111 245L147 279L133 252L155 269L169 255M123 157L148 145L149 135L172 157M115 153L82 158L90 177',gold,1.5)+
      path('M99 236Q128 231 143 242L136 265L133 245Z',hatch)+
      path('M70 222Q69 310 167 330L145 299Q136 307 105 273L115 290Q88 281 70 222Z',ink,gold)+
      path('M158 278L175 290L180 278V316L168 310Z',ink)),
      path('M180 107L168 157L180 172L192 157Z',ink,gold),path('M180 193L161 256L180 269L199 256Z',ink,gold),
      stroke('M137 282Q180 291 223 282',ink,4),
      twin(stroke('M164 331Q158 352 115 347L80 366M159 334L133 373L90 387M161 337L141 363L152 382',fire,1.5)),
      circle(180,331,100,coal),move(180,330,1.64,demon()));
  }
  function fall(){
    art.push(path('M106 20L248 20L342 375H18Z','url(#lore-beam)'),
      twin(path('M0 204L52 147V160L70 177V316L89 364L0 392Z',ink,gold)+
        stroke('M53 170L54 295M62 181V280M26 192L68 198M13 167L64 183M74 311L2 344','#604633',4)+
        path('M76 282L103 259L105 200L124 183V259L137 266H90Z',ink)),
      move(180,309,1,group('scale(1 .405)',
        circle(0,0,131,ink,fire,4)+circle(0,0,122,'none',gold,2)+circle(0,0,92,'none',fire,5)+
        wheel(12,stroke('M-16-98L0-118L16-98L0-101ZM-22-81L0-41L22-81',pale,2.4))+
        circle(0,0,43,'none',gold,2)+circle(0,0,31,'none',fire,6))),
      circle(180,306,95,coal),move(180,302,.58,demon()),
      lines(45,i=>{const x=96+rand()*172;return stroke('M'+x+' '+(42+rand()*203)+'v'+(1+rand()*9),i%4?pale:ink,.85);}),
      move(174,151,1.35,group('rotate(-27)',
        path('M-19-2L-25-10L-24-20L-19-23L-14-21L-10-12L-11-8L-5-7L5-12L13-24L18-48L25-48L21-21L16-9L5 2L8 16L25 12L45 22L65 14L74 17L73 21L46 31L23 24L12 28L1 39L-15 58L-17 74L-23 84L-29 82L-26 72L-23 52L-16 30L-11 21L-20 8L-37 1L-42-21L-33-45L-27-43L-33-17L-29-7Z',ink,gold,1.2)+
        path('M-19-4Q-4-10-10-37L-14-61L-3-55L3-64L7-57L15-61Q9-6-5 3Z',shade,gold)+
        stroke('M-8-45Q-2-23-8-12M6-39Q3-16-3-8',gold,.8)+
        path('M-12-11L-8-15L-11-14L-9-23L-13-21L-15-26L-25-22L-29-16L-25-7Z')+
        stroke('M-12 13L4 6M-12 17L4 10M19-46L15-53M20-46L19-55M22-47L23-56M23-47L26-54M24-46L29-49M-33-45L-36-51M-31-45L-32-53M-30-45L-29-53M-28-43L-26-50M-28-43L-24-45',ink,1.35))),
      stroke('M56 362Q169 405 303 363M69 380Q194 419 288 379',gold));
  }
  function iron(){
    art.push(circle(180,186,148,coal),move(180,186,1,wheel(12,stroke('M0-108V-172M-8-107L-3-154M8-107L3-154',gold,1.4))),
      path('M20 419L19 335L119 276L107 240L92 162L97 91L180 63L263 91L268 162L253 240L241 276L341 335L340 419Z',ink,gold,2.4),
      twin(path('M180 64L98 91L103 161L180 198Z',shade,gold,1.7)+
        path('M180 75L112 100L120 136L171 158Z',ink,gold)+
        path('M117 103L154 88L121 115L125 131L150 145L131 127L175 92L163 150L124 132Z',hatch)+
        path('M91 153L166 183L175 220L144 192L97 179Z',ink,gold,2.4)+
        path('M98 161L163 186L173 203L162 191L121 177Z',fire,pale)+
        path('M180 214L96 189L112 254L153 292L180 323Z',shade,ink,2.4)+
        path('M110 197L157 214L158 248L126 262L119 248Z',hatch,gold)+
        lines(4,i=>stroke('M'+(118+i*10)+' '+(206+i*4)+'l5 '+(42-i*5),ink,4))+
        path('M178 203L161 221L166 298L178 306Z',ink,gold,1.3)+
        stroke('M103 265L116 301L180 342M92 271L102 304L181 351M46 320Q102 310 114 386',gold,2)+
        lines(5,i=>circle(152-i*10,307-i*8,2.7,gold))),
      path('M180 52L158 166L180 212L202 166Z',ink,gold,2),
      path('M180 108L172 154L180 188L188 154Z',fire,pale),
      twin(move(134,335,1,group('rotate(-13)',lines(5,i=>move(-i*34,0,1,
        path(i%2?'M-10-4H18V3H-10Z':'M-20 0L-14-11H12L21 0L12 11H-14ZM-11 0L-7 4H9L12 0L8-4H-7Z',ink,gold,2.5)))))+
        path('M148 335L155 326L166 332L160 340Z',fire,pale)+stroke('M150 345L127 377M150 321L118 274M159 350L158 371',fire,2)),
      circle(180,333,72,coal));
  }
  function pair(){
    moon(177,149,99);
    art.push(circle(177,149,81,ink,pale,1.5),
      move(177,149,1,wheel(16,path('M-4-85L0-119L4-85Z',pale))),
      twin(path('M0 0H43V122L28 134L43 150V318H0Z',ink,gold,1.2)+stroke('M34 54V121L18 135L34 151V303',gold,1.2)));
    hillside(291,-18,'#5c4734',54);hillside(299,42,'#302925',45);
    art.push(path('M43 419L50 294L63 249L107 228L113 199L98 178L96 154L116 122L148 118L168 136L170 158L159 165L168 181L158 183L155 202L139 211L135 230L160 245L175 286L202 407Z',ink,gold,2.4),
      path('M93 177L83 175L89 142L99 118L122 109L152 112L166 124L176 144L158 137L152 150L145 137L137 157L124 140L115 171L104 156L109 188L89 200Z'),
      path('M158 146L154 162L159 175L152 174L153 184L141 178L141 161L128 176L125 148Z',shade),
      stroke('M141 157L157 158L151 155M149 163L155 162M152 180L158 183M134 192L151 189M115 183L122 206L127 220M107 229L122 241L125 270L131 287L142 249L156 245M74 255Q98 258 104 274M93 268L106 296M75 296L97 309',gold,1.5),
      path('M122 243L137 263L134 281L112 268Z',hatch,gold),
      path('M143 281L127 289L132 299L138 299L148 283Z',hatch,gold),
      stroke('M127 239L134 293L143 238',gold,1.5),circle(134,294,6,ink,gold,2),
      path('M174 423L185 320L177 278L188 251L221 237L217 219L204 213L201 202L194 198L202 183L201 168L208 148L236 134L263 142L279 167L266 225L276 242L311 271L333 414Z',ink,pale,1.7),
      path('M258 171L263 205L270 217L263 226L276 243L269 216L281 197L282 214L294 193L280 158L267 147L244 140Z'),
      path('M203 176L222 165L227 187L241 193L223 215L210 204L208 190Z',shade),
      stroke('M198 197L207 200M204 181L220 178L214 181M208 185L217 184M204 205L216 204M233 164L232 187L246 204M228 189L243 216M264 215L263 184L252 167M224 227L216 217',gold,1.4),
      path('M237 233L193 244L200 263L221 282L262 267L284 250L271 226Z','#255256',gold,1.5),
      path('M192 240L210 233L237 237L242 227L274 224L252 247L214 250L199 254Z','#385e5d',pale,1.5),
      stroke('M213 258L238 253L268 239M214 268L249 259M204 283L216 342M231 289L253 362',gold),
      path('M256 262L280 254L336 287L305 281L355 333L336 329L351 351L309 323L288 292L255 278Z','#295358',gold),
      stroke('M236 391Q393 224 299 147L306 172M299 147L236 391',gold,3.8),
      stroke('M282 351L326 216M281 331L316 204M282 348L310 195',ink,3.1),
      path('M77 337L188 379L251 342L239 380L196 421L81 396Z',ink));
  }
  [road,sanctuary,sleeper,fall,iron,pair][page]();
  return `<svg viewBox="0 0 360 420" role="img" aria-label="${ironLegend[page][1]}" stroke-linejoin="round" stroke-linecap="round">
    <defs>
      <linearGradient id="lore-sky" x2="0" y2="1">
        <stop stop-color="#161b20"/><stop offset=".44" stop-color="#85623d"/><stop offset="1" stop-color="#261d18"/>
      </linearGradient>
      <linearGradient id="lore-beam" x2="0" y2="1">
        <stop stop-color="#ffdc99"/><stop offset="1" stop-color="#b6592022"/>
      </linearGradient>
      <linearGradient id="lore-moon" x2=".3" y2="1">
        <stop stop-color="#f8dfa7"/><stop offset="1" stop-color="#e99a54"/>
      </linearGradient>
      <radialGradient id="lore-coal"><stop stop-color="#ff8124c9"/><stop offset="1" stop-color="#b2270000"/></radialGradient>
      <radialGradient id="lore-glow"><stop stop-color="#ffc16ede"/><stop offset="1" stop-color="#ffc16e00"/></radialGradient>
      <pattern id="lore-hatch" width="4" height="6" patternUnits="userSpaceOnUse">
        <path d="M-1 6L5 0M-1 2L2-1M2 7L5 4" stroke="#181617" stroke-width="1" opacity=".6"/>
      </pattern>
      <clipPath id="lore-arch"><path d="M15 393V166Q15 56 180 14Q345 56 345 166V393Z"/></clipPath>
    </defs>
    <g clip-path="url(#lore-arch)">
      <path d="M0 0H360V420H0Z" fill="url(#lore-sky)"/>
      ${lines(50,()=>circle(rand()*351,rand()*196,rand()*1.3,pale))}
      ${art.join('')}
      <path d="M0 0H360V420H0Z" fill="url(#lore-hatch)" opacity=".37"/>
    </g>
    ${[1,.964].map(k=>group('translate(180 204) scale('+k+') translate(-180 -204)',
      stroke('M15 393V166Q15 56 180 14Q345 56 345 166V393Z',k===1?gold:'#c6a57999',1.3))).join('')}
    ${twin(stroke('M15 171L9 163L15 152L21 163ZM7 171V395L23 402H117M7 386L31 410L51 403M147 18Q38 47 17 111',gold,1.1)+
      path('M4 373L15 349L26 373L15 388Z',ink,gold)+path('M12 371L15 363L18 371L15 380Z',gold)+
      path('M139 403L148 397L157 403L148 408Z',gold))}
    ${path('M169 403L180 392L191 403L180 415Z',ink,gold)+path('M176 403L180 398L184 403L180 409Z',gold)}
  </svg>`;
}

function openLore(from=mode){
  menuFrom=from;
  show('lore','Двое в железе',`
    <div class="lore-book">
      <div class="lore-plate"></div>
      <div class="lore-leaf">
        <header><span>Двое в железе</span><span id="lore-count"></span></header>
        <article aria-live="polite" aria-atomic="true" tabindex="-1"></article>
        <aside id="lore-warning" hidden>Дальше откроется тайна Узника и Друга.</aside>
        <footer>
          <button id="lore-prev"></button>
          <button id="lore-next" class="primary"></button>
        </footer>
      </div>
    </div>`);
  const root=panel.querySelector('.lore-book'),plate=root.querySelector('.lore-plate');
  const article=root.querySelector('article'),prev=root.querySelector('#lore-prev'),next=root.querySelector('#lore-next');
  const close=panel.querySelector('.close');
  let current=0;
  function showLeaf(n){
    current=n;
    const [title,,body]=ironLegend[n],final=n===ironLegend.length-1,warning=n===ironLegend.length-2;
    root.dataset.leaf=n+1;
    root.querySelector('#lore-count').textContent=(n+1)+' / '+ironLegend.length;
    article.innerHTML=`<h3>${title}</h3>${body.map(line=>'<p>'+line+'</p>').join('')}`;
    root.querySelector('aside').hidden=!warning;
    plate.innerHTML=lorePlate(n);
    prev.textContent=n?'← Назад':'Закрыть';
    next.textContent=final?'С начала':warning?'Узнать тайну →':'Дальше →';
    if(warning)next.setAttribute('aria-describedby','lore-warning');
    else next.removeAttribute('aria-describedby');
    article.scrollTop=panel.scrollTop=0;
    if(n&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      plate.animate([{opacity:.35},{opacity:1}],{duration:270});
      article.animate([{opacity:.2,transform:'translateX(5px)'},{opacity:1,transform:'none'}],{duration:190});
    }
  }
  function forward(){showLeaf((current+1)%ironLegend.length);}
  prev.onclick=()=>current?showLeaf(current-1):back();
  next.onclick=forward;
  const keys=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    const k=e.code;
    if(k==='Tab'){
      e.preventDefault();e.stopPropagation();
      const controls=[prev,next,close],i=controls.indexOf(document.activeElement);
      controls[(i<0?(e.shiftKey?2:0):(i+(e.shiftKey?2:1))%3)].focus({preventScroll:true});
    }else if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End'].includes(k)){
      e.preventDefault();e.stopPropagation();
      const step=k.startsWith('Arrow')?30:k.startsWith('Page')?article.clientHeight*.8:article.scrollHeight;
      article.scrollTop+=(k.endsWith('Up')||k==='Home')?-step:step;
    }else if(['ArrowRight','ArrowLeft','Enter','Space'].includes(k)){
      e.preventDefault();e.stopPropagation();
      if(e.repeat)return;
      if(k==='ArrowRight')forward();
      else if(k==='ArrowLeft'){if(current)showLeaf(current-1);}
      else if(e.target.matches('button'))e.target.click();
      else forward();
    }
  };
  root.onclick=e=>{if(!e.target.closest('button'))article.focus({preventScroll:true});};
  root.onkeydown=close.onkeydown=keys;
  showLeaf(0);article.focus({preventScroll:true});
}
