import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/app/settings.js'
test('defaults are independent and unknown fields are discarded', () => {
 const result = normalizeSettings({ unrelated: 'value' }); assert.deepEqual(result, DEFAULT_SETTINGS)
 result.model = 'changed'; assert.equal(DEFAULT_SETTINGS.model, 'hermes3:8b')
})
test('valid settings coerce numeric form values and preserve provider details', () => {
 const result = normalizeSettings({ provider: 'api', endpoint: 'https://example.test/v1/', model: 'custom', apiKey: 'secret', failureLimit: '4', maxSteps: '12', timeoutMs: '90000' })
 assert.equal(result.endpoint, 'https://example.test/v1'); assert.equal(result.apiKey, 'secret'); assert.equal(result.failureLimit, 4)
})
test('reject credentials in URL, unsupported schemes and query leakage', () => {
 for (const endpoint of ['javascript:alert(1)', 'https://user:secret@example.test', 'https://example.test?key=secret', 'https://example.test#token', 'invalid']) assert.throws(() => normalizeSettings({ endpoint }))
})
test('bounds reject malformed settings instead of silently changing execution policy', () => {
 for (const input of [{ provider:'unknown' }, { failureLimit:2 }, { failureLimit:5 }, { maxSteps:0 }, { maxSteps:1.5 }, { timeoutMs:0 }, { maximumPageElementsForObservation:Infinity }, { cliProfile:'../../bin/sh' }, { provider:'api', model:'' }]) assert.throws(() => normalizeSettings(input))
})

test('site access is deliberately scoped by default and validated', () => {
 assert.equal(normalizeSettings().siteAccess, 'current')
 assert.equal(normalizeSettings({ siteAccess: 'all' }).siteAccess, 'all')
 assert.throws(() => normalizeSettings({ siteAccess: 'arbitrary' }))
})
