# Text Utilities API

A zero-cost, deployable text utility API that runs on Cloudflare Workers free tier.

## Features

- **Case Conversion** — upper, lower, title, camel, snake, kebab, pascal
- **Slug Generation** — URL-friendly slugs from any text
- **Hashing** — MD5, SHA1, SHA256, SHA384, SHA512
- **Encoding/Decoding** — base64, base64url, URI, HTML entities
- **Validation** — email, URL, IP, UUID, hex, base64, JSON
- **Text Statistics** — character/word/sentence/paragraph counts
- **Random Generator** — secure random strings
- **Health Check** — service status

## Deploy (Free)

```bash
npm install
npm run deploy  # deploys to Cloudflare Workers free tier
```

## Usage

```bash
# Case conversion
curl https://text-utils-api.example.com/case/hello-world

# Slug
curl https://text-utils-api.example.com/slug/Hello World!

# Hash
curl https://text-utils-api.example.com/hash/hello/sha256

# Encode
curl https://text-utils-api.example.com/encode/hello/base64

# Validate
curl https://text-utils-api.example.com/validate/email/user@example.com

# Statistics
curl https://text-utils-api.example.com/count/Hello world!

# Random
curl https://text-utils-api.example.com/random/32
```

## Pricing

| Tier | Requests | Price |
|------|----------|-------|
| Free | 1,000/day | $0 |
| Pro | Unlimited | $5/month |
| Enterprise | Custom | Contact |

## Tech Stack

- TypeScript
- Cloudflare Workers
- itty-router
- Zero external dependencies

## License

MIT
