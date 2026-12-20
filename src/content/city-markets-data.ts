/**
 * 2024 (and 2023) HMDA numbers for two metro areas that are not among the 100 largest, so they are not
 * in metro-areas-data.ts: Bakersfield, CA (MSA/MD 12540) and Visalia, CA (MSA/MD 47300). They feed the
 * city market pages at /markets/city.
 *
 * Source: CFPB / FFIEC HMDA Data Browser aggregations API
 * (https://ffiec.cfpb.gov/v2/data-browser-api/view/aggregations), fetched 2026-12-20, one MSA/MD code
 * per query, with the same filters as metro-areas-data.ts: actions_taken=1..8, and for originated loans
 * (actions_taken=1) loan_types=1..4 and loan_purposes=1,2,31,32,4,5. Same shape as METRO_AREA_HMDA.
 * comparableTo2023 follows the rule in metro-areas-data.ts (2023 within -12% / +20% of 2024): true for
 * Bakersfield, false for Visalia. Dollar sums are HMDA public loan amounts, banded to $10,000 midpoints.
 */
import type { CountSum } from "@/content/market-report";
import type { MetroAreaHmda } from "@/content/metro-areas-data";

export const CITY_HMDA_FETCHED_ON = "2026-12-20";

const cs = (count: number, sum: number): CountSum => ({ count, sum });

export const CITY_EXTRA_HMDA: Readonly<Record<string, MetroAreaHmda>> = {
  // Bakersfield, CA
  "12540": {
    y2024: {
      actions: { originated: cs(13665, 3930785000), approvedNotAccepted: cs(1091, 232015000), denied: cs(4986, 940650000), withdrawn: cs(3828, 1063440000), incomplete: cs(1446, 284500000), purchased: cs(3490, 1161700000), preapprovalDenied: cs(5, 1875000), preapprovalApprovedNotAccepted: cs(24, 8760000) },
      loanTypes: { conventional: cs(8883, 2226055000), fha: cs(3672, 1279130000), va: cs(1088, 419490000), usda: cs(22, 6110000) },
      purposes: { purchase: cs(8298, 2837840000), homeImprovement: cs(766, 66200000), refinance: cs(1102, 432300000), cashOutRefinance: cs(2103, 478375000), other: cs(1385, 113485000), notApplicable: cs(11, 2585000) },
    },
    y2023: { actions: { originated: cs(11838, 3220160000), approvedNotAccepted: cs(842, 187960000), denied: cs(4537, 803135000), withdrawn: cs(3471, 922625000), incomplete: cs(1342, 252490000), purchased: cs(3177, 1069295000), preapprovalDenied: cs(10, 2900000), preapprovalApprovedNotAccepted: cs(18, 5330000) } },
    comparableTo2023: true,
  },
  // Visalia, CA
  "47300": {
    y2024: {
      actions: { originated: cs(5725, 1552765000), approvedNotAccepted: cs(333, 65315000), denied: cs(2205, 383455000), withdrawn: cs(1549, 430105000), incomplete: cs(619, 134505000), purchased: cs(1498, 491130000), preapprovalDenied: cs(2, 730000), preapprovalApprovedNotAccepted: cs(5, 1425000) },
      loanTypes: { conventional: cs(3795, 881275000), fha: cs(1567, 530545000), va: cs(357, 139315000), usda: cs(6, 1630000) },
      purposes: { purchase: cs(3307, 1073055000), homeImprovement: cs(359, 31945000), refinance: cs(518, 183320000), cashOutRefinance: cs(993, 216675000), other: cs(531, 43625000), notApplicable: cs(17, 4145000) },
    },
    y2023: { actions: { originated: cs(4480, 1195070000), approvedNotAccepted: cs(241, 47125000), denied: cs(1977, 318705000), withdrawn: cs(1432, 377480000), incomplete: cs(585, 115885000), purchased: cs(1480, 535410000), preapprovalDenied: cs(0, 0), preapprovalApprovedNotAccepted: cs(6, 2130000) } },
    comparableTo2023: false,
  },
};
