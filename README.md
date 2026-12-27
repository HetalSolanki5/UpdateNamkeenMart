# Rameshwar Namkeen (NamkeenMart)

Full-stack MERN e-commerce platform for **AUM Rameshwar Namkeen**, supporting Retail Customers, B2B Wholesalers, and Admin Management.

## Tech Stack
- **Frontend:** React, Vite, Tailwind CSS, Axios, React Router
- **Backend:** Node.js, Express, MongoDB, Mongoose, JWT, Helmet, Express Rate Limit
- **Payments:** Razorpay Checkout (UPI, Cards, Net Banking) & Cash on Delivery
- **Promotional SMS:** TextBee Gateway (`SMS_MODE=test` by default)

## Setup Instructions

### 1. Clone & Install Dependencies
```bash
cd server
npm install

cd ../client
npm install
```

### 2. Environment Variables
Copy the example files and fill in your values:
- `server/.env.example` → `server/.env`
- `client/.env.example` → `client/.env`

#### Server (`server/.env`)
| Variable | Description |
| :--- | :--- |
| `PORT` | Backend port (default `5000`) |
| `MONGO_URI` | MongoDB connection string |
| `JWT_SECRET` | Strong secret for JWT signing |
| `JWT_EXPIRES_IN` | Token expiry (e.g. `7d`) |
| `CLIENT_URL` | Frontend origin(s), comma-separated for CORS |
| `RAZORPAY_KEY_ID` | Razorpay Key ID |
| `RAZORPAY_KEY_SECRET` | Razorpay Key Secret |
| `SMS_MODE` | `test` (logs only) or `live` (sends via TextBee) |
| `TEXTBEE_API_KEY` | TextBee API key (`x-api-key` header) |
| `EMAIL_USER` / `EMAIL_PASS` | Optional Gmail App Password for order emails |

#### Client (`client/.env`)
| Variable | Description |
| :--- | :--- |
| `VITE_API_URL` | Backend API base URL (e.g. `https://api.yourdomain.com/api`) |

### 3. Run Locally
```bash
# Terminal 1 (Backend)
cd server
npm run dev

# Terminal 2 (Frontend)
cd client
npm run dev
```

## Deployment
1. **Backend (Render / Railway / VPS):**
   - Set all `server/.env` variables in the host's environment settings.
   - Set `CLIENT_URL` to your deployed frontend URL.
   - Start command: `npm start`
2. **Frontend (Vercel / Netlify):**
   - Set `VITE_API_URL` to your deployed backend `/api` URL.
   - Build command: `npm run build`, Output directory: `dist`.
