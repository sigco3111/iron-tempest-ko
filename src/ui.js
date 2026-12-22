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
      help?'전체 화면 이용 안내':active?'전체 화면 종료':mobile?'전체 화면으로 보기':'전체 화면',active?shrink:expand)
  }
  function fullscreenHelp() {
    if(!mobile||sub||!['home','pause'].includes(screen)) return
    overlay('fullscreenHelp','전체 화면 이용 안내',`<div class="it-options">
      <h3>브라우저 도구 막대 숨기기</h3>
      <p>이 페이지는 전체 화면으로 직접 전환할 수 없습니다. iPhone Safari에서는 주소 막대의 페이지 메뉴에서 ‘도구 막대 가리기’를 선택하세요. 다른 브라우저에서는 메뉴에 전체 화면 옵션이 있는지 확인하세요.</p>
      <p>게임 주소가 고정되어 있다면 Safari에서 ‘공유’ → ‘홈 화면에 추가’를 누르고 ‘웹 앱으로 열기’를 켜세요. 이후 홈 화면에서 실행할 수 있습니다.</p>
      <p>로컬 네트워크에서 임시로 공유하는 중이라면 실행기를 닫을 때 QR 코드 링크도 만료됩니다.</p>
    </div>`)
  }
  function corner() {
    return round('mute',opts.volume?'음소거':'소리 켜기',opts.volume?sound:silent)+fullscreenButton(true)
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
      <div class="it-title"><h1>아이언 템페스트</h1><div class="it-en"><i></i>IRON TEMPEST<i></i></div></div>
      <nav class="it-nav">
        <div class="it-mission"><strong>${number(index+1)}<small> / ${levels.length}</small></strong><span>${l.name}</span><em>${zones[l.theme]}</em></div>
        ${primary('start','전투 시작')}
        ${button('levels','임무 선택',mapIcon)}
        ${button('settings','작전 설정',settingsIcon)}
        ${button('guide','조작 안내',mobile?sightIcon:keys)}
      </nav>`)
  }
  function overlay(key,title,html) {
    returnFocus=document.activeElement
    sub=key
    const box=document.createElement('section')
    box.className='it-panel'
    box.innerHTML=`<div class="it-inner"><header>${button('back','뒤로',back)}<h2>${title}</h2></header>${html}</div>`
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
    overlay('settings','작전 설정',`<div class="it-options">
      ${line('음향 모드',choices('mode',[['headphones','헤드폰 · AirPods'],['speakers','스피커'],['night','야간']]))}
      ${slider('volume','전체 음량')}${slider('music','배경 음악')}${slider('sfx','전투 효과음')}
      <div class="it-audition"><select aria-label="미리 들을 전장">${Object.entries(zones).map(([key,name])=>`<option value="${key}" ${levels[selected].theme===key?'selected':''}>${name}</option>`).join('')}</select>
      <small>왼쪽 먼 포성 → 오른쪽 가까운 포성 → 주포</small>${button('preview','공간 음향 미리 듣기',headphones,'it-preview')}</div>
      ${slider('sensitivity','조준 감도',.3,2)}
      ${slider('scopeSensitivity','조준경 감도',.3,1.5)}
      ${mobile?line('탭하여 조준',choices('tapAim',[[true,'켜기'],[false,'끄기']])):''}
      ${line('화면 흔들림',choices('shake',[[true,'켜기'],[false,'끄기']]))}
      ${line('그래픽 품질',choices('quality',mobile?[['ultra','선명'],['high','균형'],['low','절전']]:[['ultra','최상'],['high','높음'],['low','낮음']]))}
      <p>${mobile?'그래픽 품질은 다음 전투부터 적용됩니다. 선명 모드에서는 사진의 피사계 심도를 조절할 수 있습니다. 기기가 뜨거워지거나 화면이 끊기면 절전 모드로 바꾸세요.':'최상은 최대 4K 해상도로 그리므로 고성능 그래픽 카드에 적합합니다. 변경 사항은 다음 임무부터 적용됩니다. 전투 중 F 키로 사진 모드를 열 수 있으며 높음과 최상에서는 피사계 심도를 조절할 수 있습니다.'}</p>
      ${metrics?`<p>이 사이트는 방문 수, 전투 시작·완료 횟수, 전투 시간, 모바일 비율을 익명으로 일별 집계합니다.${metrics.blocked?'브라우저 개인정보 설정에 따라 집계가 꺼져 있습니다.':'여기서 이 기기의 통계 전송을 끌 수 있습니다.'}</p>
      ${metrics.blocked?'':line('익명 통계',choices('metrics',[[true,'켜기'],[false,'끄기']],metrics.enabled))}`:''}
    </div>`)
  }
  function guide() {
    const rows=mobile?[
      ['W / A / S / D','외장 키보드: 전진 / 좌회전 / 후진 / 우회전'],
      ['왼쪽 조이스틱','왼쪽 아래를 누른 채 끄세요. 위아래는 전진·후진, 좌우는 차체 회전입니다. 원 밖으로 끌어도 계속 움직이며 손을 떼면 중립으로 돌아옵니다.'],
      ['탭하여 조준','보이는 적 전차를 탭해 조준한 뒤, 끌어서 미세 조정하고 직접 발사하세요. 작전 설정에서 끌 수 있습니다.'],
      ['화면 드래그','좌우로 끌어 포탑을 돌리고 위아래로 포신을 움직이세요. 조준 복귀 버튼은 포탑을 차체 정면과 초기 고도에 맞춥니다.'],
      ['발사','탭하면 누른 순간의 방향으로 한 발 발사합니다. 누르고 있으면 연사하고 끌어서 조준을 조절합니다.'],
      ['조준경','화면을 확대합니다. 적 전차를 조준하면 거리와 장갑이 표시됩니다.'],
      ['백색 열상','열화상 조준경을 켭니다. 다시 탭하면 광학 조준경으로 돌아옵니다.'],
      ['미니맵','탭하면 펼치고 다시 탭하면 접습니다.'],
      ['전장 사진','일시정지 메뉴에서 엽니다. 한 손가락으로 회전하고 두 손가락으로 확대·축소합니다.']
    ]:[
      ['W / S','전진 / 후진'],['A / D','차체 좌회전 / 우회전'],['마우스 / 방향키','포탑 회전 및 포신 높이 조절'],['Q','차체 정면 및 초기 포신 각도로 복귀'],
      ['왼쪽 클릭 / 스페이스바','발사'],['오른쪽 버튼 길게 누르기','포수 조준경으로 적 전차의 차종과 거리 확인'],['T','광학 / 백색 열상 전환'],['Tab 길게 누르기','전술 지도 펼치기'],['Esc / P','일시정지 / 계속'],
      ['F','전장 사진 열기 / 전투 복귀'],['드래그 / 마우스 휠','사진 모드에서 회전 / 확대·축소. 방향키와 +, −도 사용 가능'],['H','사진 도구 모음 숨기기 / 표시'],
    ]
    overlay('guide','조작 안내',`<div class="it-options"><h3>기지를 지키고 적 전차를 모두 격파하세요.</h3>
      ${rows.map(([key,text])=>`<div class="it-row"><kbd>${key}</kbd>${text}</div>`).join('')}
      <p>한글 입력 상태에서도 W/A/S/D는 키 위치를 기준으로 작동합니다.</p>
      <p>화면 중앙의 조준점은 적 전차를 겨누면 붉게 변합니다. 조준경으로 확대하면 정밀하게 조준할 수 있습니다. 조준경 감도는 작전 설정에서 따로 조절하세요.</p>
      ${mobile?'':`<p>M1E3 포수 조준경은 다음 차종을 식별합니다: ${Object.values(models).join(', ')}. 시야가 트인 적 전차를 겨누면 오른쪽에 차종, 거리, 남은 장갑이 표시됩니다.</p><p>마우스 포인터가 잠겨 있지 않다면 Shift를 누른 채 포인터를 화면 중앙으로 옮기세요. Shift를 떼면 다시 조준할 수 있습니다.</p>`}${legend()}</div>`)
  }
  function legend(compact=false) {
    if(compact) return '<div class="it-legend"><span>아군</span><span>기지</span><span>적군</span><span>보급</span><small>방 · 방호　수 · 수리　장 · 장전 가속</small></div>'
    return '<div class="it-legend"><span>아군 전차</span><span>기지</span><span>적군</span><span>보급</span><small>방 · 임시 방호　수 · 전차와 기지 수리　장 · 장전 가속</small><small>갈색 · 벽돌벽　회색 · 강철벽　파랑 · 물　초록 · 숲</small></div>'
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
    overlay('levels','임무 선택',`<div class="it-levels">
      <div class="it-roster"><div class="it-choices it-filters" role="group" aria-label="임무 필터">
        <button data-do="filter" data-value="all">전체 ${levels.length}</button>
        <button data-do="filter" data-value="final">최종전 ${finales.length}</button>
      </div><div class="it-list"></div></div>
      <div class="it-select"><div class="it-summary" aria-live="polite"></div><canvas width="504" height="504"></canvas>${primary('deploy','전투 시작')}</div>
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
      list+=`<button data-do="choose" data-value="${i}"><b>${number(i+1)}</b>${label}${cleared.includes(i)?'<em>완료 '+check+'</em>':''}</button>`
    })
    $('.it-list').innerHTML=list
    previewLevel(finalOnly?finales.find(i=>levels[i].theme===levels[index].theme):index)
    $('.it-list [aria-pressed=true]').scrollIntoView({block:'nearest'})
  }
  function previewLevel(i) {
    focus=i
    const l=levels[i]
    for(const b of root.querySelectorAll('.it-list button')) b.setAttribute('aria-pressed',+b.dataset.value===i)
    $('.it-summary').innerHTML=`<b>${number(i+1)} · ${l.name}</b><span>적군 ${l.total} 대</span>`
    drawMap($('.it-select canvas'),l.grid)
  }
  function photo(camera,quality,time) {
    const lens=(prop,name,max,step)=>`<label>${name}<input type="range" data-lens="${prop}" min="0" max="${max}" step="${step}" value="${camera[prop]}"><output></output></label>`
    view('photo',`<section class="it-photo" aria-label="전장 사진">
      <header><strong>전장 사진</strong><time>${number(Math.floor(time/60))}:${number(Math.floor(time%60))}</time><span>${mobile?'한 손가락 회전 · 두 손가락 확대/축소':'드래그: 회전 · 휠: 확대/축소 · H: 숨기기'}</span></header>
      <div class="it-film"><output class="it-orbit"></output>
        ${(mobile?quality!=='ultra':quality==='low')?'':lens('focus','초점 거리',50,.5)+lens('aperture','심도 효과',1,.01)}
        ${button('savePhoto','PNG 저장')}${button('leavePhoto',mobile?'전투 복귀':'F　전투 복귀')}
      </div></section>`)
  }
  function photoReadout(camera) {
    $('.it-orbit').textContent=camera.distance.toFixed(1)+' m　'+String((Math.round(camera.yaw*360/tau)%360+360)%360).padStart(3,'0')+'°'
    const focus=$('[data-lens=focus]')
    if(focus) {
      focus.nextElementSibling.textContent=camera.focus?camera.focus.toFixed(1)+' m':'차체'
      $('[data-lens=aperture]').nextElementSibling.textContent=Math.round(camera.aperture*100)+'%'
    }
  }
  function togglePhoto() {
    const bar=$('.it-photo')
    bar.hidden=!bar.hidden
  }
  function photoError() {
    if(screen==='photo') $('[data-do=savePhoto] span').textContent='저장 실패, 다시 시도'
  }
  function recovering() {
    view('recovering',`<div class="it-interlude"><h2>전투 일시정지</h2>
      <p>그래픽이 복구되기를 기다리는 중입니다. 현재 전투 상태는 유지됩니다.</p>${button('home','메인 메뉴',back)}</div>`)
  }
  function pause() {
    view('pause',`<div class="it-interlude">
      <small>${number(selected+1)} · ${levels[selected].name}</small><h2>전투 일시정지</h2>
      ${primary('resume','전투 계속')}${mobile?button('enterPhoto','전장 사진',sightIcon):''}${button('restart','다시 시작',retry)}
      ${button('settings','작전 설정',settingsIcon)}${button('guide','조작 안내',mobile?sightIcon:keys)}${button('home','메인 메뉴',back)}${mobile?fullscreenButton(false):''}
    </div>`)
  }
  function result(win,s) {
    const last=selected===levels.length-1
    if(win && !cleared.includes(selected)) cleared=[...cleared,selected]
    const complete=cleared.length===levels.length
    view('result',`<div class="it-interlude">
      <small>${number(selected+1)} · ${levels[selected].name}</small>
      <h2>${win?(complete?'모든 임무 완료':'전투 승리'):'전투 패배'}</h2>
      <p>${win?'전장의 적을 모두 격파했습니다.':s.base.hp<=0?'기지가 파괴되었습니다.':'전차가 파괴되었습니다.'}　격파 ${s.kills} / ${s.total}　${Math.floor(s.time/60)}:${number(Math.floor(s.time%60))}<span hidden><br>그래픽 복구 대기 중…</span></p>
      ${win?primary(last||complete?'home':'next',last||complete?'메인 메뉴':'다음 임무'):primary('restart','다시 시작')}
      ${win?button('restart','다시 도전',retry):''}
      ${button('settings','작전 설정',settingsIcon)}
      ${!win||(!last&&!complete)?button('home','메인 메뉴',back):''}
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
      briefing(root,level.name,`${zones[level.theme]}　${number(index+1)} / ${levels.length}　적군 ${level.total} 대`,button('home','메인 메뉴',back))
      return
    }
    view('loading',`<div class="it-interlude"><small>${zones[levels[index].theme]}</small>
      <h2>${levels[index].name}</h2><p>전장 불러오는 중…</p></div>`)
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
    b.querySelector('span').textContent=busy?'효과음 불러오는 중…':error||'공간 음향 미리 듣기'
  }
  function error(text) {
    view('error','<div class="it-interlude"><h2>전투를 시작할 수 없습니다</h2><p></p>'+button('home','메인 메뉴',back)+'</div>')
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
        <div class="it-channel"><b>M1E3</b><strong></strong>${mobile?'':'<small>[T] 전환</small>'}</div>
        <div class="it-ranging" hidden><b></b><strong></strong><small></small><i></i></div>
      </div>
      <div class="it-wave"></div><div class="it-pause">${round('pause','일시정지',pauseIcon)}</div>
      <div class="it-danger">적 전차가 기지에 접근 중</div><div class="it-msg"></div>
      <div class="it-armor"><div class="it-speed"><b>M1E3</b><span></span><small></small></div>
        <div class="it-life">차체<meter min="0" max="1"></meter><b></b></div>
        <div class="it-life">기지<meter min="0" max="1"></meter><b></b></div>
        <div class="it-load">주포<i></i><b></b></div>
        <div class="it-shield">${shield}<span></span></div>
      </div>
      <div class="it-map" ${mobile?'data-touch="map" role="button" aria-label="전술 지도"':''}><canvas width="504" height="504"></canvas>${legend(mobile)}${mobile?'':'<small><b>N　북</b>TAB　전술 지도</small>'}</div>${mobile?controls:''}`)
    hudCanvas=$('.it-sight')
    mapCanvas=$('.it-map canvas')
    if(mobile) touchKeys={zoom:$('[data-touch=zoom]'),thermal:$('[data-touch=thermal]'),map:mapCanvas.parentElement}
  }
  function event(e) {
    const now=performance.now()
    let text=''
    if(mobile&&e.type==='block') mapState=null
    if(e.type==='shot') pulses.push({x:e.x,z:e.z,own:e.player,at:now})
    if(e.type==='damage'&&e.target==='base') text='기지 피해'
    if(e.type==='damage' && e.target==='player') { flashUntil=now+650;damageYaw=e.yaw }
    if(e.type==='impact' && e.player && e.kind==='tank') hitUntil=now+190
    if(e.type==='kill') { text='적 전차 격파'; hitUntil=now+330 }
    if(e.type==='pickup'||e.type==='optic') text=e.label
    if(e.type==='wave') text=`${e.wave}차 적군이 전장에 진입합니다`
    if(e.type==='warning') text='적 증원이 곧 도착합니다'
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
      const mode=thermal?'백색 열상':'광학'
      if(channel.textContent!==mode) channel.textContent=mode
      const readout=$('.it-ranging')
      set(readout,'hidden',!target)
      if(target) {
        const distance=Math.round(target.distance)+' m'
        if(readout.children[0].textContent!==models[target.type]) readout.children[0].textContent=models[target.type]
        if(readout.children[1].textContent!==distance) readout.children[1].textContent=distance
        const armor='장갑 '+target.hp+' / '+target.maxHp
        if(readout.children[2].textContent!==armor) {
          readout.children[2].textContent=armor
          readout.style.setProperty('--armor',clamp(target.hp/target.maxHp)*100+'%')
        }
      }
    }
    if(now-lastText<65 && lastText) return
    lastText=now
    set($('.it-wave'),'textContent',mobile?`공세 ${s.wave}/${s.waves}　잔여 ${Math.max(0,s.total-s.kills)} 대`:`공세 ${s.wave}/${s.waves}　교전 중 ${s.enemies.length}　잔여 ${Math.max(0,s.total-s.kills)} 대`)
    const relative=Math.round(Math.atan2(Math.sin(p.yaw-yaw),Math.cos(p.yaw-yaw))*180/Math.PI)
    const bearing=(relative>0?'우 ':relative<0?'좌 ':'')+Math.abs(relative)+'°'
    if(mobile) set($('[data-touch=center] small'),'textContent',relative?bearing:'정면')
    else $('.it-speed small').textContent='차체 '+bearing
    set($('.it-speed span'),'textContent',`${Math.round(p.speed*3.6)} km/h${p.rank?'  ·  강화 '+p.rank:''}`)
    const load=$('.it-load')
    css(load,'--loaded',clamp(1-p.reload/p.reloadTime)*100+'%')
    set(load.querySelector('b'),'textContent',p.reload>0?(Math.ceil(p.reload*10)/10).toFixed(1)+' s':'준비')
    set($('.it-shield'),'hidden',!(p.shield>0))
    set($('.it-shield span'),'textContent','방어막 '+Math.ceil(p.shield)+'s')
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

const finaleNames={port:'항구의 뇌우',city:'도심의 밤불',dunes:'모래폭풍',snow:'오로라',forest:'노을',foundry:'용강',tunnel:'비상등'}
const zones={port:'빗속의 항구',city:'도심',dunes:'사막',snow:'눈 덮인 계곡',forest:'숲',foundry:'제철소',tunnel:'반지하 회랑'}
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
    c.font='bold .84px IronKo, sans-serif'
    c.textAlign='center'
    c.fillText(({shield:'방',repair:'수',upgrade:'장'})[p.kind],pos(p.x),pos(p.z)+.29)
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
