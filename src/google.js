const oidc = require('openid-client')
const school = 'pribadidepok.sch.id'

function googleProvider(config, discover = oidc.discovery) {
  let cached
  function client() {
    cached ??= discover(new URL('https://accounts.google.com'), config.clientId, config.clientSecret)
      .then(connection => {
        oidc.enableNonRepudiationChecks(connection)
        return connection
      }).catch(error => { cached = null; throw error })
    return cached
  }

  return {
    async start(callback, portal) {
      const flow = {
        portal, state: oidc.randomState(), nonce: oidc.randomNonce(),
        verifier: oidc.randomPKCECodeVerifier(), started: Date.now()
      }
      const url = oidc.buildAuthorizationUrl(await client(), {
        redirect_uri: callback, scope: 'openid email profile', response_type: 'code',
        prompt: 'select_account', state: flow.state, nonce: flow.nonce,
        code_challenge_method: 'S256', code_challenge: await oidc.calculatePKCECodeChallenge(flow.verifier),
        ...(portal === 'speaker' ? { hd: school } : {})
      })
      return { flow, url: url.href }
    },
    async finish(url, flow) {
      const tokens = await oidc.authorizationCodeGrant(await client(), url, {
        pkceCodeVerifier: flow.verifier, expectedNonce: flow.nonce,
        expectedState: flow.state, idTokenExpected: true
      })
      return tokens.claims()
    }
  }
}

function identity(claims) {
  if (claims?.email_verified !== true || typeof claims.email !== 'string' ||
      typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 255) return null
  const email = claims.email.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+$/.test(email) || email.length > 254) return null
  return { sub: claims.sub, email, name: String(claims.name || email).slice(0, 255),
    hd: typeof claims.hd === 'string' ? claims.hd.toLowerCase() : null }
}

function schoolAccount(person) {
  return person.hd === school && person.email.endsWith('@' + school)
}
module.exports = { googleProvider, identity, schoolAccount }
