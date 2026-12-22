import test from 'node:test'
import assert from 'node:assert/strict'
import {gameKey,driveAxis,isDriveKey} from '../src/keyboard.js'

test('WASD uses physical positions with a Korean IME',()=>{
  for(const [code,key] of [['KeyW','ㅈ'],['KeyA','ㅁ'],['KeyS','ㄴ'],['KeyD','ㅇ']]){
    assert.equal(gameKey({code,key:'Process',isComposing:true}),code)
    assert.equal(gameKey({code,key}),code)
    assert.equal(gameKey({code:'Unidentified',key}),code)
    assert.equal(isDriveKey(code),true)
  }
  assert.equal(gameKey({code:'Unidentified',key:'W'}),'KeyW')
  assert.equal(gameKey({code:'Unidentified',key:'Process'}),'')
  assert.equal(gameKey({code:'KeyQ',key:'w'}),'KeyQ')
  assert.equal(isDriveKey('KeyQ'),false)
})

test('touch is preserved when idle; keyboard overrides each held axis and opposing keys cancel',()=>{
  const keys=new Set(), held=key=>keys.has(key)
  const move=()=>driveAxis(held,'KeyW','KeyS',.6),turn=()=>driveAxis(held,'KeyD','KeyA',-.4)
  assert.equal(move(),.6); assert.equal(turn(),-.4)
  keys.add('KeyA'); keys.add('KeyW')
  assert.equal(move(),1); assert.equal(turn(),-1)
  keys.add('KeyS'); keys.add('KeyD')
  assert.equal(move(),0); assert.equal(turn(),0)
  keys.delete('KeyW'); keys.delete('KeyA')
  assert.equal(move(),-1); assert.equal(turn(),1)
  keys.clear()
  assert.equal(move(),.6); assert.equal(turn(),-.4)
})
