# ipnotec.com

## Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Create .env from template
cp .env.example .env

# 3. Fill in .env — at minimum set:
#    NEXTAUTH_SECRET=$(openssl rand -base64 32)
#    JWT_SECRET=$(openssl rand -base64 32)
#    NEXTAUTH_URL=http://localhost:8010
#    MONGODB_URI=...
#    (plus EMAIL_*, RAZORPAY_*, NEXT_PUBLIC_BASE_URL)

# 4. Start the server
pnpm start
```

Server runs on http://localhost:8010
