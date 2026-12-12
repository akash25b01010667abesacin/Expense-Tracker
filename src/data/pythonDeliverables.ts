export function buildPythonCleaningScript(): string {
  return `"""
File: python/expense_cleaning.py
Project: Personal Expense Tracker and Budget Dashboard (Banking & Finance)
Description:
    Loads raw banking/expense CSV transactions, resolves data-quality anomalies
    (missing categories, duplicate records, mixed date formats, invalid amounts),
    performs keyword-based expense categorisation, separates refunds & income,
    computes monthly net spending summaries, and exports cleaned_expenses.csv
    ready for Oracle Database loading.
"""

from pathlib import Path
import re
import numpy as np
import pandas as pd


# ---------------------------------------------------------------------------
# 1. KEYWORD CLASSIFICATION DICTIONARY
# ---------------------------------------------------------------------------
CATEGORY_KEYWORDS = {
    "Food": [
        "swiggy", "zomato", "starbucks", "haldiram", "chai point",
        "restaurant", "cafe", "coffee", "lunch", "dinner", "food"
    ],
    "Groceries": [
        "blinkit", "zepto", "bigbasket", "dmart", "supermarket",
        "grocery", "groceries", "milk", "produce", "ration"
    ],
    "Shopping": [
        "amazon", "flipkart", "myntra", "apparel", "electronics",
        "mall", "trends", "shopping"
    ],
    "Transportation": [
        "uber", "ola", "metro", "petrol", "indian oil", "fuel",
        "cab", "auto", "commute", "parking"
    ],
    "Rent": ["rent", "prestige homes", "landlord", "apartment", "lease"],
    "Electricity": ["tata power", "electricity", "bescom", "power bill"],
    "Healthcare": ["apollo", "1mg", "pharmacy", "hospital", "clinic", "medicine"],
    "Education": ["coursera", "udemy", "books", "crossword", "course", "bootcamp"],
    "Entertainment": ["bookmyshow", "pvr", "netflix", "spotify", "imax", "cinema"],
    "Travel": ["irctc", "indigo", "makemytrip", "flight", "train", "hotel"],
    "Others": ["airtel", "broadband", "mobile", "urban company", "salary", "freelance"]
}

VALID_CATEGORIES = set(CATEGORY_KEYWORDS.keys()) | {"Uncategorised"}


def load_raw_dataset(csv_path: Path) -> pd.DataFrame:
    """Load the raw CSV file as strings first so we can safely inspect anomalies."""
    print(f"[1/7] Loading raw dataset from: {csv_path}")
    df = pd.read_csv(csv_path, dtype=str, keep_default_na=False)
    print(f"      Loaded {len(df)} raw rows and {len(df.columns)} columns.")
    return df


def parse_mixed_date(raw_date: str):
    """
    Parse multiple date formats cleanly without ambiguous day/month swaps:
    Supports YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY, and DD-Mon-YYYY.
    Returns pd.NaT for invalid calendar dates (e.g., 2026-02-30).
    """
    value = str(raw_date).strip()
    if not value:
        return pd.NaT

    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%d/%m/%Y", "%d-%b-%Y"):
        try:
            return pd.to_datetime(value, format=fmt, exact=True)
        except ValueError:
            continue
    return pd.NaT


def clean_amount(raw_amount: str, tx_type: str) -> float:
    """
    Strip currency symbols (INR/Rs/commas), validate numeric values,
    and normalize refunds to positive values while rejecting <= 0 expenses.
    """
    cleaned = re.sub(r"[₹$,\\s]", "", str(raw_amount).strip())
    if cleaned.upper() in {"", "NULL", "NA", "N/A", "NAN", "NONE"}:
        return np.nan

    try:
        numeric = float(cleaned)
    except ValueError:
        return np.nan

    if tx_type == "Refund":
        return abs(numeric) if abs(numeric) > 0 else np.nan

    return numeric if numeric > 0 else np.nan


def categorise_transaction(row: pd.Series) -> str:
    """
    Preserve valid existing categories. If missing/NULL/N/A, classify using
    merchant + description keywords; otherwise mark as 'Uncategorised'.
    """
    existing = str(row["Category"]).strip()
    if existing and existing.upper() not in {"NULL", "NA", "N/A", "NONE", "NAN"}:
        if existing in VALID_CATEGORIES:
            return existing

    haystack = f"{row['Description']} {row['Merchant']}".lower()
    for category, keywords in CATEGORY_KEYWORDS.items():
        if any(kw in haystack for kw in keywords):
            return category

    return "Uncategorised"


def clean_and_transform(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """Execute the complete cleaning pipeline and return cleaned DataFrame + audit metrics."""
    audit = {"raw_rows": len(df)}

    # Step 2: Clean & standardize Transaction_Type
    df["Transaction_Type"] = df["Transaction_Type"].str.strip()
    df["Transaction_Type"] = np.where(
        df["Transaction_Type"].isin(["Expense", "Refund", "Income"]),
        df["Transaction_Type"],
        "Expense",
    )

    # Step 3: Parse dates & drop invalid calendar dates
    df["Parsed_Date"] = df["Transaction_Date"].apply(parse_mixed_date)
    invalid_dates = df["Parsed_Date"].isna().sum()
    audit["invalid_dates_dropped"] = int(invalid_dates)
    df = df[df["Parsed_Date"].notna()].copy()

    # Step 4: Validate & normalize Amount
    df["Clean_Amount"] = df.apply(
        lambda r: clean_amount(r["Amount"], r["Transaction_Type"]), axis=1
    )
    invalid_amounts = df["Clean_Amount"].isna().sum()
    audit["invalid_amounts_dropped"] = int(invalid_amounts)
    df = df[df["Clean_Amount"].notna()].copy()

    # Step 5: Remove duplicate transactions (by ID and composite key)
    before_dedup = len(df)
    df["Transaction_ID"] = df["Transaction_ID"].str.strip()
    df = df.drop_duplicates(subset=["Transaction_ID"], keep="first")
    df["_dedup_key"] = (
        df["Parsed_Date"].dt.strftime("%Y-%m-%d")
        + "|" + df["Description"].str.strip().str.lower()
        + "|" + df["Clean_Amount"].round(2).astype(str)
        + "|" + df["Merchant"].str.strip().str.lower()
    )
    df = df.drop_duplicates(subset=["_dedup_key"], keep="first").drop(columns=["_dedup_key"])
    audit["duplicates_removed"] = int(before_dedup - len(df))

    # Step 6: Keyword-based expense categorisation
    missing_mask = df["Category"].str.strip().isin(["", "NULL", "NA", "N/A", "NONE", "NAN"])
    df["Category"] = df.apply(categorise_transaction, axis=1)
    audit["missing_categories_auto_fixed"] = int((missing_mask & (df["Category"] != "Uncategorised")).sum())
    audit["uncategorised_retained"] = int((df["Category"] == "Uncategorised").sum())

    # Step 7: Extract clean ISO date, Month, and Year
    df["Transaction_Date"] = df["Parsed_Date"].dt.strftime("%Y-%m-%d")
    df["Month"] = df["Parsed_Date"].dt.month
    df["Year"] = df["Parsed_Date"].dt.year
    df["Amount"] = df["Clean_Amount"].round(2)

    output_cols = [
        "Transaction_ID", "Transaction_Date", "Description", "Amount",
        "Transaction_Type", "Category", "Payment_Method", "Merchant", "Month", "Year"
    ]
    cleaned_df = df[output_cols].sort_values("Transaction_Date").reset_index(drop=True)
    audit["cleaned_rows"] = len(cleaned_df)
    return cleaned_df, audit


def print_monthly_summary(cleaned_df: pd.DataFrame) -> None:
    """Compute monthly gross expenses, refunds deducted, net spend, and income."""
    expenses = cleaned_df[cleaned_df["Transaction_Type"] == "Expense"].groupby(["Year", "Month"])["Amount"].sum()
    refunds = cleaned_df[cleaned_df["Transaction_Type"] == "Refund"].groupby(["Year", "Month"])["Amount"].sum()
    income = cleaned_df[cleaned_df["Transaction_Type"] == "Income"].groupby(["Year", "Month"])["Amount"].sum()

    summary = pd.DataFrame({
        "Total_Expenses": expenses,
        "Total_Refunds": refunds,
        "Total_Income": income,
    }).fillna(0.0)
    summary["Net_Spending"] = (summary["Total_Expenses"] - summary["Total_Refunds"]).clip(lower=0)

    print("\\n=== Monthly Financial Summary (INR) ===")
    print(summary.round(2).to_string())


def main():
    base_dir = Path(__file__).resolve().parent.parent
    raw_path = base_dir / "dataset" / "raw_expenses.csv"
    out_path = base_dir / "dataset" / "cleaned_expenses.csv"

    raw_df = load_raw_dataset(raw_path)
    cleaned_df, audit = clean_and_transform(raw_df)

    print("\\n=== Data Quality Audit Summary ===")
    for k, v in audit.items():
        print(f"  - {k}: {v}")

    print_monthly_summary(cleaned_df)
    cleaned_df.to_csv(out_path, index=False)
    print(f"\\n[DONE] Exported cleaned dataset to: {out_path}")


if __name__ == "__main__":
    main()
`;
}

export function buildJupyterNotebookJson(): string {
  const notebook = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: {
        display_name: 'Python 3',
        language: 'python',
        name: 'python3',
      },
      language_info: {
        name: 'python',
        version: '3.11.0',
      },
    },
    cells: [
      {
        cell_type: 'markdown',
        metadata: {},
        source: [
          '# Personal Expense Tracker — Data Cleaning & Exploratory Analysis\n',
          '\n',
          '**Domain:** Banking and Finance  \n',
          '**Objective:** Inspect `raw_expenses.csv`, resolve data-quality anomalies, apply keyword-based categorisation, deduct refunds from expenses, exclude income from spending totals, and export `cleaned_expenses.csv` for Oracle Database ingestion.',
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          'import pandas as pd\n',
          'import numpy as np\n',
          'from pathlib import Path\n',
          'from expense_cleaning import load_raw_dataset, clean_and_transform, print_monthly_summary\n',
          '\n',
          'raw_path = Path("../dataset/raw_expenses.csv")\n',
          'raw_df = load_raw_dataset(raw_path)\n',
          'raw_df.head(10)',
        ],
      },
      {
        cell_type: 'markdown',
        metadata: {},
        source: [
          '## 1. Inspect Missing Values & Raw Data Quality Issues\n',
          'Before cleaning, we inspect blank categories, duplicate `Transaction_ID` values, invalid amounts, and mixed date strings.',
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          'print("Duplicate Transaction_ID count:", raw_df["Transaction_ID"].duplicated().sum())\n',
          'print("Blank/NULL Category count:", raw_df["Category"].isin(["", "NULL", "N/A"]).sum())\n',
          'print("Transaction Type distribution:\\n", raw_df["Transaction_Type"].value_counts())',
        ],
      },
      {
        cell_type: 'markdown',
        metadata: {},
        source: [
          '## 2. Run Cleaning & Keyword Categorisation Pipeline\n',
          'Every step is modularized inside `expense_cleaning.py` so both automated batch runs and interactive notebook exploration stay identical.',
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          'cleaned_df, audit = clean_and_transform(raw_df)\n',
          'pd.Series(audit, name="Count")',
        ],
      },
      {
        cell_type: 'markdown',
        metadata: {},
        source: [
          '## 3. Monthly Financial Summary & Category Breakdown\n',
          'Remember the core banking rule: **Refunds reduce net spending**, while **Income is excluded from expense totals**.',
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          'print_monthly_summary(cleaned_df)\n',
          '\n',
          'category_summary = (\n',
          '    cleaned_df[cleaned_df["Transaction_Type"] != "Income"]\n',
          '    .assign(Signed_Amount=lambda d: np.where(d["Transaction_Type"] == "Refund", -d["Amount"], d["Amount"]))\n',
          '    .groupby("Category")["Signed_Amount"]\n',
          '    .sum()\n',
          '    .sort_values(ascending=False)\n',
          ')\n',
          'category_summary',
        ],
      },
      {
        cell_type: 'code',
        execution_count: null,
        metadata: {},
        outputs: [],
        source: [
          'out_path = Path("../dataset/cleaned_expenses.csv")\n',
          'cleaned_df.to_csv(out_path, index=False)\n',
          'print(f"Saved {len(cleaned_df)} cleaned transactions to {out_path}")',
        ],
      },
    ],
  };

  return JSON.stringify(notebook, null, 2);
}
