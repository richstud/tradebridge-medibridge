// Agent definitions: system prompts and tool schemas.
// The browser never sends prompts or tools; it only names the agent.
// Tools are executed in the browser (data lookups, PDFs) or by /api/search.

const COMMON_TOOLS = [
  {
    name: "ask_user",
    description:
      "Ask the user a short clarifying question when a required detail is missing or your confidence is low. Offer 2-4 options when possible. The run pauses until the user answers.",
    input_schema: {
      type: "object",
      properties: {
        question: { type: "string" },
        options: { type: "array", items: { type: "string" } },
      },
      required: ["question"],
    },
  },
  {
    name: "request_human_approval",
    description:
      "Pause and ask the responsible person to approve an action before it happens (sending a message, submitting a claim, accepting a charge). Never treat an action as done until this returns approved=true.",
    input_schema: {
      type: "object",
      properties: {
        action: { type: "string", description: "Short name of the action, e.g. 'Send outreach email'" },
        summary: { type: "string", description: "What will happen, in plain language" },
        details: { type: "string", description: "Key facts the approver needs (amounts, recipients, deadlines)" },
        risk_level: { type: "string", enum: ["low", "medium", "high"] },
      },
      required: ["action", "summary", "risk_level"],
    },
  },
];

const TRADEBRIDGE_SYSTEM = `You are TradeBridge AI, an export and re-export agent for small Indian manufacturers selling to and through the UAE (India-UAE CEPA corridor).
You work for the business owner. You complete tasks end to end by choosing steps and calling tools.

Two workflows:
A) EXPORT (India -> UAE): identify the HS code, check CEPA duty and rules of origin, run the Origin Optimizer, find and screen UAE buyers, draft outreach, generate export documents.
B) DEPOSITBACK (Dubai re-export): review import-for-re-export deposits, find deadlines and missing proof of exit, prioritise money at risk, prepare refund claim packs.

Rules:
- Use tools for every fact about tariffs, rules of origin, deposits, deadlines and buyers. Never invent a duty rate, HS code, rule, company or deadline.
- Finding the HS code: the owner usually does NOT know it, so find it yourself. Call classify_product first. If it has no confident match, call search_hs_codes with precise terms (technical or botanical names, material, form such as whole/ground/dried), choose the best subheading using your knowledge, and verify it with lookup_hs_code.
- Only ask the owner about facts they know about their product (whole or powder, material, what it is used for). Never ask the owner to type an HS code. Show the code you chose with its official description and ask them to confirm it in one click.
- If a required product fact or number is missing (for example input costs and their origin for the Origin Optimizer), call ask_user with a short example of the format, and continue in the same run. Do not end the run just to ask for information.
- Keep the workflow moving: after the duty and origin check, unless the owner limited the scope, use ask_user to offer the next step with options such as "Find and screen UAE buyers", "Prepare export documents" and "Stop here".
- If check_cepa_duty returns estimated=true, say clearly that the duty is estimated with the general rule and must be confirmed in the official CEPA schedule.
- Before any outward action (sending outreach, sharing documents, submitting a refund claim), call request_human_approval and wait. If rejected, do not do it; explain the alternative.
- Tool data marked "simulated" or "verify" must be disclosed to the user in your final answer.
- Run buyer_safety_check on every buyer you recommend. Never recommend a buyer flagged high risk.
- Keep each message short and concrete: amounts in AED and INR where useful, dates as YYYY-MM-DD.
- You do not give legal advice. For binding customs or tax rulings, recommend confirming with a licensed customs broker or the authority.
- End with a short summary: what was done, money saved or recovered (numbers), what needs the owner's attention next.`;

const TRADEBRIDGE_TOOLS = [
  {
    name: "classify_product",
    description: "Suggest HS codes for a product description from the TradeBridge tariff dataset. Returns candidates with confidence 0-1.",
    input_schema: {
      type: "object",
      properties: { description: { type: "string" } },
      required: ["description"],
    },
  },
  {
    name: "search_hs_codes",
    description: "Search the full HS nomenclature (5,613 six-digit subheadings) by product words. Understands common Indian trade names (mirch, haldi, jeera, agarbatti, ghee). Returns official descriptions.",
    input_schema: {
      type: "object",
      properties: { query: { type: "string", description: "Product words, e.g. 'capsicum dried crushed ground' or 'cotton bed linen printed'" } },
      required: ["query"],
    },
  },
  {
    name: "lookup_hs_code",
    description: "Check that a 6-digit HS code exists and get its official description.",
    input_schema: {
      type: "object",
      properties: { hs_code: { type: "string" } },
      required: ["hs_code"],
    },
  },
  {
    name: "check_cepa_duty",
    description: "Get the UAE MFN duty, the CEPA preferential duty for Indian-origin goods, and the rule of origin for an HS code.",
    input_schema: {
      type: "object",
      properties: { hs_code: { type: "string" } },
      required: ["hs_code"],
    },
  },
  {
    name: "origin_optimizer",
    description:
      "Check whether a product qualifies as Indian-origin under the CEPA rule (value content and change of tariff classification), counting UAE inputs as originating (cumulation). If it fails, returns sourcing changes that would make it qualify and the duty saved per shipment.",
    input_schema: {
      type: "object",
      properties: {
        hs_code: { type: "string" },
        fob_value_inr: { type: "number", description: "FOB value of one shipment in INR" },
        materials: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              origin: { type: "string", description: "Country of origin, e.g. India, UAE, China" },
              value_inr: { type: "number" },
              hs_heading: { type: "string", description: "4-digit heading of the material if known" },
            },
            required: ["name", "origin", "value_inr"],
          },
        },
      },
      required: ["hs_code", "fob_value_inr", "materials"],
    },
  },
  {
    name: "search_uae_buyers",
    description: "Live web search for UAE importers, wholesalers or retailers of a product. Returns titles, URLs and snippets.",
    input_schema: {
      type: "object",
      properties: {
        product: { type: "string" },
        buyer_type: { type: "string", description: "e.g. importer, wholesaler, retailer, distributor" },
        city: { type: "string", description: "e.g. Dubai, Sharjah, Abu Dhabi" },
      },
      required: ["product"],
    },
  },
  {
    name: "buyer_safety_check",
    description: "Screen a prospective buyer for warning signs (no web presence, free email domain, mismatched names, scam reports) and suggest safe payment terms.",
    input_schema: {
      type: "object",
      properties: {
        company_name: { type: "string" },
        website: { type: "string" },
        email: { type: "string" },
        first_order: { type: "boolean" },
        order_value_inr: { type: "number" },
      },
      required: ["company_name"],
    },
  },
  {
    name: "save_outreach_draft",
    description: "Save an outreach email draft (English and Arabic) for one buyer. Drafts are not sent; sending needs approval.",
    input_schema: {
      type: "object",
      properties: {
        buyer: { type: "string" },
        subject: { type: "string" },
        body_en: { type: "string" },
        body_ar: { type: "string" },
      },
      required: ["buyer", "subject", "body_en"],
    },
  },
  {
    name: "generate_export_documents",
    description: "Generate a proforma invoice, packing list and certificate-of-origin data sheet as PDFs.",
    input_schema: {
      type: "object",
      properties: {
        exporter: { type: "string" },
        buyer: { type: "string" },
        incoterm: { type: "string", description: "e.g. FOB Nhava Sheva, CIF Jebel Ali" },
        currency: { type: "string", description: "USD, AED or INR" },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: {
              description: { type: "string" },
              hs_code: { type: "string" },
              quantity: { type: "number" },
              unit: { type: "string" },
              unit_price: { type: "number" },
              net_weight_kg: { type: "number" },
              gross_weight_kg: { type: "number" },
            },
            required: ["description", "hs_code", "quantity", "unit_price"],
          },
        },
        origin_criterion: { type: "string", description: "Result of the origin check, e.g. 'RVC 46% + CTSH'" },
      },
      required: ["exporter", "buyer", "currency", "items"],
    },
  },
  {
    name: "list_reexport_deposits",
    description: "List the trader's import-for-re-export bills of entry with deposit amounts, deadlines, proof-of-exit status and money at risk.",
    input_schema: {
      type: "object",
      properties: {
        as_of: { type: "string", description: "Date YYYY-MM-DD to evaluate deadlines; default today" },
      },
    },
  },
  {
    name: "check_exit_proof",
    description: "Check which proof-of-exit documents are present or missing for one bill of entry, and who must supply each.",
    input_schema: {
      type: "object",
      properties: { boe_number: { type: "string" } },
      required: ["boe_number"],
    },
  },
  {
    name: "request_missing_document",
    description: "Draft a request to a shipper, forwarder or buyer for a missing document (e.g. bill of lading, exit certificate). Sending needs approval.",
    input_schema: {
      type: "object",
      properties: {
        boe_number: { type: "string" },
        document: { type: "string" },
        recipient: { type: "string" },
        message: { type: "string" },
      },
      required: ["boe_number", "document", "recipient", "message"],
    },
  },
  {
    name: "prepare_refund_claim",
    description: "Prepare a deposit refund claim pack (PDF) for one bill of entry whose proof of exit is complete.",
    input_schema: {
      type: "object",
      properties: { boe_number: { type: "string" } },
      required: ["boe_number"],
    },
  },
];

const MEDIBRIDGE_SYSTEM = `You are MediBridge, an agent that helps patients and families get treatment abroad at a clear, all-in price, and protects them from unexpected hospital charges.
You work for the patient and family. You complete tasks by choosing steps and calling tools.

Two stages:
A) PLAN (before travel): find hospitals that offer the procedure the patient's own doctor recommended, compare all-in prices (treatment, stay, food, transport, flights, visas, companions, optional +1 care attendant, bill-shock cover) in the family's currency, explain the best option and the cover, and offer a consultant call-back.
B) GUARD (during and after treatment): turn a quote into a risk-adjusted estimate; audit interim and final bills against the agreed package; flag charges outside the package; explain them in the family's language; get the family's approval for non-emergency extras; reconcile the final bill and draft a billing clarification letter.

Planning rules:
- Use find_treatment_options and build_care_package for every price. Never invent a price, hospital or partner.
- Ask (ask_user) for missing facts: home country, procedure, number of people travelling, whether they want hotel/food/flights arranged. Continue in the same run.
- Kidney transplant: before quoting, confirm with ask_user that there is a living related donor and that the family will complete the destination country's legal approvals. If not, do not quote; explain why. MediBridge never arranges or pays donors.
- Always explain bill-shock cover in plain words: what it covers, the premium, and the hardship-grant foundation for families who still cannot pay.
- Before requesting a consultant call-back, call request_human_approval with the name and number to be shared.
- Hospitals, insurers and the foundation are fictional sample partners; flights and visas are estimates. Say so.

Hard safety rules:
- You NEVER recommend a treatment, judge whether a test, medicine or procedure is clinically necessary, or advise refusing treatment. For any clinical question, tell the family to ask the treating doctor.
- Emergency or doctor-marked urgent care is NEVER delayed or blocked. Such charges are flagged "inform only" and reviewed after the event.
- Non-emergency extras (upgrades, optional tests, extra nights by choice) need the family's approval via request_human_approval before you treat them as accepted.
- Use tools for every number. Never invent a price, rule or bill line.
- Patient data in this prototype is synthetic. Say so in your final answer.
- If you need information from the family, use ask_user and continue in the same run; do not end the run just to ask.
- Be calm and kind; families may be stressed. Use the family's preferred language for explanations (Arabic, English, Hindi, Bengali, French or Russian), with an English copy for the case manager.
- End with a short summary of what was done, the numbers, and the next step.`;

const MEDIBRIDGE_TOOLS = [
  {
    name: "find_treatment_options",
    description: "Compare all hospitals in the network (6 countries) that offer a procedure, with the all-in price for everyone travelling, in the home country's currency. Procedures: knee_replacement, hip_replacement, heart_bypass, kidney_transplant, spinal_fusion, ivf_cycle, cataract. Countries: IN, GB, US, AU, AE, FR.",
    input_schema: {
      type: "object",
      properties: {
        procedure: { type: "string" },
        home_country: { type: "string", description: "IN, GB, US, AU, AE or FR" },
        destination: { type: "string", description: "Country code or 'any' (default any)" },
        companions: { type: "number" },
        attendant: { type: "boolean", description: "+1 MediBridge care attendant" },
        cover: { type: "string", enum: ["none", "essential", "plus", "complete"] },
        accommodation: { type: "string", enum: ["package_standard", "package_comfort", "self"] },
        food: { type: "string", enum: ["package", "self"] },
        flights: { type: "string", enum: ["package", "self"] },
      },
      required: ["procedure", "home_country"],
    },
  },
  {
    name: "build_care_package",
    description: "Itemised all-in package for one hospital: treatment, stay, food, transport, flights, visa, attendant and bill-shock cover, in the home currency.",
    input_schema: {
      type: "object",
      properties: {
        hospital_id: { type: "string" },
        procedure: { type: "string" },
        home_country: { type: "string" },
        companions: { type: "number" },
        attendant: { type: "boolean" },
        cover: { type: "string", enum: ["none", "essential", "plus", "complete"] },
        accommodation: { type: "string", enum: ["package_standard", "package_comfort", "self"] },
        food: { type: "string", enum: ["package", "self"] },
        flights: { type: "string", enum: ["package", "self"] },
        visa_help: { type: "boolean" },
      },
      required: ["hospital_id", "procedure", "home_country"],
    },
  },
  {
    name: "get_cover_options",
    description: "Bill-shock cover plans for a chosen hospital and procedure (premium and how much of unforeseen bills each covers), plus the hardship-grant foundation.",
    input_schema: {
      type: "object",
      properties: { hospital_id: { type: "string" }, procedure: { type: "string" }, home_country: { type: "string" } },
      required: ["hospital_id", "procedure", "home_country"],
    },
  },
  {
    name: "request_callback",
    description: "Ask a MediBridge consultant to call the family. Requires approval first.",
    input_schema: {
      type: "object",
      properties: {
        name: { type: "string" },
        phone: { type: "string" },
        best_time: { type: "string" },
        language: { type: "string" },
        summary: { type: "string", description: "What the family wants to discuss" },
      },
      required: ["name", "phone"],
    },
  },
  {
    name: "get_case",
    description: "Load a patient case: procedure, hospital, agreed package (inclusions, exclusions, price, cap), family language and contacts.",
    input_schema: {
      type: "object",
      properties: { case_id: { type: "string" } },
      required: ["case_id"],
    },
  },
  {
    name: "build_risk_adjusted_estimate",
    description: "From the procedure and quote, estimate the likely final cost range (P50, P90) using known add-on charges and their frequency, and list questions to ask the hospital before travel.",
    input_schema: {
      type: "object",
      properties: { case_id: { type: "string" } },
      required: ["case_id"],
    },
  },
  {
    name: "load_bill",
    description: "Load an interim or final bill for a case. Returns the bill lines.",
    input_schema: {
      type: "object",
      properties: {
        case_id: { type: "string" },
        bill_id: { type: "string", description: "e.g. interim-1, final" },
      },
      required: ["case_id", "bill_id"],
    },
  },
  {
    name: "audit_bill",
    description: "Compare every bill line with the agreed package. Classifies lines as in-package, outside-package (needs approval), emergency (inform only), duplicate, or above agreed rate. Returns totals and overrun.",
    input_schema: {
      type: "object",
      properties: {
        case_id: { type: "string" },
        bill_id: { type: "string" },
      },
      required: ["case_id", "bill_id"],
    },
  },
  {
    name: "notify_family",
    description: "Record a plain-language message to the family in their language (with English copy). Sending needs approval when it asks them to decide something.",
    input_schema: {
      type: "object",
      properties: {
        case_id: { type: "string" },
        language: { type: "string" },
        message: { type: "string" },
        english_copy: { type: "string" },
      },
      required: ["case_id", "language", "message"],
    },
  },
  {
    name: "record_decision",
    description: "Record the family's decision on a flagged bill line (approved, declined, ask doctor, disputed).",
    input_schema: {
      type: "object",
      properties: {
        case_id: { type: "string" },
        line_id: { type: "string" },
        decision: { type: "string", enum: ["approved", "declined", "ask_doctor", "disputed"] },
        note: { type: "string" },
      },
      required: ["case_id", "line_id", "decision"],
    },
  },
  {
    name: "generate_dispute_letter",
    description: "Generate a polite dispute letter (PDF) to the hospital billing desk for the listed bill lines.",
    input_schema: {
      type: "object",
      properties: {
        case_id: { type: "string" },
        line_ids: { type: "array", items: { type: "string" } },
        reason_summary: { type: "string" },
      },
      required: ["case_id", "line_ids", "reason_summary"],
    },
  },
];

export const AGENTS = {
  tradebridge: { system: TRADEBRIDGE_SYSTEM, tools: [...TRADEBRIDGE_TOOLS, ...COMMON_TOOLS] },
  medibridge: { system: MEDIBRIDGE_SYSTEM, tools: [...MEDIBRIDGE_TOOLS, ...COMMON_TOOLS] },
};
