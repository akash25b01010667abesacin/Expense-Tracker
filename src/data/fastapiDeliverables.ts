export function buildFastApiRequirements(): string {
  return `fastapi==0.115.6
uvicorn[standard]==0.32.1
pydantic==2.10.3
pydantic-settings==2.6.1
oracledb==2.5.1
sqlalchemy==2.0.36
passlib[bcrypt]==1.7.4
python-jose[cryptography]==3.3.0
pandas==2.2.3
numpy==2.1.3
scikit-learn==1.5.2
pytesseract==0.3.13
pillow==11.0.0
reportlab==4.2.5
google-genai==1.2.0
python-multipart==0.0.18
pytest==8.3.4
`;
}

export function buildFastApiMainPy(): string {
  return `"""
File: backend/app/main.py
Project: Smart Personal Expense Tracker & AI Budget Dashboard
Description: FastAPI entry point wiring Oracle DB pool, JWT auth, transactions CRUD,
             PL/SQL budget validation, Scikit-learn ML predictions, Gemini AI chat,
             Tesseract OCR receipt scanning, and PDF/CSV reports.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.routers import auth, transactions, budgets, analytics, predictions, savings, ai, reports, receipts

app = FastAPI(
    title="Smart Personal Expense Tracker API",
    version="2.0.0",
    description="Full-stack Banking & Finance API backed by Oracle Database, PL/SQL, Scikit-learn, and Gemini.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/auth", tags=["Authentication"])
app.include_router(transactions.router, prefix="/transactions", tags=["Transactions"])
app.include_router(budgets.router, prefix="/budgets", tags=["Budgets & PL/SQL"])
app.include_router(analytics.router, prefix="/analytics", tags=["Analytics"])
app.include_router(predictions.router, prefix="/predictions", tags=["ML Predictions"])
app.include_router(savings.router, prefix="/savings", tags=["Savings Goals"])
app.include_router(ai.router, prefix="/ai", tags=["AI Assistant"])
app.include_router(reports.router, prefix="/reports", tags=["Reports"])
app.include_router(receipts.router, prefix="/receipts", tags=["Receipt OCR"])


@app.get("/health")
def health_check():
    return {"status": "healthy"}
`;
}

export function buildFastApiOracleDbPy(): string {
  return `"""
File: backend/app/database/oracle.py
Description: Parameterized python-oracledb connection pool using environment variables.
"""

import os
import oracledb

ORACLE_USER = os.getenv("ORACLE_USER", "expense_user")
ORACLE_PASSWORD = os.getenv("ORACLE_PASSWORD", "")
ORACLE_DSN = os.getenv("ORACLE_DSN", "localhost:1521/ORCLPDB1")


def get_connection():
    return oracledb.connect(user=ORACLE_USER, password=ORACLE_PASSWORD, dsn=ORACLE_DSN)
`;
}

export function buildPythonPredictionScript(): string {
  return `"""
File: python_analytics/prediction.py
Description: Compares 3-month moving average baseline vs Scikit-learn LinearRegression
             using walk-forward validation on historical monthly net spending.
"""

import numpy as np
import pandas as pd
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, root_mean_squared_error, r2_score


def forecast_monthly_expenses(cleaned_df: pd.DataFrame) -> dict:
    df = cleaned_df[cleaned_df["Transaction_Type"] != "Income"].copy()
    df["Signed_Amount"] = np.where(df["Transaction_Type"] == "Refund", -df["Amount"], df["Amount"])

    monthly = (
        df.groupby(["Year", "Month"], as_index=False)["Signed_Amount"]
        .sum()
        .sort_values(["Year", "Month"])
        .reset_index(drop=True)
    )
    monthly["Net_Spend"] = monthly["Signed_Amount"].clip(lower=0)

    if len(monthly) < 4:
        return {
            "sufficient_data": False,
            "months_available": len(monthly),
            "message": "At least 4 distinct months of history are required for walk-forward ML testing.",
        }

    actuals, baseline_preds, ml_preds = [], [], []
    for idx in range(3, len(monthly)):
        actuals.append(float(monthly.loc[idx, "Net_Spend"]))
        baseline_preds.append(float(monthly.loc[idx - 3 : idx - 1, "Net_Spend"].mean()))

        X_train = np.arange(idx).reshape(-1, 1)
        y_train = monthly.loc[: idx - 1, "Net_Spend"].values
        model = LinearRegression().fit(X_train, y_train)
        ml_preds.append(max(0.0, float(model.predict([[idx]])[0])))

    X_full = np.arange(len(monthly)).reshape(-1, 1)
    y_full = monthly["Net_Spend"].values
    full_model = LinearRegression().fit(X_full, y_full)

    return {
        "sufficient_data": True,
        "months_available": len(monthly),
        "baseline_next_month": round(float(monthly["Net_Spend"].tail(3).mean()), 2),
        "ml_next_month": round(max(0.0, float(full_model.predict([[len(monthly)]])[0])), 2),
        "baseline_mae": round(mean_absolute_error(actuals, baseline_preds), 2),
        "baseline_rmse": round(root_mean_squared_error(actuals, baseline_preds), 2),
        "ml_mae": round(mean_absolute_error(actuals, ml_preds), 2),
        "ml_rmse": round(root_mean_squared_error(actuals, ml_preds), 2),
        "ml_r2": round(r2_score(actuals, ml_preds), 3),
    }
`;
}
