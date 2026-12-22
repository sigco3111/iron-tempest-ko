// Each plan has four lines of five hand-placed terrain groups, north first.
// The unoccupied row and column between groups form connected service roads.
const groups={
  '.':'.../.../...', b:'.B./.B./.B.', a:'BBB/.../...', d:'.../.../BBB',
  l:'B../B../BBB', r:'..B/..B/BBB', u:'BBB/B../B..', v:'BBB/..B/..B',
  h:'.../BSB/...', i:'.B./.S./.B.', k:'.S./BBB/.S.', s:'.S./.S./.S.',
  t:'S../.B./..S', x:'..S/.B./S..', w:'WWW/WWW/WWW', p:'WW./WW./...',
  q:'.WW/.WW/...', f:'FFF/FFF/FFF', g:'.F./FBF/.F.', c:'BBB/BBB/BBB',
  o:'B.B/.../B.B', e:'SSS/.../...', m:'.../WWW/...', n:'.W./.W./.W.'
}

const sectors=[
  ['port',[
    ['방파제','pua vq','wlh rw','wc. cw','pv. uq'],
    ['끊어진 다리의 부두','qvm up','bww hb','rl. vr','fm. mf'],
    ['조수 창고','cl. rc','mhm hm','uqi pl','bf. gb'],
    ['두 수문의 위기','pwn wq','ub. bv','lws wr','hu. vd'],
    ['마지막 선석','wk. kw','dwm wa','cbh bc','pr. lq']
  ]],
  ['city',[
    ['큰길의 아침 안개','cbi bc','u.. vr','lck ur','cl. rc'],
    ['교차로 봉쇄','our vo','clh rc','..b ..','uv. uv'],
    ['모퉁이 돌파','uvl ru','rci vl','d.r ca','lv. ur'],
    ['순환도로 교차점','cc. cc','ukd kv','lka kr','lc. cr'],
    ['광장 역습','hvh uh','cs. sc','rna ml','ko. ok']
  ]],
  ['dunes',[
    ['모래 바다의 초소','g.a .g','fpt .r','l.h qf','od. .p'],
    ['메마른 강바닥','t.m mf','pm. .x','g.b mp','xn. .l'],
    ['바람이 깎은 협곡','sc. cs','ui. bv','lsf sr','cf. gc'],
    ['오아시스 매복','fgl wr','wp. gf','fvh qw','bg. lf'],
    ['노을의 요새','dek ea','ui. iv','hck ch','tl. rx']
  ]],
  ['snow',[
    ['얼어붙은 호수 전선','fww fg','ml. rw','qkh pf','fg. qw'],
    ['얼음강 나루터','gns nf','wn. nw','mwa wm','fu. vg'],
    ['자작나무 비탈길','fgb sf','gxt fg','fps xf','ft. gf'],
    ['눈사태 방어선','esk se','ww. ww','rhg hl','ns. sn'],
    ['극야 레이더 기지','lci cr','fgk gf','swh ws','gl. rf']
  ]],
  ['forest',[
    ['소나무 숲 검문소','ffh ff','gbl ff','ff. ig','fl. rf'],
    ['숲속 지하 수로','fnf gp','gmq nf','wnf fg','fg. pw'],
    ['사냥터의 메아리','ftg xf','if. fi','gfk fg','xf. ft'],
    ['벌목 야영지','cfg fc','ufb fv','gcs cg','ff. ff'],
    ['능선 포위전','esf se','tfk fx','ghi hg','fl. rf']
  ]],
  ['foundry',[
    ['광재 야적장','tch cx','cl. vr','xsi st','hr. lh'],
    ['용강 작업교','wnk nw','ss. ss','mwk wm','cb. bc'],
    ['용광로의 그림자','isi si','chc hc','b.i .b','sk. ks'],
    ['고철 미로','xrt lx','tiv it','xlk rx','tg. gx'],
    ['주조 공장 중심부','ekc ke','si. is','ckh kc','sd. ds']
  ]],
  ['tunnel',[
    ['북쪽 구역 입구','ss. ss','csb sc','is. si','sb. bs'],
    ['측면 통로 교전','sev es','il. ri','ssh ss','cr. lc'],
    ['나선형 경사로','uvk uv','ssl rs','rci cl','ls. sr'],
    ['지하 깊은 곳의 요새','eis ie','csk sc','isb si','sh. hs'],
    ['새벽의 출구','ks. sk','cek ec','ith xi','kl. rk']
  ]]
]

// Final mission of each sector, [column,row] on an open approach to the player.
const leadSlots=[[9,12],[12,13],[8,12],[11,12],[8,13],[12,12],[10,12]]
export const LEVELS=sectors.flatMap(([theme,stages],zone)=>stages.map(([name,...lines],stage)=>{
  const index=zone*5+stage
  const grid=Array.from({length:21},()=>Array(21).fill('.'))
  lines.forEach((line,r)=>[...line.replace(' ','')].forEach((key,c)=>{
    groups[key].split('/').forEach((row,j)=>{
      grid[2+r*4+j].splice(1+c*4,3,...row)
    })
  }))
  if(index===0){
    // Containers framing the sightline, with gaps for side attacks.
    for(const r of [10,11,14,15]) for(const c of [8,12]) grid[r][c]='B'
  }
  for(const c of [9,10,11]) grid[18][c]='B'
  grid[19][9]=grid[19][11]='B'
  grid[19][10]='H'
  const level={name,theme,grid,seed:431+index*269,total:5+Math.floor(index/3)+(stage===4?2:0)}
  if(stage===4)level.leadSlot=leadSlots[zone]
  return level
}))
