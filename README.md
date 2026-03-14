# WindWatch — UK Wind Power Forecast Monitoring App

A full-stack web application for monitoring UK national wind power forecast accuracy, built using the Elexon BMRS API.

---

## 📁 Project Structure

```
wind-forecast-app/
├── backend/
│   ├── package.json          # Node.js dependencies
│   └── server.js             # Express proxy server for Elexon API
├── frontend/
│   ├── package.json          # React dependencies
│   ├── public/
│   │   └── index.html        # HTML entry point
│   └── src/
│       ├── index.js          # React entry point
│       ├── index.css         # Global reset
│       ├── App.js            # Main React application
│       └── App.css           # Dark industrial UI styles
├── notebooks/
│   └── wind_forecast_analysis.ipynb  # Full Jupyter analysis
├── vercel.json               # Vercel deployment configuration
├── package.json              # Monorepo scripts
└── README.md                 # This file
```

---

## 🚀 How to Start the Application

### Prerequisites
- Node.js >= 16
- npm >= 8

### 1. Install all dependencies

```bash
# From the project root
npm install
npm install --prefix backend
npm install --prefix frontend
```

### 2. Start both servers simultaneously

```bash
npm start
```

This runs:
- **Backend** at `http://localhost:5000`
- **Frontend** at `http://localhost:3000`

### 3. Open in browser

Navigate to `http://localhost:3000`

---

## 🌐 Deployed App

> Deploy to Vercel with: `npx vercel --prod`
> 
> Add your Vercel URL here after deployment: **https://your-app.vercel.app**

---

## 📓 Analysis Notebooks

```bash
cd notebooks
pip install requests pandas numpy matplotlib seaborn jupyter
jupyter notebook wind_forecast_analysis.ipynb
```

The notebook covers:
1. Data fetching from FUELHH and WINDFOR API endpoints
2. Forecast error metrics: MAE, RMSE, Bias, MAPE, P50/P75/P95/P99
3. Error vs forecast horizon (0–48h in 2h bins)
4. Error by hour of day (diurnal analysis)
5. Reliability curve for actual generation
6. Recommendation for reliable MW capacity (P10 = 90% availability)

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Recharts, react-datepicker, date-fns |
| Backend | Node.js, Express, Axios |
| Deployment | Vercel (frontend + serverless backend) |
| Analysis | Python, Pandas, NumPy, Matplotlib, Seaborn, Jupyter |

---

## 🤖 AI Tools Disclosure

**Claude (Anthropic)** was used to assist with:
- Application architecture scaffolding
- React component structure and CSS styling
- Express server boilerplate
- Low-level notebook code (matplotlib syntax, pandas API calls)

**NOT used for:**
- End-to-end analysis decisions
- Interpretation of forecast error characteristics
- The reliability recommendation reasoning

---

## 📊 Data Sources

- **Actuals**: [Elexon BMRS FUELHH](https://developer.data.elexon.co.uk/api-documentation/endpoint/datasets/FUELHH/stream) — WIND fuel type, half-hourly
- **Forecasts**: [Elexon BMRS WINDFOR](https://developer.data.elexon.co.uk/api-documentation/endpoint/datasets/WINDFOR/stream) — wind generation forecasts
- **Period**: January 2024
- **Forecast horizon**: 0–48 hours only

---

## ⚙️ API Endpoints (Backend)

| Endpoint | Description |
|---|---|
| `GET /api/actuals?from=&to=` | Fetch actual WIND generation (FUELHH) |
| `GET /api/forecasts?from=&to=` | Fetch raw wind forecasts (WINDFOR) |
| `GET /api/combined?startTime=&endTime=&horizonHours=` | Merged actuals + forecasts with horizon filtering |
