// Simulation time only. A paused photo and a replay at the same time share the same event.
export function stageOf(seed){
  return 1+((Math.round((seed-431)/269)%5+5)%5)
}
const events={
  port:['thunder',-43,-112],city:['blast',34,-102],dunes:['gust',-103,-37],
  snow:['avalanche',-54,-108],forest:['canopy',-96,-29],foundry:['pour',-41,-98.5],tunnel:['power',11,1]
}
export function atmosphere(theme,seed,seconds){
  const stage=stageOf(seed),[kind,x,z]=events[theme]
  const first=3.8+(seed%29)*.102,period=17.8+(seed%47)*.25
  const cycle=Math.max(0,Math.floor((seconds-first)/period))
  const age=seconds-first-cycle*period
  const hash=Math.imul(seed+cycle*181,2654435761)>>>0
  return {stage,kind,cycle,age,x,z,power:Math.min(1,.74+hash/4294967296*.24+(stage===5?.12:0))}
}
