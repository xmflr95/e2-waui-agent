import test from 'node:test'
import assert from 'node:assert/strict'
import { clampPanelPosition } from '../src/ui/createAgentSurface.js'
const geometry = { width:440, height:300, viewportWidth:800, viewportHeight:600 }
test('panel clamp contains dragged coordinates on every viewport edge', () => {
 assert.deepEqual(clampPanelPosition({...geometry,left:-500,top:-100}),{left:12,top:12})
 assert.deepEqual(clampPanelPosition({...geometry,left:1000,top:1000}),{left:348,top:288})
 assert.deepEqual(clampPanelPosition({...geometry,left:170,top:200}),{left:170,top:200})
})
test('viewport resize clamps prior drag position using current panel dimensions', () => {
 assert.deepEqual(clampPanelPosition({...geometry,viewportWidth:500,viewportHeight:360,left:348,top:288}),{left:48,top:48})
 assert.deepEqual(clampPanelPosition({...geometry,width:296,height:190,viewportWidth:320,viewportHeight:214,left:900,top:900}),{left:12,top:12})
})
