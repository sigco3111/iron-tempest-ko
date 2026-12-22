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
    ['防波堤','pua vq','wlh rw','wc. cw','pv. uq'],
    ['断桥码头','qvm up','bww hb','rl. vr','fm. mf'],
    ['潮汐仓库','cl. rc','mhm hm','uqi pl','bf. gb'],
    ['双闸危机','pwn wq','ub. bv','lws wr','hu. vd'],
    ['最后泊位','wk. kw','dwm wa','cbh bc','pr. lq']
  ]],
  ['city',[
    ['长街晨雾','cbi bc','u.. vr','lck ur','cl. rc'],
    ['十字封锁','our vo','clh rc','..b ..','uv. uv'],
    ['折角突围','uvl ru','rci vl','d.r ca','lv. ur'],
    ['环城路口','cc. cc','ukd kv','lka kr','lc. cr'],
    ['广场反攻','hvh uh','cs. sc','rna ml','ko. ok']
  ]],
  ['dunes',[
    ['沙海孤哨','g.a .g','fpt .r','l.h qf','od. .p'],
    ['干涸河床','t.m mf','pm. .x','g.b mp','xn. .l'],
    ['风蚀峡谷','sc. cs','ui. bv','lsf sr','cf. gc'],
    ['绿洲伏击','fgl wr','wp. gf','fvh qw','bg. lf'],
    ['落日堡垒','dek ea','ui. iv','hck ch','tl. rx']
  ]],
  ['snow',[
    ['冻湖前线','fww fg','ml. rw','qkh pf','fg. qw'],
    ['冰河渡口','gns nf','wn. nw','mwa wm','fu. vg'],
    ['白桦坡道','fgb sf','gxt fg','fps xf','ft. gf'],
    ['雪崩防线','esk se','ww. ww','rhg hl','ns. sn'],
    ['极夜雷达站','lci cr','fgk gf','swh ws','gl. rf']
  ]],
  ['forest',[
    ['松林哨卡','ffh ff','gbl ff','ff. ig','fl. rf'],
    ['林间暗渠','fnf gp','gmq nf','wnf fg','fg. pw'],
    ['猎场回声','ftg xf','if. fi','gfk fg','xf. ft'],
    ['伐木营地','cfg fc','ufb fv','gcs cg','ff. ff'],
    ['山脊合围','esf se','tfk fx','ghi hg','fl. rf']
  ]],
  ['foundry',[
    ['炉渣堆场','tch cx','cl. vr','xsi st','hr. lh'],
    ['钢水栈桥','wnk nw','ss. ss','mwk wm','cb. bc'],
    ['高炉阴影','isi si','chc hc','b.i .b','sk. ks'],
    ['废铁迷阵','xrt lx','tiv it','xlk rx','tg. gx'],
    ['铸造核心','ekc ke','si. is','ckh kc','sd. ds']
  ]],
  ['tunnel',[
    ['北线入口','ss. ss','csb sc','is. si','sb. bs'],
    ['侧洞交火','sev es','il. ri','ssh ss','cr. lc'],
    ['回旋匝道','uvk uv','ssl rs','rci cl','ls. sr'],
    ['深层要塞','eis ie','csk sc','isb si','sh. hs'],
    ['破晓出口','ks. sk','cek ec','ith xi','kl. rk']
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
