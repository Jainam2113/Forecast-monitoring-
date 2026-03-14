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



---

