# DecentraFund — Setup & Run Guide

## Folder Structure

```
decentrafund/
├── backend/
│   ├── app.py                    # Flask entry point
│   ├── requirements.txt
│   ├── contract_info.json        # Auto-generated after deploy
│   ├── models/
│   │   └── schemas.py            # MongoDB document schemas
│   ├── routes/
│   │   ├── auth.py               # /api/auth/*
│   │   ├── campaigns.py          # /api/campaigns/*
│   │   ├── donations.py          # /api/donations/*
│   │   ├── reviews.py            # /api/reviews/*
│   │   ├── admin.py              # /api/admin/*
│   │   └── recommendations.py   # /api/recommendations
│   └── ml/
│       └── recommender.py        # Content-based ML engine
├── contracts/
│   └── DonationContract.sol      # Solidity smart contract
├── frontend/
│   ├── index.html                # SPA shell
│   ├── css/main.css
│   └── js/
│       ├── api.js                # Backend API client
│       ├── web3manager.js        # MetaMask + contract calls
│       ├── auth.js               # Auth state
│       ├── router.js             # Page router + utilities
│       ├── app.js                # Bootstrap
│       ├── contract_info.json    # Auto-generated after deploy
│       └── pages/
│           ├── home.js
│           ├── login.js
│           ├── register.js
│           ├── create-campaign.js
│           ├── campaign-detail.js
│           ├── dashboard.js      # Also contains admin page
│           └── admin.js
├── scripts/
│   └── deploy.js                 # Hardhat deploy script
├── .env.example                  # Copy to .env, fill in values
├── .gitignore
├── hardhat.config.js
└── package.json
```

---

## Prerequisites

- Node.js ≥ 18
- Python ≥ 3.10
- MongoDB running locally (`mongod`) or an Atlas URI
- MetaMask browser extension installed
- Git

---

## Step 1 — Environment Setup

```bash
cp .env.example .env
```

Edit `.env`:

```env
# Generate a secure secret:
#   python -c "import secrets; print(secrets.token_hex(32))"
JWT_SECRET=<your-generated-secret>

MONGO_URI=mongodb://localhost:27017/decentrafund

# Set a strong secret for admin registration
ADMIN_REGISTRATION_SECRET=<your-admin-secret>

# Get a free RPC URL from https://infura.io or https://alchemy.com
SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/<your-key>

# Export private key from MetaMask (Settings → Security → Export)
# Use a dedicated test wallet — never a wallet holding real funds
PRIVATE_KEY=<your-test-wallet-private-key>
```

---

## Step 2 — Python Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

---

## Step 3 — Smart Contract (Hardhat)

```bash
# From project root
npm install

# Option A: Local development (fastest)
npx hardhat node                          # Terminal 1 — keep running
npx hardhat run scripts/deploy.js --network localhost   # Terminal 2

# Option B: Sepolia testnet (for demo/submission)
# Get test ETH from: https://sepoliafaucet.com
npx hardhat run scripts/deploy.js --network sepolia
```

The deploy script automatically writes `contract_info.json` to both
`frontend/js/` and `backend/` — no manual copying needed.

---

## Step 4 — MetaMask Configuration

### For local Hardhat network:
1. Open MetaMask → Networks → Add Network manually
   - Network Name: `Hardhat Local`
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `1337`
   - Currency: `ETH`
2. Import a test account: copy any private key from `npx hardhat node` output

### For Sepolia testnet:
- MetaMask already supports Sepolia by default (enable testnets in settings)
- Get free test ETH: https://sepoliafaucet.com

---

## Step 5 — Run the Application

```bash
cd backend
source venv/bin/activate
python app.py
```

Open: http://localhost:5000

---

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/auth/register | — | Register user |
| POST | /api/auth/login | — | Login, returns JWT |
| GET  | /api/auth/me | ✓ | Get current user |
| PUT  | /api/auth/update-wallet | ✓ | Link wallet address |
| PUT  | /api/auth/update-interests | ✓ | Update ML interests |
| GET  | /api/campaigns | — | List campaigns (paginated) |
| POST | /api/campaigns | ✓ | Create campaign |
| GET  | /api/campaigns/:id | — | Get campaign |
| PUT  | /api/campaigns/:id | ✓ | Update campaign |
| GET  | /api/campaigns/my/campaigns | ✓ | My campaigns |
| GET  | /api/campaigns/meta/categories | — | All categories |
| POST | /api/campaigns/:id/mark-registered | ✓ | Mark as on-chain |
| POST | /api/donations | ✓ | Record donation |
| GET  | /api/donations/campaign/:id | — | Campaign donations |
| GET  | /api/donations/user/me | ✓ | My donations |
| POST | /api/reviews | ✓ | Submit review |
| GET  | /api/reviews/campaign/:id | — | Campaign reviews |
| DELETE | /api/reviews/:id | ✓ | Delete own review |
| GET  | /api/recommendations | ✓ | ML recommendations |
| GET  | /api/admin/stats | admin | Platform stats |
| GET  | /api/admin/users | admin | List users |
| PUT  | /api/admin/users/:id | admin | Update user |
| GET  | /api/admin/campaigns | admin | All campaigns |
| PUT  | /api/admin/campaigns/:id | admin | Update campaign status |

---

## Creating an Admin Account

Register normally, then use the admin secret in the request body:

```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Admin",
    "email": "admin@example.com",
    "password": "yourpassword",
    "admin_secret": "<value-of-ADMIN_REGISTRATION_SECRET-in-.env>"
  }'
```

---

## How Each Module Works

### Smart Contract (`DonationContract.sol`)
- `registerCampaign(id, wallet)` — links off-chain MongoDB ID to on-chain record
- `donate(campaignId)` — accepts ETH, deducts 2% fee, emits `DonationReceived` event
- `withdrawFunds(campaignId)` — sends accumulated ETH to campaign creator
- All state is on-chain: `campaignFunds`, `campaignDonations`, `donorCampaigns`

### ML Recommender (`ml/recommender.py`)
- Builds TF-IDF matrix from live campaign text in MongoDB
- Creates user profile vector by averaging TF-IDF of interacted campaigns
- Cold start (new users): uses stated interests as keywords
- Complete cold start: returns campaigns sorted by donor count
- Cosine similarity ranking — no dummy or pre-seeded data needed

### Donation Flow
1. User clicks "Donate" → MetaMask popup
2. `web3Manager.donate()` calls `contract.donate(campaignId)` with ETH value
3. Transaction mined → `transactionHash` returned
4. Frontend calls `api.recordDonation()` → stored in MongoDB
5. Campaign `raised_amount` and `donor_count` updated in DB
6. Transaction history shows both DB records and Etherscan links

### Recommendation Flow
1. User logs in → `/api/recommendations` called on page load
2. Backend fetches user's donated/created campaign IDs
3. TF-IDF vectorized on all active campaigns
4. User profile = mean vector of interacted campaigns
5. Cosine similarity scored → top 6 returned, excluding seen campaigns
