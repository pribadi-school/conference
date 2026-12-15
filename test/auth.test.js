const test = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const oidc = require('openid-client')
const { config } = require('../src/config')
const { googleProvider, identity, schoolAccount } = require('../src/google')

test('production requires a secure base URL, strong secret and complete Google configuration', () => {
  const env = { NODE_ENV: 'production', SESSION_SECRET: 'x'.repeat(32) }
  assert.throws(() => config(env), /HTTPS/)
  env.BASE_URL = 'https://conference.example.org'
  assert.throws(() => config(env), /Google/)
  assert.throws(() => config({}), /SESSION_SECRET/)
  assert.equal(config({ ...env, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' }).secure, true)
})

test('Google identity validation and independent school checks', () => {
  const claims = { sub: '1234', email: 'Teacher@pribadidepok.sch.id', email_verified: true, hd: 'pribadidepok.sch.id' }
  assert.ok(schoolAccount(identity(claims)))
  assert.equal(identity({ ...claims, email_verified: 'true' }), null)
  assert.equal(identity({ ...claims, sub: '' }), null)
  assert.ok(!schoolAccount(identity({ ...claims, hd: null })))
  assert.ok(!schoolAccount(identity({ ...claims, email: 'person@example.org' })))
})

test('OIDC checks signed tokens, callback, state, PKCE and nonce without external requests', async () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
  const issuer = 'https://accounts.google.com'
  const clientId = 'test-client'
  const callback = 'https://example.org/speaker/auth/google/callback'
  const server = { issuer, authorization_endpoint: issuer + '/auth', token_endpoint: issuer + '/token',
    jwks_uri: issuer + '/keys', id_token_signing_alg_values_supported: ['RS256'] }
  const client = new oidc.Configuration(server, clientId, 'fixture')
  const google = googleProvider({ clientId }, async () => client)
  const { flow, url } = await google.start(callback, 'speaker')
  const params = new URL(url).searchParams
  assert.equal(params.get('redirect_uri'), callback)
  assert.equal(params.get('hd'), 'pribadidepok.sch.id')
  assert.equal(params.get('code_challenge'), crypto.createHash('sha256').update(flow.verifier).digest('base64url'))
  const encode = x => Buffer.from(JSON.stringify(x)).toString('base64url')
  let corrupt = false
  client[oidc.customFetch] = async (input, options) => {
    if (String(input) === server.jwks_uri) return Response.json({ keys: [
      { ...publicKey.export({ format: 'jwk' }), kid: 'test', alg: 'RS256', use: 'sig' }
    ] })
    assert.equal(String(input), server.token_endpoint)
    const body = new URLSearchParams(options.body)
    assert.equal(body.get('code_verifier'), flow.verifier)
    assert.equal(body.get('redirect_uri'), callback)
    const now = Math.floor(Date.now() / 1000)
    const payload = { iss: issuer, aud: clientId, sub: '1234', iat: now, exp: now + 100, nonce: flow.nonce }
    const data = encode({ alg: 'RS256', kid: 'test' }) + '.' + encode(payload)
    const sig = crypto.sign('RSA-SHA256', Buffer.from(data), privateKey)
    if (corrupt) sig[0] ^= 1
    return Response.json({ access_token: 'test', token_type: 'Bearer', id_token: data + '.' + sig.toString('base64url') })
  }
  const result = new URL(callback + '?code=test&state=' + flow.state)
  assert.equal((await google.finish(result, flow)).sub, '1234')
  await assert.rejects(google.finish(result, { ...flow, state: 'wrong' }))
  await assert.rejects(google.finish(result, { ...flow, nonce: 'wrong' }))
  corrupt = true
  await assert.rejects(google.finish(result, flow))
})
