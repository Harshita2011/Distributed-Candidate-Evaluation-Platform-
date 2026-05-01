# Token Security

## Flow

1. candidate portal requests transition token through gateway
2. auth-service validates candidate access token
3. auth-service issues signed JWT with 60-second expiry
4. nonce stored in Redis with TTL
5. assessment-engine verifies token via auth-service
6. nonce deleted immediately on successful verification

## Security Controls

- short-lived transition token (60s)
- audience lock: assessment-engine
- single-use nonce in Redis
- replay protection via nonce invalidation
- candidate/session binding check during token creation
- strict required env secrets (no fallback defaults)
- employer JWT role authorization enforced for employer APIs and realtime stream

## Token Payload

- candidateId
- sessionId
- nonce
- aud
- iat
- exp
