import openpyxl
import json
import os
import math

EXCEL_PATH = '/home/alvarocruz/Documentos/2026/Motor_Rentabilidade/reference/CalcRent_Corporate_V20250507_1600.xlsx'
OUTPUT_PATH = '/home/alvarocruz/Documentos/2026/Motor_Rentabilidade/src/data/oracle-tables.json'

print("Opening workbook...")
wb = openpyxl.load_workbook(EXCEL_PATH, data_only=True, read_only=True)

# 1. BASE_FINAL
print("Parsing BASE_FINAL...")
ws_final = wb['BASE_FINAL']
segments_data = {
    'Corporate': {'coi': 0.1274, 'tax_rate': 0.3382, 'default_model': 'IRB'},
    'SCIB': {'coi': 0.2533, 'tax_rate': 0.3347, 'default_model': 'IRB'},
    'GIU': {'coi': 0.2415, 'tax_rate': 0.3521, 'default_model': 'STD'},
    'Universidades': {'coi': 0.2097, 'tax_rate': 0.3500, 'default_model': 'STD'},
    'E3': {'coi': 0.2431, 'tax_rate': 0.3595, 'default_model': 'STD'},
    'Private': {'coi': 0.4446, 'tax_rate': 0.3547, 'default_model': 'STD'}
}

financial_guarantees = []
non_financial_guarantees = []

for row in ws_final.iter_rows(values_only=True):
    cat = row[0]
    if cat == 'GARANTIA':
        g_type = row[2]
        name = row[3]
        if g_type == 'FINANCEIRA':
            mitig = row[4]
            haircut = row[5]
            if name:
                financial_guarantees.append({
                    'name': str(name).strip(),
                    'mitigation': float(mitig) if mitig is not None else 1.0,
                    'haircut': float(haircut) if haircut is not None else 0.0
                })
        elif g_type == 'NÃO FINANCEIRA':
            if name:
                non_financial_guarantees.append({
                    'name': str(name).strip(),
                    'mitigation': float(row[4]) if row[4] is not None else 0.0,
                    'haircut': float(row[5]) if row[5] is not None else 0.0,
                    'lgd': float(row[6]) if len(row) > 6 and row[6] is not None else 0.4
                })

# 2. BASE_PD_LGD
print("Parsing BASE_PD_LGD...")
ws_pd = wb['BASE_PD_LGD']
ratings = []
products = []

for row in ws_pd.iter_rows(values_only=True):
    r_val = row[1]
    # Check if row is rating
    if isinstance(r_val, (int, float)):
        ratings.append({
            'rating': round(float(r_val), 1),
            'pd_ifrs9': float(row[2]) if row[2] is not None else 0.0,
            'pd_econ': float(row[3]) if row[3] is not None else 0.0,
            'pd_ifrs9_incorp': float(row[4]) if row[4] is not None else 0.0,
            'pd_econ_incorp': float(row[5]) if row[5] is not None else 0.0,
            'pd_rwa_scib': float(row[6]) if row[6] is not None else 0.0,
            'pd_rwa_corporate': float(row[7]) if row[7] is not None else 0.0,
            'pd_rwa_incorp': float(row[8]) if row[8] is not None else 0.0
        })
    
    # Products table in cols 11-18 (0-indexed: 11 to 18)
    p_name = row[11]
    if p_name and p_name != 'PRODUTO' and not str(p_name).startswith('||') and not str(p_name).startswith('Se for'):
        try:
            products.append({
                'name': str(p_name).strip(),
                'maturity': True if str(row[12]).lower() in ['sim', '1'] else False,
                'k2': float(row[13]) if row[13] not in [None, '#N/A'] else 1.0,
                'lgd_irb': float(row[14]) if row[14] not in [None, '#N/A'] else 0.4,
                'lgd_cer': float(row[15]) if row[15] not in [None, '#N/A'] else 0.4,
                'lgd_ifrs9': float(row[16]) if row[16] not in [None, '#N/A'] else 0.4,
                'lgd_ifrs9_cib': float(row[17]) if row[17] not in [None, '#N/A'] else 0.4
            })
        except Exception as e:
            pass

# 3. PTAX_COE_PROXY
print("Parsing PTAX_COE_PROXY...")
ws_ptax = wb['PTAX_COE_PROXY']
currencies = {}
ptax_rows = list(ws_ptax.iter_rows(values_only=True))
for row in ptax_rows[1:13]:
    c_name = row[1]
    rate = row[3]
    if c_name and rate:
        try:
            currencies[str(c_name).strip()] = float(rate)
        except:
            pass

# 4. SA-CCR SF factors
saccr_factors = {
    'Juros': {'sf': 0.005, 'name_en': 'Rates'},
    'Câmbio': {'sf': 0.04, 'name_en': 'FX'},
    'Ações': {'sf': 0.32, 'name_en': 'Equity single'},
    'Commodities': {'sf': 0.18, 'name_en': 'Agricultural/Oil&Gas'},
    'Outros': {'sf': 0.20, 'name_en': 'Equity index'}
}

# 5. Global constants
constants = {
    'capital_reg_pct': 0.15,
    'remk_pct': 0.129,
    'coe_annual': 0.1470,
    'coe_monthly': (1.0 + 0.1470)**(1.0/12.0) - 1.0,
    'taxa_rem_recursos_livres_annual': 0.019,
    'turnover_large_corp_eur': 500000000.0,
    'lgd_large_corp_firb': 0.40,
    'currency_mismatch_haircut': 0.1131,
    'sme_factor_threshold_brl': 2500000.0,
    'sme_factor_low': 0.7619,
    'sme_factor_high': 0.8500
}

# 6. Portfolio test cases
portfolio_golden_cases = [
    {
        'id': 'CASE-01-SCIB',
        'operation_id': 1,
        'group': 'abc',
        'segment': 'SCIB',
        'large_corporate': True,
        'internal_rating': 6.0,
        'product': 'Comex',
        'spread_annual': 0.015,
        'fee_year_1': 0.0,
        'principal': 1000000.0,
        'term_months': 12,
        'amortization': 'Bullet',
        'interest_amortization': 'Bullet',
        'grace_months': 0,
        'expected_outputs': {
            'rwa_total_mean': 293695.434581834,
            'rwa_mean_year_1': 293695.434581834,
            'bdi_year_1': 11667.7060098737,
            'rorwa_year_1': 0.0397272297626496,
            'roae_year_1': 0.264848198417664,
            'rorwa_total': 0.0397272297626496
        }
    },
    {
        'id': 'CASE-02-CORP',
        'operation_id': 2,
        'group': 'abc',
        'segment': 'Corporate',
        'large_corporate': True,
        'internal_rating': 6.0,
        'product': 'Comex',
        'spread_annual': 0.015,
        'fee_year_1': 0.0,
        'principal': 1000000.0,
        'term_months': 12,
        'amortization': 'Bullet',
        'interest_amortization': 'Bullet',
        'grace_months': 0,
        'expected_outputs': {
            'rwa_total_mean': 564693.054251726,
            'rwa_mean_year_1': 564693.054251726,
            'bdi_year_1': 14534.4754491426,
            'rorwa_year_1': 0.0257387182996296,
            'roae_year_1': 0.171591455330864,
            'rorwa_total': 0.0257387182996296
        }
    },
    {
        'id': 'CASE-03-PORTFOLIO-AGGREGATE',
        'operations': ['CASE-01-SCIB', 'CASE-02-CORP'],
        'expected_outputs': {
            'rwa_total_mean_portfolio': 858388.48883356,
            'rwa_mean_year_1_portfolio': 858388.48883356,
            'rorwa_total_portfolio': 0.0305248518588848,
            'rorwa_year_1_portfolio': 0.0305248518588848
        }
    }
]

data = {
    'constants': constants,
    'segments': segments_data,
    'ratings': ratings,
    'products': products,
    'financial_guarantees': financial_guarantees,
    'non_financial_guarantees': non_financial_guarantees,
    'saccr_factors': saccr_factors,
    'currencies': currencies,
    'portfolio_golden_cases': portfolio_golden_cases
}

os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
with open(OUTPUT_PATH, 'w', encoding='utf-8') as f:
    json.dump(data, f, indent=2, ensure_ascii=False)

print(f"Successfully extracted oracle tables to {OUTPUT_PATH}")
print(f"- Ratings count: {len(ratings)}")
print(f"- Products count: {len(products)}")
print(f"- Financial guarantees: {len(financial_guarantees)}")
print(f"- Non-financial guarantees: {len(non_financial_guarantees)}")
print(f"- Currencies count: {len(currencies)}")
print(f"- Golden cases count: {len(portfolio_golden_cases)}")
wb.close()
