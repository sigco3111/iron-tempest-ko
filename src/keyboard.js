// Prefer physical positions so moving doesn't depend on the active language.
const moveFallback=new Map([
  ['w','KeyW'],['ㅈ','KeyW'],['ㅉ','KeyW'],['s','KeyS'],['ㄴ','KeyS'],
  ['a','KeyA'],['ㅁ','KeyA'],['d','KeyD'],['ㅇ','KeyD'],
])
const movement=new Set(['KeyW','KeyA','KeyS','KeyD'])
export const isDriveKey=code=>movement.has(code)
export function gameKey({code,key}){
  if(code&&code!=='Unidentified')return code
  return moveFallback.get(key?.toLowerCase())||''
}
export function driveAxis(held,positive,negative,touch=0){
  const plus=held(positive),minus=held(negative)
  return plus||minus?Number(plus)-Number(minus):touch
}
