# Evaluation results

Run date: 2026-12-28 · Evaluation date for deadlines: 2026-12-28

**56 / 56 cases passed (100%).**

| Area | Passed |
|---|---|
| HS classification | 16 / 16 |
| CEPA duty | 3 / 3 |
| Origin Optimizer | 6 / 6 |
| Buyer safety | 4 / 4 |
| DepositBack | 6 / 6 |
| Bill audit | 10 / 10 |
| Cost estimate | 1 / 1 |
| HS search (full list) | 10 / 10 |

| Case | Area | Input | Expected | Got | Result |
|---|---|---|---|---|---|
| C01 | HS classification | chikankari embroidered cotton kurtas for women | {"top":"621142","confirm":false} | 621142 (confirm=false) | ✅ |
| C02 | HS classification | block print cotton bedsheets from Jaipur | {"top":"630221","confirm":false} | 630221 (confirm=false) | ✅ |
| C03 | HS classification | Kanpur leather shoes for men | {"top":"640399","confirm":false} | 640399 (confirm=false) | ✅ |
| C04 | HS classification | turmeric powder (haldi) | {"top":"091030","confirm":false} | 091030 (confirm=false) | ✅ |
| C05 | HS classification | basmati rice 1121 | {"top":"100630","confirm":false} | 100630 (confirm=false) | ✅ |
| C06 | HS classification | brass items | {"confirm":true} | 830629 (confirm=true) | ✅ |
| C07 | HS classification | Moradabad brass idol figurine decor | {"top":"830629","confirm":false} | 830629 (confirm=false) | ✅ |
| C08 | HS classification | lithium-ion batteries | {"none":true,"confirm":true} | none (confirm=true) | ✅ |
| C09 | HS classification | copper utensils and brass kitchenware bowls | {"top":"741880","confirm":false} | 741880 (confirm=false) | ✅ |
| C10 | HS classification | embroidered cushion covers | {"confirm":true} | 621142 (confirm=true) | ✅ |
| C11 | HS classification | Haldi | {"top":"091030","confirm":false} | 091030 (confirm=false) | ✅ |
| C12 | HS classification | handmade brass lamp | {"confirm":true} | 830629 (confirm=true) | ✅ |
| C13 | HS classification | women's cotton dress | {"top":"620442","confirm":false} | 620442 (confirm=false) | ✅ |
| C14 | HS classification | cotton kurti tops | {"top":"621142","confirm":false} | 621142 (confirm=false) | ✅ |
| C15 | HS classification | chikan work sarees | {"confirm":true} | 621142 (confirm=true) | ✅ |
| C16 | HS classification | spices | {"confirm":true} | 091030 (confirm=true) | ✅ |
| D01 | CEPA duty | 6211.42 | {"found":true,"saving":5} | saving 5% | ✅ |
| D02 | CEPA duty | 100630 | {"found":true,"saving":0} | saving 0% | ✅ |
| D03 | CEPA duty | 854150 | {"found":false} | not found | ✅ |
| O01 | Origin Optimizer | {"hs_code":"621142","fob_value_inr":1000000,"materials":[{"name":"Cott… | {"qualifies":false,"rvc":32,"fixed_by":"Cotton fabric"} | qualifies=false rvc=32% | ✅ |
| O02 | Origin Optimizer | {"hs_code":"621142","fob_value_inr":1000000,"materials":[{"name":"Cott… | {"qualifies":true} | qualifies=true rvc=100% | ✅ |
| O03 | Origin Optimizer | {"hs_code":"621142","fob_value_inr":1000000,"materials":[{"name":"Cott… | {"qualifies":true,"rvc":45} | qualifies=true rvc=45% | ✅ |
| O04 | Origin Optimizer | {"hs_code":"621142","fob_value_inr":1000000,"materials":[{"name":"Semi… | {"qualifies":false,"ctsh_fail":true} | qualifies=false rvc=90% | ✅ |
| O05 | Origin Optimizer | {"hs_code":"091030","fob_value_inr":300000,"materials":[{"name":"Turme… | {"qualifies":true} | qualifies=true | ✅ |
| O06 | Origin Optimizer | {"hs_code":"091030","fob_value_inr":300000,"materials":[{"name":"Turme… | {"qualifies":false} | qualifies=false | ✅ |
| B01 | Buyer safety | [{"company_name":"Quick Deals FZE","email":"deals@gmail.com"},[{"title… | {"risk":"high"} | high | ✅ |
| B02 | Buyer safety | [{"company_name":"Al Zahra Textiles LLC","website":"alzahra.ae","email… | {"risk":"low"} | low | ✅ |
| B03 | Buyer safety | [{"company_name":"Gulf Star Trading","website":"gulfstar.ae","email":"… | {"risk":"medium"} | medium | ✅ |
| B04 | Buyer safety | [{"company_name":"Ghost Imports"},[]]… | {"risk":"medium"} | medium | ✅ |
| R01 | DepositBack | IRE-2026-104502 | {"status":"READY TO CLAIM"} | READY TO CLAIM | ✅ |
| R02 | DepositBack | IRE-2026-104471 | {"status":"PROOF OF EXIT MISSING"} | PROOF OF EXIT MISSING | ✅ |
| R03 | DepositBack | IRE-2026-104533 | {"status":"EXPIRING SOON - NOT YET EXPORTED"} | EXPIRING SOON - NOT YET EXPORTED | ✅ |
| R04 | DepositBack | IRE-2026-104611 | {"status":"EXPIRED - PENALTY RUNNING"} | EXPIRED - PENALTY RUNNING | ✅ |
| R05 | DepositBack | IRE-2026-104588 | {"status":"ON TRACK - NOT YET EXPORTED"} | ON TRACK - NOT YET EXPORTED | ✅ |
| R06 | DepositBack | IRE-2026-104471 | {"blocked":true} | blocked | ✅ |
| M01 | Bill audit | F1 | {"cat":"in_package"} | in_package | ✅ |
| M02 | Bill audit | F2 | {"cat":"emergency_inform_only"} | emergency_inform_only | ✅ |
| M03 | Bill audit | F3 | {"cat":"outside_package_ask_doctor"} | outside_package_ask_doctor | ✅ |
| M04 | Bill audit | F4 | {"cat":"outside_package_needs_approval"} | outside_package_needs_approval | ✅ |
| M05 | Bill audit | F5 | {"cat":"duplicate_of_package_item"} | duplicate_of_package_item (over 35) | ✅ |
| M06 | Bill audit | F6 | {"cat":"outside_package_needs_approval"} | outside_package_needs_approval | ✅ |
| M07 | Bill audit | F7 | {"cat":"outside_package_needs_approval+rate_or_quantity_dispute","overcharge":60} | outside_package_needs_approval+rate_or_quantity_dispute (over 60) | ✅ |
| M08 | Bill audit | F8 | {"cat":"emergency_inform_only"} | emergency_inform_only | ✅ |
| M09 | Bill audit | F9 | {"cat":"outside_package_needs_approval+rate_or_quantity_dispute","overcharge":20} | outside_package_needs_approval+rate_or_quantity_dispute (over 20) | ✅ |
| M10 | Bill audit | F10 | {"cat":"not_in_package_no_basis"} | not_in_package_no_basis (over 75) | ✅ |
| M11 | Cost estimate | MB-1042 | {"p90_above_cap":true} | P50 6388, P90 7332, cap 6600 | ✅ |
| S01 | HS search (full list) | chilli powder | {"top":"090422"} | 090422, 090421, 090412 | ✅ |
| S02 | HS search (full list) | dried red chilli | {"top":"090421"} | 090421, 090422, 070960 | ✅ |
| S03 | HS search (full list) | haldi powder | {"top":"091030"} | 091030 | ✅ |
| S04 | HS search (full list) | jeera | {"in3":"090931"} | 090932, 090931, 090922 | ✅ |
| S05 | HS search (full list) | agarbatti incense sticks | {"top":"330741"} | 330741 | ✅ |
| S06 | HS search (full list) | basmati rice | {"top":"100630"} | 100630, 100640, 100620 | ✅ |
| S07 | HS search (full list) | ghee | {"top":"040590"} | 040590, 040510, 040520 | ✅ |
| S08 | HS search (full list) | cotton bed linen printed | {"top":"630221"} | 630221, 630231, 630239 | ✅ |
| S09 | HS search (full list) | hand knotted wool carpet | {"top":"570110"} | 570110, 570190, 570241 | ✅ |
| S10 | HS search (full list) | 090422 | {"estimated":true,"saving":5} | estimated=true saving=5 | ✅ |
