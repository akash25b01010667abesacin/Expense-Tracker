export const ER_DIAGRAM_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 760" width="1200" height="760" font-family="Plus Jakarta Sans, Arial, sans-serif">
  <defs>
    <marker id="crows-many" viewBox="0 0 16 16" refX="14" refY="8" markerWidth="12" markerHeight="12" orient="auto">
      <path d="M 0 8 L 14 2 M 0 8 L 14 8 M 0 8 L 14 14 M 2 2 L 2 14" stroke="#475569" stroke-width="1.6" fill="none"/>
    </marker>
    <marker id="one-bar" viewBox="0 0 12 16" refX="6" refY="8" markerWidth="10" markerHeight="12" orient="auto">
      <path d="M 6 2 L 6 14 M 10 2 L 10 14" stroke="#475569" stroke-width="1.6" fill="none"/>
    </marker>
  </defs>

  <rect width="1200" height="760" fill="#F8FAFC"/>
  <text x="40" y="44" font-size="22" font-weight="700" fill="#0F172A">Oracle 19c/21c Relational Schema — Entity-Relationship Diagram</text>
  <text x="40" y="68" font-size="13" fill="#475569">Personal Expense Tracker &amp; Budget Dashboard (3NF Normalized Banking &amp; Finance Schema)</text>

  <!-- Relationship Connectors -->
  <!-- USERS (1) -> TRANSACTIONS (N) -->
  <path d="M 310 165 L 445 165 L 445 270 L 490 270" stroke="#475569" stroke-width="1.8" fill="none" marker-start="url(#one-bar)" marker-end="url(#crows-many)"/>
  <text x="360" y="156" font-size="11" font-weight="600" fill="#334155">1 : N (owns)</text>

  <!-- CATEGORIES (1) -> TRANSACTIONS (N) -->
  <path d="M 310 420 L 445 420 L 445 330 L 490 330" stroke="#475569" stroke-width="1.8" fill="none" marker-start="url(#one-bar)" marker-end="url(#crows-many)"/>
  <text x="342" y="410" font-size="11" font-weight="600" fill="#334155">1 : N (classifies)</text>

  <!-- PAYMENT_METHODS (1) -> TRANSACTIONS (N) -->
  <path d="M 310 620 L 465 620 L 465 390 L 490 390" stroke="#475569" stroke-width="1.8" fill="none" marker-start="url(#one-bar)" marker-end="url(#crows-many)"/>
  <text x="345" y="610" font-size="11" font-weight="600" fill="#334155">1 : N (paid via)</text>

  <!-- USERS (1) -> MONTHLY_BUDGETS (N) -->
  <path d="M 310 135 L 870 135 L 870 160 L 900 160" stroke="#0F766E" stroke-width="1.8" stroke-dasharray="5,3" fill="none" marker-start="url(#one-bar)" marker-end="url(#crows-many)"/>
  <text x="580" y="126" font-size="11" font-weight="600" fill="#0F766E">1 : N (configures)</text>

  <!-- CATEGORIES (1) -> MONTHLY_BUDGETS (N) -->
  <path d="M 310 450 L 845 450 L 845 215 L 900 215" stroke="#0F766E" stroke-width="1.8" stroke-dasharray="5,3" fill="none" marker-start="url(#one-bar)" marker-end="url(#crows-many)"/>

  <!-- MONTHLY_BUDGETS (1) -> BUDGET_ALERTS (N) -->
  <path d="M 1030 355 L 1030 430" stroke="#B91C1C" stroke-width="1.8" fill="none" marker-start="url(#one-bar)" marker-end="url(#crows-many)"/>
  <text x="1040" y="398" font-size="11" font-weight="600" fill="#B91C1C">1 : N (triggers)</text>

  <!-- USERS (1) -> BUDGET_ALERTS (N) -->
  <path d="M 190 270 L 190 300 L 860 300 L 860 510 L 900 510" stroke="#64748B" stroke-width="1.5" stroke-dasharray="3,3" fill="none" marker-end="url(#crows-many)"/>

  <!-- TABLE 1: USERS -->
  <g transform="translate(40, 100)">
    <rect width="270" height="170" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect width="270" height="36" rx="8" fill="#0F172A"/>
    <rect y="28" width="270" height="8" fill="#0F172A"/>
    <text x="14" y="23" font-size="13" font-weight="700" fill="#FFFFFF">USERS</text>
    <text x="256" y="23" font-size="10" text-anchor="end" fill="#94A3B8">MASTER</text>
    <text x="14" y="58" font-size="12" font-family="JetBrains Mono, monospace" fill="#0F172A"><tspan font-weight="700" fill="#0284C7">PK</tspan>  user_id NUMBER(10)</text>
    <text x="14" y="80" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    full_name VARCHAR2(100)</text>
    <text x="14" y="102" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#7C3AED">UK</tspan>  email VARCHAR2(150)</text>
    <text x="14" y="124" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    currency_code CHAR(3)</text>
    <text x="14" y="146" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    created_at TIMESTAMP</text>
  </g>

  <!-- TABLE 2: CATEGORIES -->
  <g transform="translate(40, 330)">
    <rect width="270" height="170" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect width="270" height="36" rx="8" fill="#0F172A"/>
    <rect y="28" width="270" height="8" fill="#0F172A"/>
    <text x="14" y="23" font-size="13" font-weight="700" fill="#FFFFFF">CATEGORIES</text>
    <text x="256" y="23" font-size="10" text-anchor="end" fill="#94A3B8">LOOKUP</text>
    <text x="14" y="58" font-size="12" font-family="JetBrains Mono, monospace" fill="#0F172A"><tspan font-weight="700" fill="#0284C7">PK</tspan>  category_id NUMBER(10)</text>
    <text x="14" y="80" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#7C3AED">UK</tspan>  category_name VARCHAR2(50)</text>
    <text x="14" y="102" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    category_group VARCHAR2(30)</text>
    <text x="14" y="124" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    is_essential CHAR(1)</text>
    <text x="14" y="146" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    description VARCHAR2(200)</text>
  </g>

  <!-- TABLE 3: PAYMENT_METHODS -->
  <g transform="translate(40, 540)">
    <rect width="270" height="150" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect width="270" height="36" rx="8" fill="#0F172A"/>
    <rect y="28" width="270" height="8" fill="#0F172A"/>
    <text x="14" y="23" font-size="13" font-weight="700" fill="#FFFFFF">PAYMENT_METHODS</text>
    <text x="256" y="23" font-size="10" text-anchor="end" fill="#94A3B8">LOOKUP</text>
    <text x="14" y="58" font-size="12" font-family="JetBrains Mono, monospace" fill="#0F172A"><tspan font-weight="700" fill="#0284C7">PK</tspan>  payment_method_id NUMBER</text>
    <text x="14" y="80" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#7C3AED">UK</tspan>  method_name VARCHAR2(40)</text>
    <text x="14" y="102" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    channel_type VARCHAR2(30)</text>
    <text x="14" y="124" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    is_active CHAR(1)</text>
  </g>

  <!-- TABLE 4: TRANSACTIONS (Central Fact Table) -->
  <g transform="translate(490, 200)">
    <rect width="310" height="325" rx="8" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>
    <rect width="310" height="38" rx="8" fill="#0F766E"/>
    <rect y="30" width="310" height="8" fill="#0F766E"/>
    <text x="14" y="24" font-size="13" font-weight="700" fill="#FFFFFF">TRANSACTIONS</text>
    <text x="296" y="24" font-size="10" text-anchor="end" fill="#CCFBF1">CORE FACT</text>
    <text x="14" y="60" font-size="12" font-family="JetBrains Mono, monospace" fill="#0F172A"><tspan font-weight="700" fill="#0284C7">PK</tspan>  transaction_id VARCHAR2(20)</text>
    <text x="14" y="84" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#D97706">FK</tspan>  user_id NUMBER(10)</text>
    <text x="14" y="108" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#D97706">FK</tspan>  category_id NUMBER(10)</text>
    <text x="14" y="132" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#D97706">FK</tspan>  payment_method_id NUMBER</text>
    <text x="14" y="156" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    transaction_date DATE NOT NULL</text>
    <text x="14" y="180" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    description VARCHAR2(255)</text>
    <text x="14" y="204" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    amount NUMBER(12,2) CHECK &gt;0</text>
    <text x="14" y="228" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    transaction_type VARCHAR2(15)</text>
    <text x="14" y="252" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    merchant VARCHAR2(120)</text>
    <text x="14" y="276" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    txn_month NUMBER(2) (1..12)</text>
    <text x="14" y="300" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    txn_year NUMBER(4)</text>
  </g>

  <!-- TABLE 5: MONTHLY_BUDGETS -->
  <g transform="translate(900, 125)">
    <rect width="265" height="230" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect width="265" height="36" rx="8" fill="#0F172A"/>
    <rect y="28" width="265" height="8" fill="#0F172A"/>
    <text x="14" y="23" font-size="13" font-weight="700" fill="#FFFFFF">MONTHLY_BUDGETS</text>
    <text x="251" y="23" font-size="10" text-anchor="end" fill="#94A3B8">PLAN</text>
    <text x="14" y="58" font-size="12" font-family="JetBrains Mono, monospace" fill="#0F172A"><tspan font-weight="700" fill="#0284C7">PK</tspan>  budget_id NUMBER(10)</text>
    <text x="14" y="82" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#D97706">FK</tspan>  user_id NUMBER(10)</text>
    <text x="14" y="106" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#D97706">FK</tspan>  category_id NUMBER(10)</text>
    <text x="14" y="130" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#7C3AED">UK</tspan>  budget_month NUMBER(2)</text>
    <text x="14" y="154" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#7C3AED">UK</tspan>  budget_year NUMBER(4)</text>
    <text x="14" y="178" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    budget_limit NUMBER(12,2)</text>
    <text x="14" y="202" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    updated_at TIMESTAMP</text>
  </g>

  <!-- TABLE 6: BUDGET_ALERTS -->
  <g transform="translate(900, 430)">
    <rect width="265" height="270" rx="8" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5"/>
    <rect width="265" height="36" rx="8" fill="#991B1B"/>
    <rect y="28" width="265" height="8" fill="#991B1B"/>
    <text x="14" y="23" font-size="13" font-weight="700" fill="#FFFFFF">BUDGET_ALERTS</text>
    <text x="251" y="23" font-size="10" text-anchor="end" fill="#FECACA">PL/SQL</text>
    <text x="14" y="58" font-size="12" font-family="JetBrains Mono, monospace" fill="#0F172A"><tspan font-weight="700" fill="#0284C7">PK</tspan>  alert_id NUMBER(10)</text>
    <text x="14" y="82" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#D97706">FK</tspan>  budget_id NUMBER(10)</text>
    <text x="14" y="106" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#D97706">FK</tspan>  user_id NUMBER(10)</text>
    <text x="14" y="130" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155"><tspan font-weight="700" fill="#D97706">FK</tspan>  category_id NUMBER(10)</text>
    <text x="14" y="154" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    actual_net_spend NUMBER(12,2)</text>
    <text x="14" y="178" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    breach_amount NUMBER(12,2)</text>
    <text x="14" y="202" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    alert_status VARCHAR2(20)</text>
    <text x="14" y="226" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    alert_message VARCHAR2(400)</text>
    <text x="14" y="250" font-size="12" font-family="JetBrains Mono, monospace" fill="#334155">    created_at TIMESTAMP</text>
  </g>

  <!-- Legend -->
  <g transform="translate(490, 565)">
    <rect width="310" height="125" rx="8" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2"/>
    <text x="16" y="26" font-size="12" font-weight="700" fill="#0F172A">Schema Legend &amp; Normalization Rules</text>
    <text x="16" y="50" font-size="11.5" font-family="JetBrains Mono, monospace" fill="#0284C7">PK = Primary Key (Indexed)</text>
    <text x="16" y="70" font-size="11.5" font-family="JetBrains Mono, monospace" fill="#D97706">FK = Foreign Key (Referential Integrity)</text>
    <text x="16" y="90" font-size="11.5" font-family="JetBrains Mono, monospace" fill="#7C3AED">UK = Composite / Natural Unique Key</text>
    <text x="16" y="110" font-size="11" fill="#475569">Deduplicated Alerts via UK (user, cat, month, year, status)</text>
  </g>
</svg>`;
