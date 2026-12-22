import './ui.css'
import './mobile.css'
import hero from '../assets/hero.webp'
import arrow from '../assets/icons/arrow-right.svg'
import back from '../assets/icons/chevron-left.svg'
import mapIcon from '../assets/icons/map.svg'
import settingsIcon from '../assets/icons/settings-2.svg'
import keys from '../assets/icons/keyboard.svg'
import sound from '../assets/icons/volume-2.svg'
import silent from '../assets/icons/volume-x.svg'
import expand from '../assets/icons/expand.svg'
import shrink from '../assets/icons/shrink.svg'
import check from '../assets/icons/check.svg'
import headphones from '../assets/icons/headphones.svg'
import retry from '../assets/icons/rotate-ccw.svg'
import shield from '../assets/icons/shield.svg'
import pauseIcon from '../assets/icons/pause.svg'

import {controls,bindTouch,briefing} from './mobile-ui.js'
import sightIcon from '../assets/icons/crosshair.svg'

const mobile=typeof __MOBILE__!=='undefined'&&__MOBILE__
const models={t72:'T‑72B3M',t80:'T‑80BVM',t90:'T‑90M',t14:'T‑14'}
const number = n => String(n).padStart(2,'0')
const button = (key,text,icon='',kind='') =>
  `<button type="button" data-do="${key}" class="${kind}">${icon}<span>${text}</span></button>`
const primary = (key,text) => button(key,text,arrow,'it-primary')
const round = (key,text,icon) => `<button type="button" data-do="${key}" aria-label="${text}" title="${text}" class="it-icon">${icon}</button>`
const clamp = x => Math.min(1,Math.max(0,x))
const tau = Math.PI*2

export function createUI(root,levels,actions) {
  root.classList.add('it-ui')
  if(mobile) root.classList.add('it-mobile')
  const resetTouch=mobile?bindTouch(root,actions):null
  const $ = selector => root.querySelector(selector)
  let screen, sub, selected=0, focus=0, cleared=[], opts, volume=.8
  let panel, returnFocus, damageYaw=0, hudCanvas, mapCanvas, hitUntil=0, flashUntil=0, msgUntil=0, message=''
  root.style.setProperty('--hero',`url("${hero}")`)
  function view(name,html) {
    resetTouch?.()
    if(mobile) terrain=mapState=sightState=touchKeys=null
    sub=''
    screen=name
    root.dataset.view=name
    root.innerHTML=html
    panel=$('.it-panel')
  }
  function fullscreenButton(compact) {
    const active=document.fullscreenElement||(mobile&&document.webkitFullscreenElement)
    if(mobile&&!active&&(navigator.standalone||matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches)) return ''
    const el=document.documentElement
    const help=mobile&&!active&&!(document.fullscreenEnabled!==false&&el.requestFullscreen||
      document.webkitFullscreenEnabled!==false&&el.webkitRequestFullscreen)
    return (compact?round:button)(help?'fullscreenHelp':'fullscreen',
      help?'全屏指南':active?'退出全屏':mobile?'进入全屏':'全屏',active?shrink:expand)
  }
  function fullscreenHelp() {
    if(!mobile||sub||!['home','pause'].includes(screen)) return
    overlay('fullscreenHelp','全屏指南',`<div class="it-options">
      <h3>用浏览器收起工具栏</h3>
      <p>当前页面无法直接切换全屏。使用 iPhone Safari 时，打开地址栏的页面菜单，选择「隐藏工具栏」。其他浏览器可在菜单中查找全屏选项。</p>
      <p>如果游戏有固定网址，可在 Safari 中点「分享」→「添加到主屏幕」，开启「作为网页 App 打开」，再从主屏幕启动。</p>
      <p>使用局域网临时分享时，关闭启动器会让扫码链接失效。</p>
    </div>`)
  }
  function corner() {
    return round('mute',opts.volume?'静音':'开启声音',opts.volume?sound:silent)+fullscreenButton(true)
  }
  function refreshCorner() {
    if($('.it-corner')) $('.it-corner').innerHTML=corner()
    if(mobile&&screen==='pause') {
      $('.it-interlude [data-do^=fullscreen]')?.remove()
      $('.it-interlude').insertAdjacentHTML('beforeend',fullscreenButton(false))
    }
  }
  document.addEventListener('fullscreenchange',refreshCorner)
  if(mobile) document.addEventListener('webkitfullscreenchange',refreshCorner)
  function menu(index,record,options) {
    selected=index
    cleared=[...record]
    opts={...options}
    if(opts.volume) volume=opts.volume
    sub=''
    const l=levels[index]
    view('home',`
      <div class="it-corner">${corner()}</div>
      <div class="it-title"><h1>钢铁雷雨</h1><div class="it-en"><i></i>IRON TEMPEST<i></i></div></div>
      <nav class="it-nav">
        <div class="it-mission"><strong>${number(index+1)}<small> / ${levels.length}</small></strong><span>${l.name}</span><em>${zones[l.theme]}</em></div>
        ${primary('start','开始战斗')}
        ${button('levels','选择关卡',mapIcon)}
        ${button('settings','作战设置',settingsIcon)}
        ${button('guide','操作指南',mobile?sightIcon:keys)}
      </nav>`)
  }
  function overlay(key,title,html) {
    returnFocus=document.activeElement
    sub=key
    const box=document.createElement('section')
    box.className='it-panel'
    box.innerHTML=`<div class="it-inner"><header>${button('back','返回',back)}<h2>${title}</h2></header>${html}</div>`
    panel?.remove()
    for(const el of root.children) el.inert=true
    root.append(box)
    panel=box
    panel.querySelector('button').focus({preventScroll:true})
  }
  function onEscape() {
    if(!sub) return false
    panel.remove()
    panel=null
    for(const el of root.children) el.inert=false
    sub=''
    refreshCorner()
    returnFocus?.focus({preventScroll:true})
    return true
  }
  function settings() {
    const metrics=actions.metrics
    const choices=(key,items,current=opts[key])=>`<div class="it-choices">${items.map(([value,label])=>
      `<button data-do="opt" data-key="${key}" data-value="${value}" aria-pressed="${current===value}">${label}</button>`).join('')}</div>`
    const line=(label,body)=>`<div class="it-row"><b>${label}</b>${body}</div>`
    const slider=(key,title,low=0,high=1)=>line(title,`<input aria-label="${title}" type="range" min="${low}" max="${high}" step="0.01" data-setting="${key}" value="${opts[key]}"><output>${Math.round(opts[key]*100)}%</output>`)
    overlay('settings','作战设置',`<div class="it-options">
      ${line('声场',choices('mode',[['headphones','耳机 · AirPods'],['speakers','音箱'],['night','夜间']]))}
      ${slider('volume','总音量')}${slider('music','配乐')}${slider('sfx','战斗音效')}
      <div class="it-audition"><select aria-label="试听战区">${Object.entries(zones).map(([key,name])=>`<option value="${key}" ${levels[selected].theme===key?'selected':''}>${name}</option>`).join('')}</select>
      <small>左远炮 → 右近炮 → 主炮</small>${button('preview','试听空间音效',headphones,'it-preview')}</div>
      ${slider('sensitivity','瞄准灵敏度',.3,2)}
      ${slider('scopeSensitivity','开镜灵敏度',.3,1.5)}
      ${mobile?line('点按瞄准',choices('tapAim',[[true,'开'],[false,'关']])):''}
      ${line('镜头震动',choices('shake',[[true,'开'],[false,'关']]))}
      ${line('画质',choices('quality',mobile?[['ultra','清晰'],['high','均衡'],['low','省电']]:[['ultra','极高'],['high','高'],['low','轻量']]))}
      <p>${mobile?'画质在下次进入战场时生效。清晰模式支持摄影景深，发热或卡顿时可切换为省电。':'极高画质最多渲染 4K 像素量，适合高性能显卡。画质变更在下次载入关卡时生效。战斗中按 F 进入战地摄影，高和极高画质可调景深。'}</p>
      ${metrics?`<p>本站按日匿名汇总访问、开局、通关、战斗时长及手机端占比。${metrics.blocked?'浏览器隐私设置已关闭统计。':'可在此关闭本机统计。'}</p>
      ${metrics.blocked?'':line('匿名统计',choices('metrics',[[true,'开'],[false,'关']],metrics.enabled))}`:''}
    </div>`)
  }
  function guide() {
    const rows=mobile?[
      ['左摇杆','按住左下区拖动，上下进退，左右转向。滑出圆盘不停驶，松手回中'],
      ['点按瞄准','轻点可见敌车对准一次，滑动微调，再手动开火。可在作战设置中关闭'],
      ['滑动画面','左右转炮，上滑抬高，下滑压低。回正键对齐车头并恢复初始仰角'],
      ['开火','点按单发，按下时确定方向。按住连射，拖动微调'],
      ['开镜','放大观察，对准敌车查看距离和装甲'],
      ['白热','开启热成像，再点切回光学镜'],
      ['小地图','点按展开，再点收起'],
      ['战地摄影','暂停后进入，单指环绕，双指推拉']
    ]:[
      ['W / S','前进 / 倒车'],['A / D','向左 / 向右转动车体'],['鼠标 / 方向键','左右转炮，上抬下压'],['Q','对齐车头并恢复初始仰角'],
      ['左键 / 空格','开火'],['按住右键','炮手镜 · 对准敌车辨识车型与距离'],['T','切换光学 / 白热模式'],['按住 Tab','展开战术地图'],['Esc / P','暂停 / 继续'],
      ['F','战地摄影 · 冻结战场 / 返回战斗'],['拖动 / 滚轮','摄影时环绕 / 推拉，也可用方向键和 + −'],['H','摄影时隐藏或显示工具栏'],
    ]
    overlay('guide','操作指南',`<div class="it-options"><h3>守住基地，消灭所有敌军。</h3>
      ${rows.map(([key,text])=>`<div class="it-row"><kbd>${key}</kbd>${text}</div>`).join('')}
      <p>准星固定在画面中央，对准敌车时变红。开镜后小幅移动即可细瞄，可在作战设置中单独调整开镜灵敏度。</p>
      ${mobile?'':`<p>M1E3 炮手镜可辨识 ${Object.values(models).join('、')}。准星对准无遮挡的敌车时，右侧显示车型、距离和剩余装甲。</p><p>鼠标未锁定时，按住 Shift 将指针移回画面中间，松开后继续瞄准。</p>`}${legend()}</div>`)
  }
  function legend(compact=false) {
    if(compact) return '<div class="it-legend"><span>我方</span><span>基地</span><span>敌军</span><span>补给</span><small>护 · 防护　修 · 修复　升 · 加速装填</small></div>'
    return '<div class="it-legend"><span>我方战车</span><span>基地</span><span>敌军</span><span>补给</span><small>护 · 短时防护　修 · 修复战车和基地　升 · 加速装填</small><small>棕 · 砖墙　灰 · 钢墙　蓝 · 水域　绿 · 林地</small></div>'
  }
  function change(patch) {
    opts={...opts,...patch}
    if(opts.volume) volume=opts.volume
    actions.change({...opts})
  }
  root.addEventListener('input',e=>{
    if(e.target.dataset.lens){
      actions.lens(e.target.dataset.lens,Number(e.target.value))
      return
    }
    const key=e.target.dataset.setting
    if(!key) return
    const v=Number(e.target.value)
    e.target.nextElementSibling.textContent=Math.round(v*100)+'%'
    change({[key]:v})
  })
  root.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b) return
    const {do:key,key:prop,value}=b.dataset
    if(!key) return
    switch(key) {
      case 'start': actions.start(selected); break
      case 'deploy': actions.start(focus); break
      case 'next': actions.start(selected+1); break
      case 'back': onEscape(); break
      case 'levels': selectLevels(); break
      case 'filter': listLevels(value==='final',focus); break
      case 'choose': previewLevel(+value); break
      case 'settings': settings(); break
      case 'guide': guide(); break
      case 'fullscreenHelp': fullscreenHelp(); break
      case 'mute': change({volume:opts.volume?0:volume});refreshCorner();break
      case 'preview': actions.preview($('.it-audition select').value); break
      case 'opt':
        if(prop==='metrics')actions.metrics.setEnabled(value==='true')
        else change({[prop]:typeof opts[prop]==='boolean'?value==='true':value})
        for(const el of b.parentNode.children) el.setAttribute('aria-pressed',el===b)
        break
      default: actions[key]?.()
    }
  })
  const finales=levels.map((l,i)=>l.theme!==levels[i+1]?.theme?i:-1).filter(i=>i>=0)
  function selectLevels() {
    overlay('levels','选择关卡',`<div class="it-levels">
      <div class="it-roster"><div class="it-choices it-filters" role="group" aria-label="关卡范围">
        <button data-do="filter" data-value="all">全部 ${levels.length}</button>
        <button data-do="filter" data-value="final">终局 ${finales.length}</button>
      </div><div class="it-list"></div></div>
      <div class="it-select"><div class="it-summary" aria-live="polite"></div><canvas width="504" height="504"></canvas>${primary('deploy','开始战斗')}</div>
      </div>`)
    listLevels(false,selected)
  }
  function listLevels(finalOnly,index) {
    let list=''
    for(const b of root.querySelectorAll('.it-filters button'))
      b.setAttribute('aria-pressed',(b.dataset.value==='final')===finalOnly)
    levels.forEach((l,i)=>{
      if(finalOnly&&!finales.includes(i))return
      if(!finalOnly&&(!i||levels[i-1].theme!==l.theme))list+=`<h3>${zones[l.theme]}</h3>`
      const label=finalOnly?`<span>${finaleNames[l.theme]}</span><small>${l.name}</small>`:l.name
      list+=`<button data-do="choose" data-value="${i}"><b>${number(i+1)}</b>${label}${cleared.includes(i)?'<em>已通过 '+check+'</em>':''}</button>`
    })
    $('.it-list').innerHTML=list
    previewLevel(finalOnly?finales.find(i=>levels[i].theme===levels[index].theme):index)
    $('.it-list [aria-pressed=true]').scrollIntoView({block:'nearest'})
  }
  function previewLevel(i) {
    focus=i
    const l=levels[i]
    for(const b of root.querySelectorAll('.it-list button')) b.setAttribute('aria-pressed',+b.dataset.value===i)
    $('.it-summary').innerHTML=`<b>${number(i+1)} · ${l.name}</b><span>敌军 ${l.total} 辆</span>`
    drawMap($('.it-select canvas'),l.grid)
  }
  function photo(camera,quality,time) {
    const lens=(prop,name,max,step)=>`<label>${name}<input type="range" data-lens="${prop}" min="0" max="${max}" step="${step}" value="${camera[prop]}"><output></output></label>`
    view('photo',`<section class="it-photo" aria-label="战地摄影">
      <header><strong>战地摄影</strong><time>${number(Math.floor(time/60))}:${number(Math.floor(time%60))}</time><span>${mobile?'单指环绕　双指推拉':'拖动环绕　滚轮推拉　H 隐藏'}</span></header>
      <div class="it-film"><output class="it-orbit"></output>
        ${(mobile?quality!=='ultra':quality==='low')?'':lens('focus','对焦距离',50,.5)+lens('aperture','景深强度',1,.01)}
        ${button('savePhoto','保存 PNG')}${button('leavePhoto',mobile?'返回战斗':'F　返回战斗')}
      </div></section>`)
  }
  function photoReadout(camera) {
    $('.it-orbit').textContent=camera.distance.toFixed(1)+' m　'+String((Math.round(camera.yaw*360/tau)%360+360)%360).padStart(3,'0')+'°'
    const focus=$('[data-lens=focus]')
    if(focus) {
      focus.nextElementSibling.textContent=camera.focus?camera.focus.toFixed(1)+' m':'车体'
      $('[data-lens=aperture]').nextElementSibling.textContent=Math.round(camera.aperture*100)+'%'
    }
  }
  function togglePhoto() {
    const bar=$('.it-photo')
    bar.hidden=!bar.hidden
  }
  function photoError() {
    if(screen==='photo') $('[data-do=savePhoto] span').textContent='保存失败，重试'
  }
  function recovering() {
    view('recovering',`<div class="it-interlude"><h2>战斗已暂停</h2>
      <p>正在等待图形服务恢复，当前战局已保留。</p>${button('home','返回主菜单',back)}</div>`)
  }
  function pause() {
    view('pause',`<div class="it-interlude">
      <small>${number(selected+1)} · ${levels[selected].name}</small><h2>战斗暂停</h2>
      ${primary('resume','继续战斗')}${mobile?button('enterPhoto','战地摄影',sightIcon):''}${button('restart','重新开始',retry)}
      ${button('settings','作战设置',settingsIcon)}${button('guide','操作指南',mobile?sightIcon:keys)}${button('home','返回主菜单',back)}${mobile?fullscreenButton(false):''}
    </div>`)
  }
  function result(win,s) {
    const last=selected===levels.length-1
    if(win && !cleared.includes(selected)) cleared=[...cleared,selected]
    const complete=cleared.length===levels.length
    view('result',`<div class="it-interlude">
      <small>${number(selected+1)} · ${levels[selected].name}</small>
      <h2>${win?(complete?'全线通关':'战斗胜利'):'战斗失利'}</h2>
      <p>${win?'区域肃清':s.base.hp<=0?'基地已被摧毁':'战车已被击毁'}　击毁 ${s.kills} / ${s.total}　${Math.floor(s.time/60)}:${number(Math.floor(s.time%60))}<span hidden><br>正在等待图形服务恢复…</span></p>
      ${win?primary(last||complete?'home':'next',last||complete?'返回主菜单':'下一关'):primary('restart','重新开始')}
      ${win?button('restart','再次挑战',retry):''}
      ${button('settings','作战设置',settingsIcon)}
      ${!win||(!last&&!complete)?button('home','返回主菜单',back):''}
    </div>`)
  }
  function resultWaiting(waiting) {
    $('.it-interlude p span').hidden=!waiting
    for(const b of root.querySelectorAll('[data-do=restart],[data-do=next]'))b.disabled=waiting
  }
  function loading(index) {
    selected=index
    if(mobile) {
      view('loading','')
      const level=levels[index]
      briefing(root,level.name,`${zones[level.theme]}　${number(index+1)} / ${levels.length}　敌军 ${level.total} 辆`,button('home','返回主菜单',back))
      return
    }
    view('loading',`<div class="it-interlude"><small>${zones[levels[index].theme]}</small>
      <h2>${levels[index].name}</h2><p>正在载入战场…</p></div>`)
  }
  function progress(fraction,label) {
    if(screen!=='loading') return
    $('.it-stage span').textContent=label
    $('.it-stage output').textContent=Math.round(fraction*100)+'%'
    $('progress').value=fraction
  }
  function previewLoading(busy,error) {
    const b=$('.it-preview')
    if(!b) return
    b.disabled=busy
    b.querySelector('span').textContent=busy?'载入音效中…':error||'试听空间音效'
  }
  function error(text) {
    view('error','<div class="it-interlude"><h2>无法进入战场</h2><p></p>'+button('home','返回主菜单',back)+'</div>')
    $('.it-interlude p').textContent=text
  }
  let lastMap=0, lastText=0, pulses=[]
  let terrain, mapState, sightState, touchKeys
  function same(previous,next) {
    return previous?.length===next.length&&next.every((v,i)=>v===previous[i])
  }
  function set(el,key,value) {
    if(!mobile||el[key]!==value) el[key]=value
  }
  function css(el,key,value) {
    if(!mobile||el.style.getPropertyValue(key)!==value) el.style.setProperty(key,value)
  }
  function playing(index) {
    selected=index
    sub=''
    pulses=[]
    hitUntil=flashUntil=msgUntil=lastMap=lastText=0
    view('battle',`<canvas class="it-sight"></canvas>
      <div class="it-optics" hidden>
        <div class="it-channel"><b>M1E3</b><strong></strong>${mobile?'':'<small>[T] 切换</small>'}</div>
        <div class="it-ranging" hidden><b></b><strong></strong><small></small><i></i></div>
      </div>
      <div class="it-wave"></div><div class="it-pause">${round('pause','暂停',pauseIcon)}</div>
      <div class="it-danger">敌车逼近基地</div><div class="it-msg"></div>
      <div class="it-armor"><div class="it-speed"><b>M1E3</b><span></span><small></small></div>
        <div class="it-life">车体<meter min="0" max="1"></meter><b></b></div>
        <div class="it-life">基地<meter min="0" max="1"></meter><b></b></div>
        <div class="it-load">主炮<i></i><b></b></div>
        <div class="it-shield">${shield}<span></span></div>
      </div>
      <div class="it-map" ${mobile?'data-touch="map" role="button" aria-label="战术地图"':''}><canvas width="504" height="504"></canvas>${legend(mobile)}${mobile?'':'<small><b>N　北</b>TAB　战术地图</small>'}</div>${mobile?controls:''}`)
    hudCanvas=$('.it-sight')
    mapCanvas=$('.it-map canvas')
    if(mobile) touchKeys={zoom:$('[data-touch=zoom]'),thermal:$('[data-touch=thermal]'),map:mapCanvas.parentElement}
  }
  function event(e) {
    const now=performance.now()
    let text=''
    if(mobile&&e.type==='block') mapState=null
    if(e.type==='shot') pulses.push({x:e.x,z:e.z,own:e.player,at:now})
    if(e.type==='damage'&&e.target==='base') text='基地受损'
    if(e.type==='damage' && e.target==='player') { flashUntil=now+650;damageYaw=e.yaw }
    if(e.type==='impact' && e.player && e.kind==='tank') hitUntil=now+190
    if(e.type==='kill') { text='敌车击毁'; hitUntil=now+330 }
    if(e.type==='pickup'||e.type==='optic') text=e.label
    if(e.type==='wave') text=`第 ${e.wave} 波敌军进入战区`
    if(e.type==='warning') text='敌军增援即将抵达'
    if(text) { message=text; msgUntil=now+1650 }
  }
  function hud(s,{zoom,map,aim,thermal,target,fov}) {
    if(screen!=='battle') return
    if(mobile) {
      for(const [key,state] of [['zoom',zoom],['thermal',thermal],['map',map]]) {
        const el=touchKeys[key]
        if(el.getAttribute('aria-pressed')!==String(!!state)) el.setAttribute('aria-pressed',!!state)
      }
    }
    const now=performance.now(),p=s.player
    const w=root.clientWidth,h=root.clientHeight
    if(w<1||h<1) return
    const d=Math.min(devicePixelRatio,2)
    if(hudCanvas.width!==Math.round(w*d)||hudCanvas.height!==Math.round(h*d)) {
      hudCanvas.width=Math.round(w*d);hudCanvas.height=Math.round(h*d)
    }
    const halfFov=Math.atan(Math.tan((fov??(zoom?23:62))*Math.PI/360)*w/h)
    const visible=mobile?Math.cos(halfFov):.78
    const yaw=aim??p.aim, hit=hitUntil>now, flash=clamp((flashUntil-now)/650)
    const angles=[]
    for(const e of s.enemies) {
      const dx=e.x-p.x,dz=e.z-p.z
      if(dx*dx+dz*dz>48*48) continue
      const a=Math.atan2(dx,-dz)-yaw
      if(Math.cos(a)<=visible) angles.push(a)
    }
    // Narrow screens omit the compass. Heading still affects damage and threat arcs.
    const sight=mobile&&[w,h,d,zoom,!!target,w>=500||flash?yaw:0,hit,flash,damageYaw,p.reload,p.reloadTime,...angles]
    if(!mobile||!same(sightState,sight)) {
      sightState=sight
      const c=hudCanvas.getContext('2d')
      c.setTransform(d,0,0,d,0,0)
      c.clearRect(0,0,w,h)
      const scale=Math.min(2.4,Math.max(1,Math.min(w/1440,h/900)))
      c.save()
      c.scale(scale,scale)
      drawSight(c,w/scale,h/scale,yaw,zoom,p,hit,flash,damageYaw,!!target)
      c.restore()
      for(const a of angles) {
        c.beginPath()
        c.arc(w/2,h/2,Math.min(w,h)*.29,a-Math.PI/2-.046,a-Math.PI/2+.046)
        c.strokeStyle='#ff614fd9';c.lineWidth=3*scale;c.stroke()
      }
    }
    if(now-lastMap>65 || mapCanvas.parentElement.classList.contains('it-big')!==!!map) {
      mapCanvas.parentElement.classList.toggle('it-big',!!map)
      pulses=pulses.filter(p=>now-p.at<720)
      if(mobile) {
        const state=[halfFov,p.x,p.z,p.yaw,yaw,p.hp,s.enemies.length,s.pickups.length,s.shells.length,pulses.length]
        for(const e of s.enemies) state.push(e.x,e.z,e.yaw,e.aim,e.hp)
        for(const item of s.pickups) state.push(item.x,item.z,item.kind)
        for(const shell of s.shells) state.push(shell.x,shell.z,shell.player)
        if(!terrain) {
          terrain=document.createElement('canvas')
          terrain.width=mapCanvas.width
          terrain.height=mapCanvas.height
        }
        if(!mapState) {
          drawTerrain(mapCanvas,s.grid,s)
          terrain.getContext('2d').drawImage(mapCanvas,0,0)
        }
        if(pulses.length||!same(mapState,state)) drawMap(mapCanvas,s.grid,s,pulses,now,halfFov,terrain,yaw)
        mapState=state
      } else drawMap(mapCanvas,s.grid,s,pulses,now,halfFov,null,yaw)
      lastMap=now
    }
    const optics=$('.it-optics')
    set(optics,'hidden',!zoom||!!map)
    if(zoom&&!map) {
      const channel=$('.it-channel strong')
      const mode=thermal?'白热':'光学'
      if(channel.textContent!==mode) channel.textContent=mode
      const readout=$('.it-ranging')
      set(readout,'hidden',!target)
      if(target) {
        const distance=Math.round(target.distance)+' m'
        if(readout.children[0].textContent!==models[target.type]) readout.children[0].textContent=models[target.type]
        if(readout.children[1].textContent!==distance) readout.children[1].textContent=distance
        const armor='装甲 '+target.hp+' / '+target.maxHp
        if(readout.children[2].textContent!==armor) {
          readout.children[2].textContent=armor
          readout.style.setProperty('--armor',clamp(target.hp/target.maxHp)*100+'%')
        }
      }
    }
    if(now-lastText<65 && lastText) return
    lastText=now
    set($('.it-wave'),'textContent',mobile?`第 ${s.wave}/${s.waves} 波　剩 ${Math.max(0,s.total-s.kills)} 辆`:`第 ${s.wave}/${s.waves} 波　场上 ${s.enemies.length}　剩余 ${Math.max(0,s.total-s.kills)} 辆`)
    const relative=Math.round(Math.atan2(Math.sin(p.yaw-yaw),Math.cos(p.yaw-yaw))*180/Math.PI)
    const bearing=(relative>0?'右':relative<0?'左':'')+Math.abs(relative)+'°'
    if(mobile) set($('[data-touch=center] small'),'textContent',relative?bearing:'正前')
    else $('.it-speed small').textContent='车体 '+bearing
    set($('.it-speed span'),'textContent',`${Math.round(p.speed*3.6)} km/h${p.rank?'  ·  强化 '+p.rank:''}`)
    const load=$('.it-load')
    css(load,'--loaded',clamp(1-p.reload/p.reloadTime)*100+'%')
    set(load.querySelector('b'),'textContent',p.reload>0?(Math.ceil(p.reload*10)/10).toFixed(1)+' s':'就绪')
    set($('.it-shield'),'hidden',!(p.shield>0))
    set($('.it-shield span'),'textContent','护盾 '+Math.ceil(p.shield)+'s')
    root.querySelectorAll('.it-life').forEach((row,i)=>{
      const v=i?s.base:p
      css(row,'--step',100/v.maxHp+'%')
      set(row.querySelector('meter'),'value',clamp(v.hp/v.maxHp))
      set(row.querySelector('b'),'textContent',String(Math.max(0,Math.ceil(v.hp))))
      row.classList.toggle('it-low',v.hp<v.maxHp*.34)
    })
    set($('.it-danger'),'hidden',!s.baseDanger)
    set($('.it-msg'),'textContent',now<msgUntil?message:'')
  }
  return {fullscreenHelp,resetTouch,progress,previewLoading,menu,playing,photo,photoReadout,togglePhoto,photoError,recovering,pause,result,resultWaiting,hud,event,loading,error,onEscape}
}

const finaleNames={port:'港口雷暴',city:'城区夜火',dunes:'沙暴',snow:'极光',forest:'落日',foundry:'钢水',tunnel:'应急灯'}
const zones={port:'雨中港口',city:'城区',dunes:'沙漠',snow:'雪谷',forest:'树林',foundry:'钢厂',tunnel:'半地下拱廊'}
const colors={S:'#86939a',B:'#bc8765',W:'#246798',F:'#376455',H:'#ffa947'}
function drawTerrain(canvas,grid,s) {
  const c=canvas.getContext('2d'),n=canvas.width/21
  c.setTransform(n,0,0,n,0,0)
  c.fillStyle='#081417'
  c.fillRect(0,0,21,21)
  for(let j=0;j<21;j++) for(let i=0;i<21;i++) {
    const cell=grid[j][i]
    c.fillStyle=i%3===0?'#b1dbd435':'#b1dbd413'
    c.fillRect(i,j,.05,1)
    c.fillStyle=j%3===0?'#b1dbd435':'#b1dbd413'
    c.fillRect(i,j,1,.05)
    if(cell==='.') continue
    c.fillStyle=colors[cell]
    if(cell==='B') {
      const parts=s?s.blocks[j][i]:15
      for(let q=0;q<4;q++) if(parts&(1<<q)) c.fillRect(i+(q%2)*.5+.02,j+(q>>1)*.5+.02,.46,.46)
    } else if(cell==='H') {
      c.fillRect(i-.07,j-.07,1.14,1.14)
      c.fillStyle='#202222';c.font='bold .88px Arial';c.textAlign='center';c.fillText('H',i+.5,j+.81)
    } else c.fillRect(i+.035,j+.035,.93,.93)
  }
}
function drawMap(canvas,grid,s,pulses,now,halfAngle,terrain,yaw) {
  const c=canvas.getContext('2d'),n=canvas.width/21
  if(terrain) {
    c.setTransform(1,0,0,1,0,0)
    c.drawImage(terrain,0,0)
    c.setTransform(n,0,0,n,0,0)
  } else drawTerrain(canvas,grid,s)
  if(!s) return
  const pos=u=>10.5+u/9
  c.save()
  c.translate(pos(s.player.x),pos(s.player.z))
  c.rotate(yaw-Math.PI/2)
  const cone=c.createRadialGradient(0,0,0,0,0,10)
  cone.addColorStop(0,'#b1dbd455');cone.addColorStop(1,'#b1dbd400')
  c.beginPath();c.moveTo(0,0);c.arc(0,0,10,-halfAngle,halfAngle);c.closePath()
  c.fillStyle=cone;c.fill()
  c.lineWidth=.075;c.strokeStyle='#b1dbd476';c.setLineDash([.24,.24])
  for(const radius of [3,6]) {
    c.beginPath();c.arc(0,0,radius,0,tau);c.stroke()
  }
  c.restore()
  for(const p of pulses) {
    const t=(now-p.at)/720
    c.strokeStyle=p.own?'#e99538':'#ff876c'
    c.globalAlpha=1-t;c.lineWidth=.16
    c.beginPath();c.arc(pos(p.x),pos(p.z),.55+2*t,0,tau);c.stroke()
  }
  c.globalAlpha=1
  for(const p of s.pickups) {
    c.fillStyle='#8cff9e'
    c.fillRect(pos(p.x)-.46,pos(p.z)-.46,.92,.92)
    c.fillStyle='#061911'
    c.font='bold .78px sans-serif'
    c.textAlign='center'
    c.fillText(({shield:'护',repair:'修',upgrade:'升'})[p.kind],pos(p.x),pos(p.z)+.29)
  }
  for(const p of s.shells) {
    c.fillStyle=p.player?'#fff':'#ff9a76'
    c.fillRect(pos(p.x)-.13,pos(p.z)-.13,.26,.26)
  }
  function tank(p,own) {
    if(p.hp<=0) return
    c.save()
    c.translate(pos(p.x),pos(p.z))
    c.rotate(p.yaw)
    c.fillStyle=own?'#7deaff':'#ff614f'
    c.strokeStyle='#07161b'; c.lineWidth=.13
    c.beginPath()
    c.moveTo(0,-.81);c.lineTo(.55,.55);c.lineTo(0,.36);c.lineTo(-.55,.55);c.closePath()
    c.stroke();c.fill()
    c.rotate((own?yaw:p.aim)-p.yaw)
    c.strokeStyle=own?'#fff':'#ffcbb4'
    c.beginPath();c.moveTo(0,0);c.lineTo(0,own?-1.75:-1);c.stroke()
    c.restore()
  }
  for(const e of s.enemies) tank(e,false)
  tank(s.player,true)
}
function drawSight(c,w,h,yaw,zoom,p,hit,flash,damageYaw,onTarget) {
  const x=w/2,y=h/2, amber='#e99538', white='#e4efe3', r=Math.min(w,h)*.445
  c.save()
  if(zoom||flash>0) {
    const g=c.createRadialGradient(x,y,0,x,y,zoom?r:Math.hypot(x,y))
    if(zoom) {
      g.addColorStop(.78,'#0000');g.addColorStop(.995,'#0006');g.addColorStop(1,'#02080bf2')
    } else {
      g.addColorStop(.42,'#ff270000');g.addColorStop(1,`rgba(237,44,9,${flash*.85})`)
    }
    c.fillStyle=g;c.fillRect(0,0,w,h)
  }
  c.shadowColor='#02080c';c.shadowBlur=3
  c.strokeStyle=white;c.fillStyle=white;c.lineWidth=1.35
  c.font='600 13px Menlo,Consolas,monospace';c.textAlign='center'
  const heading=((yaw*360/tau)%360+360)%360
  const line=(x1,y1,x2,y2)=>{c.moveTo(x1,y1);c.lineTo(x2,y2)}
  const step=Math.max(2.9,Math.min(6,w/260))
  const spread=mobile?(w<500?0:26):40
  c.beginPath()
  for(let i=Math.ceil((heading-spread)/5)*5;spread&&i<=heading+spread;i+=5) {
    const a=x+(i-heading)*step,deg=(i+360)%360
    line(a,32,a,deg%15?36:40)
    if(deg%15===0) c.fillText(({0:'N',90:'E',180:'S',270:'W'})[deg]||deg,a,26)
  }
  c.stroke()
  if(spread) { c.fillStyle=amber;c.fillText(String(Math.round(heading)%360).padStart(3,'0')+'°',x,58) }
  c.translate(x,y)
  if(flash>0) {
    const bearing=damageYaw-yaw-Math.PI/2
    c.save()
    c.strokeStyle='rgba(255,83,42,'+Math.sqrt(flash)+')'
    c.lineWidth=5
    c.beginPath()
    c.arc(0,0,r*.53,bearing-.38,bearing+.38)
    c.stroke()
    c.restore()
  }
  c.beginPath()
  for(let i=0;i<4;i++) {
    if(zoom) {
      line(0,-12,0,-r)
      for(let j=1;j<r/15;j++) {
        const tick=j%5?3:7
        line(-tick,-j*15,tick,-j*15)
      }
    }
    c.rotate(Math.PI/2)
  }
  c.stroke()
  if(zoom) {
    // Number the horizontal graduation marks in reticle divisions.
    c.fillStyle=white
    for(let j=5;j*15<r-20;j+=5) {
      c.fillText(j,-j*15,22)
      c.fillText(j,j*15,22)
    }
    c.strokeStyle='#c5ebf7a8'
    c.lineWidth=1
    c.beginPath()
    for(let i=0;i<4;i++) {
      for(let j=-5;j<=5;j++) {
        c.save()
        c.rotate(j*Math.PI/90)
        line(0,-r+4,0,-r+(j===0?19:j%5===0?13:8))
        c.restore()
      }
      c.rotate(Math.PI/2)
    }
    c.stroke()
    c.strokeStyle=white
  }
  const color=onTarget?'#ff614f':white
  c.beginPath()
  for(let i=0;i<4;i++) { line(0,-3.5,0,-9);c.rotate(Math.PI/2) }
  c.strokeStyle='#081015db';c.lineWidth=3;c.stroke()
  c.strokeStyle=color;c.lineWidth=onTarget?2:1.5;c.stroke()
  c.fillStyle='#081015';c.fillRect(-2,-2,4,4)
  c.fillStyle=onTarget?color:amber;c.fillRect(-1,-1,2,2)
  if(hit) {
    c.beginPath()
    for(let i=0;i<4;i++) { line(7,7,15,15);c.rotate(Math.PI/2) }
    c.strokeStyle=amber;c.lineWidth=2.3;c.stroke()
  }
  if(p.reload>0) {
    c.beginPath()
    c.arc(0,0,23,Math.PI*.67,Math.PI*(.67+1.66*clamp(1-p.reload/p.reloadTime)))
    c.lineWidth=2.3;c.strokeStyle=amber;c.stroke()
  }
  c.restore()
}
