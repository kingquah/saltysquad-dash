import { useState, useEffect, useRef, useMemo, Fragment } from "react";
import { supabase } from "./supabase";
import { BUDGET_MONTHS, BUDGET_LABELS, BUDGET_ADDABLE_SECTIONS, emptyActuals, computeBudgetRows, filterBudgetForStaff, gstByBudgetMonth, salesClosedByBudgetMonth, budgetYearTabs, latestPriorBudgetYear, copyBudgetLinesWithBlankActuals, templateBudgetLines } from "./budget-data.js";
import { DEFAULT_ROCKS } from "./rocks-seed.js";
import { TrafficBoardPage, LiveCashIndicator } from "./traffic-board.jsx";
import { CommissionsPage } from "./commissions.jsx";
import { canViewCommissions, commissionsRequestedFromLocation } from "./commission-logic.js";
import { checklistMonthEditState } from "./checklist-month-edit.js";
import * as XLSX from "xlsx";

// ── STATIC / CONFIG DATA ──────────────────────────────────────────────────────

const CHECKLIST_SECTIONS = [
  {
    id: "responsiveness", label: "Responsiveness", items: [
      { id: "r1", text: "Replied to all official matters (emails/texts/calls)" },
      { id: "r2", text: "No silence that blocks work or decisions" },
      { id: "r3", text: "Returned or acknowledged updates/calls promptly — on time, accurate" },
    ]
  },
  {
    id: "punctuality", label: "Punctuality & Preparedness", items: [
      { id: "p1", text: "Arrived on time or early for official meetings and engagements" },
      { id: "p2", text: "Informed before time if unavoidable delay" },
      { id: "p3", text: "Read and prepared all pre-reads/agendas prior" },
      { id: "p4", text: "Brought required updates / data / facts" },
      { id: "p5", text: "Able to participate and contribute in discussions" },
    ]
  },
  {
    id: "work_delivery", label: "Work Delivery", items: [
      { id: "w1", text: "All tasks delivered on or before deadline" },
      { id: "w2", text: "Delays communicated in advance" },
      { id: "w3", text: "Quality of work is above acceptable range" },
    ]
  },
  {
    id: "weekly_improvements", label: "Weekly Improvements", items: [
      { id: "wi1", text: "No repeated mistakes after feedback" },
      { id: "wi2", text: "No reminders needed for basic duties" },
      { id: "wi3", text: "Did not slow others down due to personal defect/delay" },
    ]
  },
  {
    id: "professional_maturity", label: "Professional Maturity", items: [
      { id: "pm1", text: "No waiting to be told what to do" },
      { id: "pm2", text: "No poor documentation" },
      { id: "pm3", text: "Have good prioritisation sense" },
      { id: "pm4", text: "Not defensive when corrected" },
    ]
  },
];

const ALL_ITEM_IDS = CHECKLIST_SECTIONS.flatMap(s => s.items.map(i => i.id));
const TOTAL_ITEMS = ALL_ITEM_IDS.length;

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

const CORE_DOCS = [
  {
    id: "sst",
    title: "Single Source of Truth",
    desc: "Our origin, drive, products, and the way we operate.",
    icon: "📘",
    nodes: [
      { t: "h1", c: "Single Source of Truth" },
      { t: "callout", c: "If I'm no longer here, I want to be able to recognise the business we built — the culture, the people, the way we treat customers, and the standards we hold ourselves to. This document is that record." },
      { t: "h2", c: "Why I Started This Business" },
      { t: "p", c: "I started Saltycustoms because I believed that custom merchandise — done properly — could be a vehicle for meaningful human connection. Not a commodity. Not a race to the bottom. A craft." },
      { t: "p", c: "The industry was full of transactional operators. I wanted to build something different: a brand that people trust, a team that takes pride, and a product that makes the recipient feel something." },
      { t: "h2", c: "My Drive As A Person" },
      { t: "ul", items: [
        "I am driven by legacy — building something that outlasts me.",
        "I am energised by excellence — doing ordinary things extraordinarily well.",
        "I am motivated by people — watching this team grow and win together.",
        "I am fuelled by impact — knowing that every order we ship represents someone's moment.",
      ]},
      { t: "h2", c: "One Night In KL…" },
      { t: "p", c: "The origin of Saltycustoms came from a late night in KL — frustrated with the lack of quality options for custom print-on-demand merchandise. Every supplier was slow, inconsistent, or indifferent. I thought: someone has to do this better. That someone was us." },
      { t: "p", c: "We started with a single heat press machine, a folding table, and a belief that speed and quality weren't mutually exclusive. The first 50 orders were packed by hand. From that chaos came our obsession with process, consistency, and customer experience." },
      { t: "h2", c: "Saltycustoms 15 Years Later" },
      { t: "p", c: "We now operate three core product lines:" },
      { t: "ul", items: [
        "EXPRESS — Speed-first custom merchandise. Built for speed. Consistent quality. No overcomplications. Lock the logo, lock the order.",
        "Creative Services — End-to-end brand and merch consulting. Design, strategy, and fulfilment for brands that want more than a shirt.",
        "IP / Licensed Merch — Officially licensed merchandise for IPs, brands, and personalities. The pinnacle of the business.",
      ]},
      { t: "h2", c: "I Envisioned A Business…" },
      { t: "ol", items: [
        "Where every team member knows what good looks like — and holds themselves to it.",
        "Where customers feel heard, valued, and impressed — every single time.",
        "Where speed and quality coexist — not as a trade-off, but as a standard.",
        "Where communication is never a question — it is a reflex.",
        "Where we grow as individuals because we grow as a team.",
      ]},
      { t: "divider" },
      { t: "h2", c: "Sales Process — Inbound" },
      { t: "steps", items: [
        { label: "1. Qualify Fast", desc: "Understand the order type, quantity, and timeline in the first message. Don't waste time on leads that don't fit." },
        { label: "2. Prove Credibility", desc: "Share past work, response time, and social proof. Build trust before you build the quote." },
        { label: "3. Guide to Close", desc: "Lead the customer to a decision. Recommend. Don't just respond." },
        { label: "4. Follow Up", desc: "Within 48 hours. Every time. No exceptions." },
        { label: "5. Post-Sale", desc: "Thank them. Update them. Delight them. Create a customer for life." },
      ]},
      { t: "h2", c: "Sales Ammo Kit" },
      { t: "ul", items: [
        "Company profile deck",
        "Product catalogue with pricing tiers",
        "Customer testimonials and case studies",
        "Sample photo library",
        "Express FAQs sheet",
      ]},
      { t: "h2", c: "Our Uniqueness Today" },
      { t: "p", c: "We are the only player in our market that combines speed (Express), creativity (Creative Services), and licensing (IP Merch) under one roof. That is our moat. Protect it. Sell it. Believe in it." },
      { t: "h2", c: "Niche" },
      { t: "p", c: "We serve brands, events, corporates, and communities that care about how their merchandise represents them. Our niche is quality-conscious customers who value the relationship as much as the product." },
      { t: "h2", c: "Product Is King" },
      { t: "p", c: "No amount of marketing can fix a bad product. We obsess over material, print quality, packaging, and delivery condition. The product is the message." },
      { t: "h2", c: "My Definition of a Successful Business" },
      { t: "ol", items: [
        "Customers who return without being asked.",
        "A team that improves without being told.",
        "Processes that work even when I'm not in the room.",
        "Margins that allow us to invest in people and technology.",
        "A reputation that precedes us.",
        "A culture that people are proud to be part of.",
      ]},
      { t: "divider" },
      { t: "h2", c: "How to Give Updates Professionally — The ONER Method" },
      { t: "steps", items: [
        { label: "O — Outcome", desc: "What happened? State the result clearly and first." },
        { label: "N — Next Step", desc: "What happens next? Who is responsible and by when?" },
        { label: "E — Exception", desc: "Is there anything out of the ordinary that needs attention?" },
        { label: "R — Request", desc: "What do you need from the recipient, if anything?" },
      ]},
      { t: "h2", c: "Culture Killers" },
      { t: "ul", items: [
        "Silence when action is needed.",
        "Blame without ownership.",
        "Meetings that produce no decisions.",
        "Promises made and not tracked.",
        "Comfort with 'good enough'.",
        "Gossip disguised as feedback.",
        "Speed without quality.",
        "Individualism over team outcomes.",
      ]},
    ],
  },
  {
    id: "ma",
    title: "Mutual Agreement",
    desc: "Team code of conduct, expectations, and repercussions.",
    icon: "🤝",
    nodes: [
      { t: "h1", c: "Mutual Agreement" },
      { t: "p", c: "This agreement outlines the mutual understanding between Saltycustoms and every team member. By being part of this team, you acknowledge and commit to the following." },
      { t: "h2", c: "Mutual Understanding" },
      { t: "ol", items: [
        "We are building a business that represents the best version of what we can be — professionally and personally.",
        "Each person's performance directly impacts every other person's livelihood.",
        "We do not tolerate mediocrity, not because we are harsh, but because we respect each other too much to accept less.",
        "Communication is not optional. Silence is not neutral. It is a choice with consequences.",
        "We lead with solutions, not problems.",
        "Titles do not determine the quality of ideas. The best idea wins.",
        "Mistakes are allowed. Repeating the same mistake is not.",
        "We give feedback directly and receive it graciously.",
        "The customer is always our priority — internal politics are always secondary.",
        "We protect the reputation of this company as if it were our own name.",
        "We dress and present ourselves in a way that reflects our professional standards.",
        "Time is our most finite resource. We do not waste it — ours or anyone else's.",
        "We hold each other accountable because we care, not because we judge.",
        "We celebrate wins together and solve problems together.",
        "Transparency is non-negotiable. We do not hide bad news — we surface it early.",
        "This is not a job. It is a team. Treat it accordingly.",
      ]},
      { t: "h2", c: "Brand Presence & Representation" },
      { t: "p", c: "Every team member is a brand ambassador. Whether you are at a client meeting, on social media, or at a public event — you represent Saltycustoms. Conduct yourself accordingly. Your personal brand and the company brand are linked." },
      { t: "divider" },
      { t: "h2", c: "Code of Conduct" },
      { t: "ol", items: [
        "Timely Communication — Respond to all official communication within agreed timeframes. No ghosting. No delays without notice.",
        "Responsiveness — If you receive a message that requires action, acknowledge it within 1 hour during working hours.",
        "Email Etiquette — Professional tone, clear subject lines, actionable closes. No one-word replies.",
        "Supporting the CEO — Align with the direction set by leadership. Challenge privately, support publicly.",
        "Outcome-Oriented — We judge performance by results, not effort. Work smart, deliver outcomes.",
        "Conflict Resolution — Address conflicts directly and privately first. Escalate only when necessary.",
        "Proactive Unity — Do not wait for harmony. Create it. Check in on colleagues. Offer help before it's asked.",
        "Growth Mindset — Every week you should be better than the week before. This is non-negotiable.",
        "Solution-Oriented — Never bring a problem without a proposed solution.",
        "Labour Efficiency Ratio (1:8) — Every hour of labour input must produce at least 8x in value output. Work with leverage.",
        "Meaningful Closure — Every conversation, task, and project must have a clear end state. No open loops.",
        "Ownership of Learning — You are responsible for your own professional development. Do not wait to be trained.",
        "Respect for Company Property — Physical, digital, and intellectual property of the company is to be treated with care and returned in full upon exit.",
        "Repercussions — Failure to meet the standards of this agreement will result in structured repercussions as outlined below.",
      ]},
      { t: "h2", c: "Repercussions" },
      { t: "steps", items: [
        { label: "Level 1", desc: "Verbal warning — private conversation with direct lead." },
        { label: "Level 2", desc: "Written warning — documented and filed." },
        { label: "Level 3", desc: "Performance Improvement Plan (PIP) initiated — 30-day review." },
        { label: "Level 4", desc: "Second written warning — formal HR record." },
        { label: "Level 5", desc: "Salary review or temporary demotion of responsibilities." },
        { label: "Level 6", desc: "Mandatory performance review with CEO." },
        { label: "Level 7", desc: "Suspension without pay — pending investigation." },
        { label: "Level 8", desc: "Final warning — one more failure results in termination." },
        { label: "Level 9", desc: "Termination with notice period served." },
        { label: "Level 10", desc: "Immediate termination — reserved for gross misconduct, breach of confidentiality, or dishonesty." },
      ]},
    ],
  },
  {
    id: "nda",
    title: "Confidentiality & Non-Disclosure",
    desc: "Obligations to protect company information and trade secrets.",
    icon: "🔒",
    nodes: [
      { t: "h1", c: "Confidentiality & Non-Disclosure" },
      { t: "callout", c: "Employees and executives agree to keep confidential all information related to the Company's business, customers, products, and pricing. This obligation shall continue even after the termination of this Agreement." },
      { t: "h2", c: "Scope of Confidentiality" },
      { t: "p", c: "Both parties agree to maintain strict confidentiality of all sensitive information, trade secrets, financial data, intellectual property, client databases, and operational methods shared during the course of this collaboration. This obligation shall survive the termination of this agreement and remain in effect indefinitely." },
      { t: "h2", c: "What is Confidential" },
      { t: "ul", items: [
        "Client names, contact information, and full purchase history.",
        "Internal pricing structures, margins, and supplier agreements.",
        "Team performance data and all personal HR records.",
        "Business strategies, product roadmaps, and upcoming launches.",
        "Creative work, designs, and intellectual property in development.",
        "Financial figures, forecasts, and investment details.",
        "Technology systems, platforms, and internal tools.",
        "Any information marked or communicated as confidential by the company.",
      ]},
      { t: "h2", c: "Your Obligations" },
      { t: "ul", items: [
        "Do not share confidential information with any third party without written approval.",
        "Do not use confidential information for personal gain or external projects.",
        "Report any accidental disclosure to the CEO immediately.",
        "Return all company materials, devices, and data upon exit.",
        "Do not retain copies of confidential files after employment ends.",
      ]},
      { t: "h2", c: "Duration" },
      { t: "p", c: "This confidentiality obligation begins on your first day and continues indefinitely — it does not expire upon resignation or termination." },
      { t: "h2", c: "Breach of Confidentiality" },
      { t: "ul", items: [
        "Immediate termination without notice.",
        "Legal proceedings for damages.",
        "Recovery of all losses caused by the breach.",
        "Reporting to relevant regulatory authorities where applicable.",
      ]},
      { t: "callout", c: "This NDA is binding upon your employment with Saltycustoms. By joining the team, you acknowledge and accept these terms in full." },
    ],
  },
  {
    id: "gr",
    title: "Sales Golden Rules",
    desc: "Response times, follow-up SOPs, and the LER 1:8 principle.",
    icon: "⭐",
    nodes: [
      { t: "h1", c: "Sales Golden Rules" },
      { t: "p", c: "These rules govern how we engage leads, close deals, and retain customers. They are non-negotiable and apply to anyone who touches the sales process." },
      { t: "h2", c: "Leads Response Time" },
      { t: "kv", items: [
        { key: "Enquiries (Online & Physical)", val: "< 1 Hour" },
        { key: "Quotation — Express", val: "< 3 Hours" },
        { key: "Quotation — Gold", val: "< 24 Hours" },
      ]},
      { t: "callout", c: "Express is built for speed. Don't overcomplicate. Lock the logo, lock the order." },
      { t: "h2", c: "Follow-Up: < 48H" },
      { t: "ul", items: [
        "Follow up within 48 hours after initial outreach.",
        "Follow up until you have a closure — 'No' is also an answer.",
        "Persistence keeps you top of mind. Follow up regularly.",
        "Stay in touch, add value, never pressure.",
      ]},
      { t: "h2", c: "Fulfillment & Updates" },
      { t: "ul", items: [
        "Send a welcome email within 48 hours of deal confirmation.",
        "Ensure production team gives weekly updates during Thursday sales meeting.",
        "1–2 days before delivery: confirm shipping, approvals, or payment status.",
        "Confirm delivery status on the day of delivery.",
      ]},
      { t: "h2", c: "Post-Sales Follow-Up" },
      { t: "ul", items: [
        "Ask \"How's everything so far?\" within 48H. Request testimonials and photos.",
        "Check in at Day 30, 60, and 90 with helpful insights or exclusive offers.",
        "Use light-touch email or WhatsApp every 2–3 months to stay top of mind.",
      ]},
      { t: "divider" },
      { t: "h2", c: "Nurturing Leads SOP" },
      { t: "steps", items: [
        { label: "Step 1 — Friendly Intro", desc: "Get a micro conversion. Confirm preferred communication method (WhatsApp, email, call)." },
        { label: "Step 2 — Automated Follow-Up", desc: "Within 6–12 hours of first contact, plus human touch next day if no response." },
        { label: "Step 3 — Pre-Qualify", desc: "Decide whether to take the conversation forward via call or physical meeting." },
        { label: "Step 4 — Relationship-Driven Tone", desc: "Be a problem solver. Build trust. Find common ground. Don't sell — connect." },
        { label: "Step 5 — Clear Next Step", desc: "Always end with a clear next step. Never leave a conversation open-ended." },
        { label: "Step 6 — Track LER (1:8)", desc: "Every hour worked must produce 8x value. Work with leverage, not just effort." },
      ]},
    ],
  },
  {
    id: "icp",
    title: "ICP Persona — The Brand Operator",
    desc: "Our primary customer: who she is, what she fears, and how to win her trust.",
    icon: "🎯",
    nodes: [
      { t: "h1", c: "ICP Persona — The Brand Operator" },
      { t: "p", c: "Marketing / Brand Manager  ·  Enterprise  ·  SEA" },
      { t: "callout", c: "\"She doesn't need to be sold to. She needs to trust you — and once she does, she stays.\"" },
      { t: "h2", c: "What Saltycustoms Is to Her" },
      { t: "ul", items: [
        "The vendor who just handles it",
        "Hours back in her week",
        "The reason her campaign landed perfectly",
        "The team she refers to everyone she respects",
      ]},
      { t: "divider" },
      { t: "h2", c: "Demographics" },
      { t: "ul", items: [
        "Age 28–38",
        "Based in KL, Singapore, or Jakarta",
        "Probably a woman, though not exclusively",
        "Degree-educated, 5–10 years into their career",
        "Works at a mid-to-large corporation or regional HQ",
      ]},
      { t: "h2", c: "How They Present" },
      { t: "ul", items: [
        "Sharp dresser — intentional, not flashy",
        "Carries a laptop and iced coffee at all times",
        "Desk has at least one piece of merch they're quietly proud of",
        "Keeps a phone folder of design references and packaging inspo",
      ]},
      { t: "h2", c: "Personality & Character" },
      { t: "ul", items: [
        "Calm under pressure — the person their team relies on to \"just sort it\"",
        "Slightly perfectionist — offended by anything cheap or off-brand",
        "Deeply reputation-conscious — their name is on every output",
        "Doesn't need to be sold to — needs to trust you",
        "Has been burned by vendors who overpromised; fiercely loyal once trust is earned",
        "Visual thinker — judges quality with their eyes before reading anything",
        "Sends mood boards, not paragraphs, when briefing a vendor",
      ]},
      { t: "divider" },
      { t: "h2", c: "Buying Triggers" },
      { t: "ul", items: [
        "Upcoming event, campaign, or launch with a hard deadline",
        "Previous vendor failed on timing, quality, or communication",
        "Referral from a trusted colleague or peer",
        "Needs multi-location delivery no other vendor could handle",
        "Brand refresh requiring premium physical materials",
      ]},
      { t: "h2", c: "Motivations & Goals" },
      { t: "ul", items: [
        "Measures success by how smoothly things run — not how loudly they're praised",
        "Wants campaigns and kits to land perfectly with zero last-minute panic",
        "Wants physical brand output to match the quality of the deck and strategy",
        "Wants to look competent and in control to their stakeholders",
        "Quietly devastated when something goes wrong — the details matter most",
      ]},
      { t: "h2", c: "Relationship with Time & Process" },
      { t: "ul", items: [
        "Time-poor in a specific way — can make decisions fast, cannot babysit a process",
        "Will pay more for fewer touchpoints and less follow-up chasing",
        "What they're really buying is hours back — not just merch",
        "Every drama-free delivery that arrives correctly is the real product to them",
      ]},
      { t: "h2", c: "Fears & Frustrations" },
      { t: "ul", items: [
        "Vendor delivers late and ruins the event or launch",
        "Quality looks nothing like the sample or mockup",
        "Having to explain a failure to a senior stakeholder",
        "Being stuck managing vendor chaos instead of doing real strategy work",
        "Physical brand output that makes the company look cheap",
      ]},
      { t: "divider" },
      { t: "h2", c: "How to Reach & Win Them" },
      { t: "kv", items: [
        { k: "Channels", v: "LinkedIn, Instagram, Referrals, Word of mouth, Cold email, Industry events" },
      ]},
      { t: "h2", c: "What Wins Them Over" },
      { t: "ul", items: [
        "Social proof from brands they recognise (AWS, Google, McDonald's)",
        "Portfolio that looks premium and intentional",
        "Fast, clear communication from very first contact",
        "A vendor who asks smart questions before quoting",
        "One person to contact — no being passed around",
      ]},
    ],
  },
  {
    "id": "sop",
    "title": "Master SOP",
    "desc": "Staff guide from customer enquiry to after-sales.",
    "icon": "📋",
    "nodes": [
      {
        "t": "h1",
        "c": "Saltycustoms Master SOP"
      },
      {
        "t": "callout",
        "c": "A staff guide from customer enquiry to after-sales."
      },
      {
        "t": "kv",
        "items": [
          {
            "key": "Teams",
            "val": "Sales / Creative / Production / Logistics"
          },
          {
            "key": "Order owner",
            "val": "Assigned salesperson, from enquiry through after-sales"
          },
          {
            "key": "Order system",
            "val": "Odoo; dashboard for sales results"
          },
          {
            "key": "Applies to",
            "val": "All merchandise orders, including Express"
          }
        ]
      },
      {
        "t": "h3",
        "c": "Key Contacts"
      },
      {
        "t": "steps",
        "items": [
          {
            "label": "Adam",
            "desc": "Designer (Creative)."
          },
          {
            "label": "Rina",
            "desc": "Manages production through her own suppliers (Rina-managed production)."
          },
          {
            "label": "SC Production",
            "desc": "The in-house production team."
          },
          {
            "label": "Veloce",
            "desc": "Books FedEx and Ninja Van deliveries."
          }
        ]
      },
      {
        "t": "h2",
        "c": "1. What This Guide Is For"
      },
      {
        "t": "p",
        "c": "Follow this guide to handle customer orders, prepare designs, arrange production and delivery, and look after customers after delivery."
      },
      {
        "t": "h2",
        "c": "2. Who Is Responsible"
      },
      {
        "t": "p",
        "c": "The assigned salesperson is responsible for the order from the first enquiry through delivery and after-sales. Sales checks progress, keeps the customer informed and makes sure problems are resolved. Creative, Production and Logistics do their assigned work. Sales stays responsible after passing work to another team."
      },
      {
        "t": "h2",
        "c": "3. The Order Steps"
      },
      {
        "t": "ol",
        "items": [
          "Enquiry",
          "Quote and visual",
          "Customer confirms",
          "Payment",
          "Tech pack",
          "Order confirmation",
          "Production",
          "Delivery",
          "After-sales"
        ]
      },
      {
        "t": "h2",
        "c": "4. Receive the Enquiry"
      },
      {
        "t": "ul",
        "items": [
          "Sales records the enquiry in Odoo CRM: how the customer found us, their name, company, contact details, main contact person and who approves the purchase.",
          "Ask for the product, quantity, colour, budget, delivery address, required arrival date, logo/design, printing method, logo size and position. Ask about the event or purpose if helpful.",
          "Reply within 1 working hour. Once all needed details are complete, quote Express within the same working hour and Express Plus/Custom items within 24 working hours. Ask for missing details promptly and tell the customer when to expect the quote."
        ]
      },
      {
        "t": "callout",
        "c": "WORKING HOURS — Monday to Saturday, 9am–6pm, excluding public holidays. Quote follow-ups are counted in calendar days from when the quote is sent."
      },
      {
        "t": "h2",
        "c": "5. Send the Quote and Follow Up"
      },
      {
        "t": "ul",
        "items": [
          "Give a rough price first if helpful. Prepare the official quote in Odoo. Check the product, quantity, price, printing/design work, delivery charges, delivery date and payment terms before sending.",
          "Every order, including Express, needs a full visual and tech pack. The visual may be sent with the quote. Creative prepares both. The customer approves the visual in writing first, then Sales confirms the tech pack before anything goes to Production.",
          "If the customer does not reply, follow up on Day 1, Day 2 and Day 4 after the quote is sent (calendar days). Stop this schedule when they respond. After three unanswered follow-ups, put a suitable customer in KIV (keep in view) and set the next contact date. Mark Lost if they decline or are not a suitable fit. Automated reminders can help, but Sales remains responsible.",
          "When the customer accepts the quote in writing, mark Won in Odoo and update the Salty dashboard. Create the invoice and send payment instructions and a payment link where available. Won means the customer accepted the quote in writing. The deal is confirmed only when payment is received. Won does not mean production can start."
        ]
      },
      {
        "t": "h2",
        "c": "6. Check Payment"
      },
      {
        "t": "p",
        "c": "Full payment is required before production. Any exception, such as a deposit, customer purchase order or signed invoice instead of full payment, needs written approval from the Managing Director (MD)/supervisor before production. Save the agreed terms and balance due date in Odoo. Sales saves payment evidence in Odoo and follows unpaid amounts. Finance/Accounts checks that money was received and matches it to the invoice."
      },
      {
        "t": "divider"
      },
      {
        "t": "h2",
        "c": "7. Prepare the Visual and Tech Pack"
      },
      {
        "t": "p",
        "c": "A visual shows how the product will look. A tech pack gives the factory the details needed to make it. Creative prepares both. The customer approves the visual, Sales confirms the tech pack, then the customer approves the final Order Confirmation (OC) with both files."
      },
      {
        "t": "h3",
        "c": "Checks Before Moving Ahead"
      },
      {
        "t": "steps",
        "items": [
          {
            "label": "Artwork",
            "desc": "Ask about missing details. Do not guess. Ready when: Required files are checked and approved."
          },
          {
            "label": "Before production",
            "desc": "Check payment, files and customer approval. Ready when: The current OC is approved and Production accepts the job."
          }
        ]
      },
      {
        "t": "h3",
        "c": "Prepare the Visual"
      },
      {
        "t": "ol",
        "items": [
          "Sales creates an Odoo Project card with the order number and name, then a Visual Request task. Tag the assigned designer (currently Adam). Attach the product reference, logo/design, sizes and brand guide.",
          "Creative checks the instructions and artwork. Ask Sales about anything missing or unclear. Do not guess. Ask for better artwork or offer Touch-Up or AI Design Rescue where needed.",
          "Prepare the visual. Recommend the logo size and position if needed. Check its direction, colour and whether it can be printed or made as shown.",
          "Upload the visual to Odoo and tag Sales. Up to 2 rounds of visual changes are included. Upload every changed file and tell Sales.",
          "Get the customer’s approval in writing and save it. Sales checks that the approved visual matches the order."
        ]
      },
      {
        "t": "h3",
        "c": "Prepare the Tech Pack"
      },
      {
        "t": "ol",
        "items": [
          "Sales requests the full tech pack in Odoo after the customer approves the visual. Payment must also be received and checked, unless the MD/supervisor approves a payment exception in writing.",
          "Creative includes the final artwork, printing method, artwork size, product colour, quantities for each size and material details.",
          "Upload the tech pack to Odoo and tag Sales. Sales checks and confirms it. If changes are needed, Creative updates the file, uploads it again and tells Sales."
        ]
      },
      {
        "t": "callout",
        "c": "DO NOT SKIP — Every order needs a full visual and tech pack. Get visual approval before preparing the tech pack. Confirm the tech pack before sending the order to Production. Link both approved files to the current order confirmation."
      },
      {
        "t": "h3",
        "c": "Paid Design Packages"
      },
      {
        "t": "p",
        "c": "Sales adds a ‘Paid Design – [package]’ task to the order’s Odoo Project card with the customer details, job requirements and package purchased, and tags the designer. The designer introduces themselves to the customer by email, then collects instructions and files and agrees what work is included. Get customer approval of the final design. Agree extra charges before extra work. Send the approved design to Sales for order preparation."
      },
      {
        "t": "steps",
        "items": [
          {
            "label": "Touch-Up",
            "desc": "3 design options; no rounds of changes included. Small final adjustments within the original instructions are allowed. Agree a quote for new ideas, changed instructions or extra revisions. Free work beyond minor adjustments needs written MD/supervisor approval."
          },
          {
            "label": "Premium",
            "desc": "3 design options in a presentation, plus up to 2 rounds of changes. Charge for further changes. Get final customer approval."
          },
          {
            "label": "AI Design Rescue",
            "desc": "Check the artwork and agree what work, changes and charges are included before starting. Rebuild or improve it, then get customer approval. Agree extra work and charges first."
          }
        ]
      },
      {
        "t": "p",
        "c": "Save paid-design files and approvals with the Odoo order. A paid-design approval does not replace the product visual, tech pack, payment checks or final order approval."
      },
      {
        "t": "divider"
      },
      {
        "t": "h2",
        "c": "8. Get Final Order Approval"
      },
      {
        "t": "p",
        "c": "Sales prepares the Order Confirmation (OC), the document showing the final order details. The customer must approve the current OC, with its visual and tech pack, before Production accepts the job."
      },
      {
        "t": "h3",
        "c": "Prepare and Send the Order Confirmation (OC)"
      },
      {
        "t": "ol",
        "items": [
          "Select the correct customer/company in Odoo. Put each product on its own Sales Order line. Add the product details, quantity, colour or Pantone colour code, printing or other customisation, quantities by size where needed, and final visual.",
          "Keep the final visual on the product’s order line. Do not copy it into the separate Final Mockup Visual field in the OC tab.",
          "Complete Order Name, Estimated Delivery Date, Delivery Instructions and Production / Special Instructions. The delivery date is when the customer must receive the goods. Check the OC PDF and attach the confirmed visual and tech pack.",
          "Open the OC email, check it and click Send. Opening or closing the email window does not send it. Once sent, Odoo changes Draft to Sent for Approval and records the date."
        ]
      },
      {
        "t": "h3",
        "c": "Confirm the Sample Choice and OC Approval"
      },
      {
        "t": "p",
        "c": "The customer replies to the OC email with A Physical Sample, B Photos/Videos Only or C No Sample Required. Production reads the choice in that email thread; Sales does not need to enter it again. If no choice arrives within 24 calendar hours, use B. For A or B, get written customer approval of the sample before making the full order. No reply does not mean approval."
      },
      {
        "t": "p",
        "c": "If the customer clearly chooses C, Production can proceed after OC, visual, tech pack and payment checks are complete. Sample exceptions need written MD/supervisor approval. After the customer approves the current OC, click Approve OC while it is Sent for Approval. Odoo sets Approved and records Approval Date."
      },
      {
        "t": "h3",
        "c": "If the Customer Changes the Order"
      },
      {
        "t": "p",
        "c": "Click Revise OC before sending changed details. Odoo increases the revision number, changes the status to Draft and clears the old sent and approval dates. Update the details and visual, create the new OC and send it for fresh customer approval. Never replace a reviewed OC without using Revise OC."
      },
      {
        "t": "callout",
        "c": "ODOO FIELDS — Odoo controls OC Status and OC Revision; do not change them yourself. The first OC is revision 0, with no revision label on the PDF. Changed OCs show Rev 1, Rev 2 and so on. New orders start with Production Status Pending."
      },
      {
        "t": "h3",
        "c": "Send the Approved Order to Production"
      },
      {
        "t": "ul",
        "items": [
          "Check payment or the approved payment exception, the confirmed tech pack and customer approval. Fix anything that does not match before production.",
          "Check product, quantity, colour, final design, logo size/position, printing method, arrival date, full address, recipient name, phone number and special instructions.",
          "Check that the customer approved this OC revision, OC Status is Approved and Approval Date is filled in.",
          "Choose Send to SC Production or Send to Rina Production. Check the To and CC recipients, message and final OC attachment, then click Send.",
          "Production replies in the same email thread within 3 working hours to confirm receipt and raise missing details or risks. Sales follows up if late. For urgent orders, contact the handler directly to confirm acceptance. For Rina (managed production), her order-received email is this confirmation."
        ]
      },
      {
        "t": "callout",
        "c": "USE THE LATEST APPROVED FILES — Production works from the latest approved OC, visual and tech pack. An old PDF or an informal message must not replace the approved instructions."
      },
      {
        "t": "divider"
      },
      {
        "t": "h2",
        "c": "9. Make and Deliver the Order"
      },
      {
        "t": "p",
        "c": "Production handles suppliers and manufacturing. Logistics or the assigned handler arranges delivery. Sales checks progress and confirms the customer receives the goods."
      },
      {
        "t": "h3",
        "c": "Arrange Production"
      },
      {
        "t": "steps",
        "items": [
          {
            "label": "Internal Production",
            "desc": "Get MD/supervisor approval for every supplier selected. Download the approved OC and files from Odoo. Use the Production email account and Saltycustoms Order template. Complete the supplier order, attach the supplier purchase order (PO) and artwork, then send."
          },
          {
            "label": "Rina-managed Production",
            "desc": "Introduce Rina (managed production) in the OC email thread. Rina confirms receipt within 3 working hours and checks details if needed. Get MD/supervisor approval for every supplier selected. Rina follows the approved instructions and sample choice, and arranges delivery. Any changed order needs a revised OC and fresh customer approval."
          }
        ]
      },
      {
        "t": "callout",
        "c": "For Rina-managed orders, the supplier invoice email goes only to Production. Remove the customer and all other recipients from that email before sending."
      },
      {
        "t": "p",
        "c": "For both routes, Production checks the supplier invoice details and amount against the approved supplier order. Save it in Google Drive > Supplier Invoice > [Relevant Year] and add its link to Odoo."
      },
      {
        "t": "h3",
        "c": "Keep the Customer Updated and Check Quality"
      },
      {
        "t": "p",
        "c": "Sales sends a welcome email within 48 hours of payment being received. Production gives progress updates at the Thursday sales meeting; Sales passes relevant updates to customers. Tell customers immediately about important problems. Check shipping, approvals and payment 1–2 days before delivery. Check delivery status on delivery day. Production and Rina (managed production) may contact customers directly while keeping Sales informed."
      },
      {
        "t": "p",
        "c": "Production checks goods against the approved OC, visual, tech pack and sample where used. Report defects or differences before sending the goods. Stay within the approved budget. Changes to product details, quality, promised delivery or budget need written MD/supervisor approval. Get customer approval if their agreed order changes."
      },
      {
        "t": "h3",
        "c": "Arrange Delivery"
      },
      {
        "t": "p",
        "c": "Keep delivery records for every order, including Rina-managed orders. Use the options below. Rina (managed production) may use her own delivery providers."
      },
      {
        "t": "steps",
        "items": [
          {
            "label": "Supplier delivery",
            "desc": "Use direct supplier delivery where available. Otherwise use an option below."
          },
          {
            "label": "International",
            "desc": "Send Veloce (delivery bookings) a request using the FedEx Arrangement template."
          },
          {
            "label": "Local courier",
            "desc": "Ask Veloce to arrange Ninja Van using the Local Pickup template."
          },
          {
            "label": "Local on demand",
            "desc": "Book through your own Lalamove or Grab account. Choose the lowest-cost reliable option that meets the deadline. Pay first and submit a claim."
          }
        ]
      },
      {
        "t": "p",
        "c": "Veloce forwards the courier invoice when received. For delivery paid by a staff member, submit the receipt, order reference, delivery purpose and proof of payment to the supervisor within 7 calendar days. Approved claims are paid through the monthly expense cycle."
      },
      {
        "t": "p",
        "c": "Before sending, check the recipient, address, phone, quantities and packages. Save the provider, tracking/booking number, date sent and expected arrival in Odoo. Sales confirms receipt with the customer and saves delivery proof where available. The delivery handler investigates problems; Sales updates the customer. Extra costs and solutions need written MD/supervisor approval."
      },
      {
        "t": "divider"
      },
      {
        "t": "h2",
        "c": "10. Look After the Customer After Delivery"
      },
      {
        "t": "p",
        "c": "Sales stays responsible after delivery. Confirm receipt, resolve order problems, track unpaid amounts and schedule future customer follow-ups."
      },
      {
        "t": "h3",
        "c": "Confirm Delivery and Follow Up"
      },
      {
        "t": "ul",
        "items": [
          "Confirm that the customer received the goods. Sending them out does not complete the order.",
          "Production may ask for delivery feedback and pass it to Sales. Sales saves feedback in Odoo CRM and handles after-sales follow-up.",
          "Within 48 hours of delivery, ask whether everything arrived correctly and deal with any problems. Ask for feedback, testimonials and photos. Contact the customer again on Days 30, 60 and 90 after delivery, then every 2–3 months. Keep messages useful and relevant. Record feedback, future needs and next actions.",
          "Sales follows up on unpaid amounts; Finance/Accounts checks and matches payments. Mark delivery work complete only after receipt is confirmed and order problems are resolved. Save payment evidence with the invoice in Odoo, and after-sales feedback and follow-ups in Odoo CRM.",
          "Ask for a referral, invite the customer to SALTY+ and set a reminder to check whether they need another order."
        ]
      },
      {
        "t": "h3",
        "c": "If an Order Changes or a Problem Happens"
      },
      {
        "t": "p",
        "c": "Record changes and check the cost and delivery impact. Revise the OC and get fresh customer approval. If production has started, Production first checks whether the change is possible and its effect on cost and timing. Sales gets customer agreement. Free changes or costs paid by Saltycustoms need written MD/supervisor approval."
      },
      {
        "t": "p",
        "c": "Sales records the problem, evidence, customer impact, person handling it, next action and next customer update. Creative checks artwork/file problems. Production checks manufacturing/supplier problems. Logistics checks delivery problems. Sales follows through until the solution is completed and the customer is informed."
      },
      {
        "t": "p",
        "c": "Report risks as soon as you notice them. For urgent problems, contact the MD/supervisor directly and record their decision in the order email thread. Refunds, reprints, replacements, discounts, waived charges and extra company-paid costs need their written approval. Sales ownership does not give permission to approve spending."
      },
      {
        "t": "p",
        "c": "If Sales is away, arrange a covering salesperson and tell the teams who to contact. Share the order status, deadlines and files. Make sure the covering person accepts the work."
      },
      {
        "t": "divider"
      },
      {
        "t": "h2",
        "c": "11. Quick Order Checklist"
      },
      {
        "t": "steps",
        "items": [
          {
            "label": "Every stage",
            "desc": "Who does what next, by when, and what is missing?"
          },
          {
            "label": "Before production",
            "desc": "Payment or written exception; approved visual; confirmed tech pack; approved current OC; delivery details; approved supplier; correct team; Production has accepted."
          },
          {
            "label": "During production",
            "desc": "Delivery plan, quality, sample approval where needed, customer updates and approved changes."
          },
          {
            "label": "After delivery",
            "desc": "Receipt confirmed; order problems resolved; payment tracked; feedback and follow-ups recorded."
          }
        ]
      },
      {
        "t": "h3",
        "c": "How to Give an Update — ONER"
      },
      {
        "t": "steps",
        "items": [
          {
            "label": "O — Outcome",
            "desc": "What happened."
          },
          {
            "label": "N — Next step",
            "desc": "Who will do what, and by when."
          },
          {
            "label": "E — Exception",
            "desc": "Any problem."
          },
          {
            "label": "R — Request",
            "desc": "What help is needed."
          }
        ]
      },
      {
        "t": "p",
        "c": "Save important updates, evidence and approvals in Odoo."
      },
      {
        "t": "divider"
      },
      {
        "t": "h2",
        "c": "12. Records and Who Can Approve"
      },
      {
        "t": "p",
        "c": "Keep quotes, customer invoices, payment evidence, visuals, tech packs, approvals, important messages and order status in Odoo. Use the Salty dashboard for sales results. Keep supplier invoices in Google Drive and link them to the order."
      },
      {
        "t": "callout",
        "c": "PAYMENT EXCEPTIONS — Deposits, customer purchase orders, signed invoices and other payment arrangements need written MD/supervisor approval before production. Save the approved terms and balance due date in Odoo. A purchase order, signed invoice or payment slip alone does not prove money was received."
      },
      {
        "t": "h3",
        "c": "Who Does What"
      },
      {
        "t": "steps",
        "items": [
          {
            "label": "Sales",
            "desc": "Own the order throughout. Get approvals, check progress, update the customer, follow problems and unpaid amounts, and handle after-sales."
          },
          {
            "label": "Creative",
            "desc": "Prepare a full visual and tech pack for every order. Upload changes and keep approval records."
          },
          {
            "label": "Production",
            "desc": "Get supplier approval, make the approved order, check quality and supplier invoices, and confirm receipt of the job within 3 working hours."
          },
          {
            "label": "Logistics / handler",
            "desc": "Arrange and record delivery, investigate delivery problems and supply delivery proof and claim evidence."
          },
          {
            "label": "Finance / Accounts",
            "desc": "Check money received, match it to invoices and pay approved delivery claims through the monthly expense cycle."
          },
          {
            "label": "MD/supervisor",
            "desc": "Approve in writing: every supplier selection, payment exceptions, changes to product, quality, delivery or budget, solutions and extra company costs. The supervisor maintains this guide; the MD approves it and any policy changes."
          }
        ]
      },
      {
        "t": "p",
        "c": "Track sale confirmation, delivery, payment and after-sales separately. Mark Won when the customer accepts the quote in writing. Do not use Won as permission to start production."
      },
      {
        "t": "h2",
        "c": "13. Keep This Guide Up to Date"
      },
      {
        "t": "steps",
        "items": [
          {
            "label": "Who owns it",
            "desc": "The supervisor in charge keeps this guide up to date. The MD approves any change."
          },
          {
            "label": "Where it lives",
            "desc": "The staff copy is read-only in the dashboard Documents tab. The editable master and older versions are in the controlled Google Drive folder."
          },
          {
            "label": "When it's reviewed",
            "desc": "Every 6 months, or sooner if the process changes."
          },
          {
            "label": "When it changes",
            "desc": "The supervisor walks the team through what's new, checks that Odoo button names still match, and shares any updated templates."
          },
          {
            "label": "New starters",
            "desc": "Go through it in training and confirm they've read and understood it, and this is recorded."
          },
          {
            "label": "Not sure what to do?",
            "desc": "Ask your supervisor before you act. Save the question, answer and any approval with the order."
          }
        ]
      }
    ]
  },
];

// ── DB ROW MAPPERS ────────────────────────────────────────────────────────────

// Staff directory columns. Password lives in user_credentials and is checked
// only by verify_user_login — never selected into the client.
const USER_PUBLIC_COLUMNS = "id, name, email, role, job_title, avatar, annual_left";

function mapUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    title: row.job_title,
    avatar: row.avatar,
    annualLeft: row.annual_left,
  };
}

function mapLeave(row) {
  return {
    id: row.id,
    userId: row.user_id,
    type: row.type,
    from: row.from_date,
    to: row.to_date,
    days: row.days,
    reason: row.reason,
    status: row.status,
  };
}

function mapSales(row) {
  return {
    id: row.id,
    month: row.month,
    year: Number(row.year),
    target: Number(row.target ?? 0),
    achieved: Number(row.achieved ?? 0),
  };
}

// Live "Achieved" per month = sum of Scoreboard `sales_closed` entries whose
// entry_date falls in that month. This OVERRIDES sales_targets.achieved — that
// stored column is intentionally ignored. sales_targets has no `year` column,
// so rows are matched by month name only (as the rest of the app does); entries
// are filtered to the current calendar year. entry_date is parsed by string
// split (not `new Date`) to stay timezone-safe.
function mergeAchievedFromEntries(salesRows, entries) {
  const year = new Date().getFullYear();
  const sumByMonthIdx = {}; // monthIdx -> total amount for the current year
  for (const e of entries) {
    if (!e.entry_date) continue;
    const [y, mo] = String(e.entry_date).split("-");
    if (Number(y) !== year) continue;
    const idx = Number(mo) - 1;
    sumByMonthIdx[idx] = (sumByMonthIdx[idx] || 0) + (Number(e.amount) || 0);
  }
  return salesRows.map(s => ({ ...s, achieved: sumByMonthIdx[MONTHS.indexOf(s.month)] || 0 }));
}

// ── HELPERS ───────────────────────────────────────────────────────────────────

function scoreOf(checks) {
  if (!checks) return 0;
  return Object.values(checks).filter(Boolean).length;
}

function pct(checks) {
  return Math.round((scoreOf(checks) / TOTAL_ITEMS) * 100);
}

function combinedPct(checks, directorScore) {
  const checklistPct = pct(checks);
  if (directorScore == null) return checklistPct;
  const dirPct = Math.round((directorScore / 10) * 100);
  return Math.round(checklistPct * 0.5 + dirPct * 0.5);
}

function statusColor(status) {
  if (status === "Approved") return "#2ecc71";
  if (status === "Rejected") return "#e74c3c";
  return "#f39c12";
}

function Bar({ value, max, color }) {
  const w = Math.round((value / max) * 100);
  return (
    <div style={{ background: "#ede8e3", borderRadius: 99, height: 8, overflow: "hidden", flex: 1 }}>
      <div style={{ width: `${w}%`, height: "100%", background: color, borderRadius: 99, transition: "width 0.5s ease" }} />
    </div>
  );
}

// ── LOADING SCREEN ────────────────────────────────────────────────────────────

function LoadingScreen() {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#faf7f3", fontFamily: '-apple-system, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif' }}>
      <style>{`@keyframes ss-spin { to { transform: rotate(360deg); } }`}</style>
      <div style={{ textAlign: "center" }}>
        <div style={{ width: 44, height: 44, borderRadius: "50%", border: "4px solid #fde8d8", borderTopColor: "#c4704a", animation: "ss-spin 0.7s linear infinite", margin: "0 auto 16px" }} />
        <div style={{ fontSize: 22, fontWeight: 800, color: "#c4704a", marginBottom: 4 }}>SALTYSQUAD</div>
        <div style={{ fontSize: 13, color: "#9a8a7a" }}>Loading your dashboard…</div>
      </div>
    </div>
  );
}

// ── SCOREBOARD PAGE ───────────────────────────────────────────────────────────

function ScoreboardPage({ currentUser, users, isAdmin, onSalesEntriesChanged }) {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;

  const [entries, setEntries] = useState([]);
  const [loadingEntries, setLoadingEntries] = useState(true);
  const [dateFrom, setDateFrom] = useState(monthStart);
  const [dateTo, setDateTo] = useState(todayStr);
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterUser, setFilterUser] = useState("all");
  const [breakdownCat, setBreakdownCat] = useState("all"); // Per Person Breakdown category filter

  const [showForm, setShowForm] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [formCategory, setFormCategory] = useState("Sales Closed");
  const [formClient, setFormClient] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formDate, setFormDate] = useState(todayStr);
  const [saving, setSaving] = useState(false);

  const [expandedUsers, setExpandedUsers] = useState({});

  const CATEGORIES = ["Sales Closed", "Pipeline", "Invoice", "Quotation"];
  // DB stores lowercase values; map to/from display names
  const CATEGORY_MAP = {
    "Sales Closed": "sales_closed",
    "Pipeline":     "pipeline",
    "Invoice":      "invoice",
    "Quotation":    "quotation",
  };
  const CATEGORY_DISPLAY = {
    "sales_closed": "Sales Closed",
    "pipeline":     "Pipeline",
    "invoice":      "Invoice",
    "quotation":    "Quotation",
  };
  const CATEGORY_COLORS = {
    "sales_closed": { bg: "#d4edda", color: "#1a6630" },
    "pipeline":     { bg: "#d0e8ff", color: "#1a4d80" },
    "invoice":      { bg: "#ffe5cc", color: "#8a4010" },
    "quotation":    { bg: "#e8e8e8", color: "#555555" },
  };

  useEffect(() => { loadEntries(); }, [dateFrom, dateTo]);

  async function loadEntries() {
    setLoadingEntries(true);
    const { data, error } = await supabase
      .from("sales_entries")
      .select("*")
      .gte("entry_date", dateFrom)
      .lte("entry_date", dateTo)
      .order("entry_date", { ascending: false });
    if (!error && data) setEntries(data);
    setLoadingEntries(false);
  }

  function getUserName(userId) {
    const u = users.find(u => String(u.id) === String(userId));
    return u ? u.name : "Unknown";
  }
  function getUserAvatar(userId) {
    const u = users.find(u => String(u.id) === String(userId));
    return u ? u.avatar : "?";
  }

  const totals = { "sales_closed": 0, "pipeline": 0, "invoice": 0, "quotation": 0 };
  for (const e of entries) {
    if (totals[e.category] !== undefined) totals[e.category] += Number(e.amount) || 0;
  }
  const grandTotal = Object.values(totals).reduce((a, b) => a + b, 0);

  const myEntries = entries.filter(e => String(e.user_id) === String(currentUser.id));

  const byUser = {};
  for (const e of entries) {
    if (breakdownCat !== "all" && e.category !== breakdownCat) continue;
    const uid = String(e.user_id);
    if (!byUser[uid]) byUser[uid] = { entries: [], total: 0 };
    byUser[uid].entries.push(e);
    byUser[uid].total += Number(e.amount) || 0;
  }
  // Team total for "% of team" — relative to the breakdown's selected category.
  const breakdownTotal = Object.values(byUser).reduce((s, d) => s + d.total, 0);

  function openAddForm() {
    setEditingEntry(null);
    setFormCategory("Sales Closed");
    setFormClient("");
    setFormAmount("");
    setFormDate(todayStr);
    setShowForm(true);
  }
  function openEditForm(entry) {
    setEditingEntry(entry);
    setFormCategory(CATEGORY_DISPLAY[entry.category] || entry.category);
    setFormClient(entry.client_name);
    setFormAmount(String(entry.amount));
    setFormDate(entry.entry_date);
    setShowForm(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!formClient.trim() || !formAmount) return;
    setSaving(true);
    const payload = {
      user_id: currentUser.id,
      category: CATEGORY_MAP[formCategory] || formCategory,
      client_name: formClient.trim(),
      amount: parseFloat(formAmount),
      entry_date: formDate,
    };
    if (editingEntry) {
      await supabase.from("sales_entries").update(payload).eq("id", editingEntry.id);
    } else {
      await supabase.from("sales_entries").insert(payload);
    }
    setSaving(false);
    setShowForm(false);
    loadEntries();
    onSalesEntriesChanged?.();
  }

  async function handleDelete(id) {
    if (!confirm("Delete this entry?")) return;
    await supabase.from("sales_entries").delete().eq("id", id);
    loadEntries();
    onSalesEntriesChanged?.();
  }

  const fmtRM = v => `RM ${Number(v).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const summaryCards = [
    { label: "Sales Closed",    icon: "💰", key: "sales_closed", color: "#1a6630", bg: "#d4edda" },
    { label: "Pipeline Built",  icon: "🔥", key: "pipeline",     color: "#1a4d80", bg: "#d0e8ff" },
    { label: "Invoices Issued", icon: "🧾", key: "invoice",      color: "#8a4010", bg: "#ffe5cc" },
    { label: "Quotations Sent", icon: "📋", key: "quotation",    color: "#555555", bg: "#e8e8e8" },
  ];

  const thStyle = (align) => ({ padding: "10px 16px", textAlign: align || "left", color: "#7a6a5a", fontWeight: 600, fontSize: 12, borderBottom: "1.5px solid #f0ebe4", whiteSpace: "nowrap" });

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: "#3a2a1a" }}>📊 Sales Activity Tracker</h2>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: "#9a8a7a" }}>Track team sales activities, pipeline, invoices, and quotations.</p>
      </div>

      {/* Date Range Filter */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, color: "#5a4a3a", fontWeight: 600 }}>Date Range:</span>
        <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)}
          style={{ padding: "6px 12px", borderRadius: 8, border: "1.5px solid #e8ddd5", fontSize: 13, color: "#3a2a1a", background: "#fff" }} />
        <span style={{ fontSize: 13, color: "#9a8a7a" }}>to</span>
        <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)}
          style={{ padding: "6px 12px", borderRadius: 8, border: "1.5px solid #e8ddd5", fontSize: 13, color: "#3a2a1a", background: "#fff" }} />
        <button onClick={() => { setDateFrom(monthStart); setDateTo(todayStr); }}
          style={{ padding: "6px 14px", borderRadius: 8, border: "1.5px solid #e8ddd5", fontSize: 13, color: "#c4704a", background: "#fde8d8", cursor: "pointer", fontWeight: 600 }}>
          This Month
        </button>
      </div>

      {/* Summary Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginBottom: 28 }}>
        {summaryCards.map(card => (
          <div key={card.key} style={{ background: "#fff", borderRadius: 14, padding: "16px 20px", border: "1.5px solid #f0ebe4", boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}>
            <div style={{ fontSize: 22, marginBottom: 6 }}>{card.icon}</div>
            <div style={{ fontSize: 11, color: "#9a8a7a", fontWeight: 600, marginBottom: 4, textTransform: "uppercase", letterSpacing: 0.5 }}>{card.label}</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: card.color }}>{fmtRM(totals[card.key])}</div>
          </div>
        ))}
      </div>

      {/* Master Table */}
      <div style={{ background: "#fff", borderRadius: 14, border: "1.5px solid #f0ebe4", marginBottom: 32, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1.5px solid #f0ebe4", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#3a2a1a" }}>All Team Entries</h3>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <select value={filterUser} onChange={e => setFilterUser(e.target.value)}
              style={{ padding: "4px 10px", borderRadius: 8, border: "1.5px solid #e8ddd5", fontSize: 12, color: "#3a2a1a", background: "#fff", fontWeight: 600, cursor: "pointer" }}>
              <option value="all">All Staff</option>
              {users.map(u => <option key={u.id} value={String(u.id)}>{u.name}</option>)}
            </select>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {["all", "sales_closed", "pipeline", "invoice", "quotation"].map(cat => {
                const label = cat === "all" ? "All" : (CATEGORY_DISPLAY[cat] || cat);
                const active = filterCategory === cat;
                const colors = cat !== "all" ? CATEGORY_COLORS[cat] : null;
                return (
                  <button key={cat} onClick={() => setFilterCategory(cat)} style={{
                    padding: "4px 12px", borderRadius: 99, fontSize: 11, fontWeight: 700, cursor: "pointer", border: "1.5px solid",
                    background: active ? (colors ? colors.bg : "#3a2a1a") : "#fff",
                    color: active ? (colors ? colors.color : "#fff") : "#9a8a7a",
                    borderColor: active ? (colors ? colors.color : "#3a2a1a") : "#e8ddd5",
                  }}>
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {loadingEntries ? (
          <div style={{ padding: "40px 20px", textAlign: "center", color: "#b0a09a", fontSize: 14 }}>Loading…</div>
        ) : entries.length === 0 ? (
          <div style={{ padding: "40px 20px", textAlign: "center", color: "#b0a09a", fontSize: 14 }}>No entries for this period.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#faf7f3" }}>
                  <th style={thStyle()}>Date</th>
                  <th style={thStyle()}>Staff</th>
                  <th style={thStyle()}>Category</th>
                  <th style={thStyle()}>Client</th>
                  <th style={thStyle("right")}>Amount (RM)</th>
                  {isAdmin && <th style={thStyle()}></th>}
                </tr>
              </thead>
              <tbody>
                {(() => { const filtered = entries.filter(e => (filterCategory === "all" || e.category === filterCategory) && (filterUser === "all" || String(e.user_id) === filterUser)); return filtered.map((e, i) => {
                  const badge = CATEGORY_COLORS[e.category] || { bg: "#eee", color: "#555" };
                  return (
                    <tr key={e.id} style={{ borderBottom: i < filtered.length - 1 ? "1px solid #f5f0ec" : "none", background: i % 2 === 0 ? "#fff" : "#fdfbf9" }}>
                      <td style={{ padding: "10px 16px", color: "#5a4a3a", whiteSpace: "nowrap" }}>{e.entry_date}</td>
                      <td style={{ padding: "10px 16px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <div style={{ width: 28, height: 28, borderRadius: "50%", background: "#c4704a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{getUserAvatar(e.user_id)}</div>
                          <span style={{ color: "#3a2a1a", fontWeight: 500 }}>{getUserName(e.user_id)}</span>
                        </div>
                      </td>
                      <td style={{ padding: "10px 16px" }}>
                        <span style={{ background: badge.bg, color: badge.color, padding: "3px 10px", borderRadius: 99, fontSize: 11, fontWeight: 700 }}>{CATEGORY_DISPLAY[e.category] || e.category}</span>
                      </td>
                      <td style={{ padding: "10px 16px", color: "#3a2a1a" }}>{e.client_name}</td>
                      <td style={{ padding: "10px 16px", textAlign: "right", fontWeight: 700, color: "#3a2a1a" }}>{fmtRM(e.amount)}</td>
                      {isAdmin && (
                        <td style={{ padding: "10px 16px", whiteSpace: "nowrap" }}>
                          <button onClick={() => openEditForm(e)} style={{ background: "none", border: "none", cursor: "pointer", color: "#c4704a", fontSize: 12, marginRight: 8 }}>Edit</button>
                          <button onClick={() => handleDelete(e.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#e74c3c", fontSize: 12 }}>Delete</button>
                        </td>
                      )}
                    </tr>
                  );
                }); })()}
              </tbody>
              <tfoot>
                {(() => {
                  const filtered = entries.filter(e => (filterCategory === "all" || e.category === filterCategory) && (filterUser === "all" || String(e.user_id) === filterUser));
                  const total = filtered.reduce((s, e) => s + Number(e.amount || 0), 0);
                  return (
                    <tr style={{ background: "#faf7f3", borderTop: "2px solid #ece3da" }}>
                      <td style={{ padding: "12px 16px", fontWeight: 800, color: "#3a2a1a" }} colSpan={4}>Total ({filtered.length} {filtered.length === 1 ? "entry" : "entries"})</td>
                      <td style={{ padding: "12px 16px", textAlign: "right", fontWeight: 800, color: "#3a2a1a" }}>{fmtRM(total)}</td>
                      {isAdmin && <td />}
                    </tr>
                  );
                })()}
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {/* My Entries */}
      <div style={{ background: "#fff", borderRadius: 14, border: "1.5px solid #f0ebe4", marginBottom: 32, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1.5px solid #f0ebe4", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#3a2a1a" }}>My Entries</h3>
          <button onClick={openAddForm}
            style={{ background: "#c4704a", color: "#fff", border: "none", borderRadius: 8, padding: "7px 16px", cursor: "pointer", fontSize: 13, fontWeight: 700 }}>
            + Add Entry
          </button>
        </div>
        {myEntries.length === 0 ? (
          <div style={{ padding: "32px 20px", textAlign: "center", color: "#b0a09a", fontSize: 14 }}>No entries yet. Click "+ Add Entry" to log your first activity.</div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "#faf7f3" }}>
                  <th style={thStyle()}>Date</th>
                  <th style={thStyle()}>Category</th>
                  <th style={thStyle()}>Client</th>
                  <th style={thStyle("right")}>Amount (RM)</th>
                  <th style={thStyle()}></th>
                </tr>
              </thead>
              <tbody>
                {myEntries.map((e, i) => {
                  const badge = CATEGORY_COLORS[e.category] || { bg: "#eee", color: "#555" };
                  return (
                    <tr key={e.id} style={{ borderBottom: i < myEntries.length - 1 ? "1px solid #f5f0ec" : "none" }}>
                      <td style={{ padding: "10px 16px", color: "#5a4a3a", whiteSpace: "nowrap" }}>{e.entry_date}</td>
                      <td style={{ padding: "10px 16px" }}>
                        <span style={{ background: badge.bg, color: badge.color, padding: "3px 10px", borderRadius: 99, fontSize: 11, fontWeight: 700 }}>{CATEGORY_DISPLAY[e.category] || e.category}</span>
                      </td>
                      <td style={{ padding: "10px 16px", color: "#3a2a1a" }}>{e.client_name}</td>
                      <td style={{ padding: "10px 16px", textAlign: "right", fontWeight: 700, color: "#3a2a1a" }}>{fmtRM(e.amount)}</td>
                      <td style={{ padding: "10px 16px", whiteSpace: "nowrap" }}>
                        <button onClick={() => openEditForm(e)} style={{ background: "none", border: "none", cursor: "pointer", color: "#c4704a", fontSize: 12, marginRight: 8 }}>Edit</button>
                        <button onClick={() => handleDelete(e.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#e74c3c", fontSize: 12 }}>Delete</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Per Person Breakdown — admin only */}
      {isAdmin && (
        <div style={{ background: "#fff", borderRadius: 14, border: "1.5px solid #f0ebe4", overflow: "hidden", marginBottom: 32 }}>
          <div style={{ padding: "16px 20px", borderBottom: "1.5px solid #f0ebe4", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#3a2a1a" }}>Per Person Breakdown</h3>
            <select value={breakdownCat} onChange={e => setBreakdownCat(e.target.value)}
              style={{ padding: "4px 10px", borderRadius: 8, border: "1.5px solid #e8ddd5", fontSize: 12, color: "#3a2a1a", background: "#fff", fontWeight: 600, cursor: "pointer" }}>
              {["all", "sales_closed", "pipeline", "invoice", "quotation"].map(cat => (
                <option key={cat} value={cat}>{cat === "all" ? "All categories" : (CATEGORY_DISPLAY[cat] || cat)}</option>
              ))}
            </select>
          </div>
          {users.filter(u => byUser[String(u.id)]).map(u => {
            const data = byUser[String(u.id)];
            const pct = breakdownTotal > 0 ? Math.round((data.total / breakdownTotal) * 100) : 0;
            const expanded = !!expandedUsers[u.id];
            return (
              <div key={u.id} style={{ borderBottom: "1px solid #f0ebe4" }}>
                <div onClick={() => setExpandedUsers(prev => ({ ...prev, [u.id]: !prev[u.id] }))}
                  style={{ padding: "14px 20px", display: "flex", alignItems: "center", gap: 14, cursor: "pointer", background: expanded ? "#fdfbf9" : "#fff" }}>
                  <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#c4704a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{u.avatar}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: "#3a2a1a" }}>{u.name}</div>
                    <div style={{ fontSize: 12, color: "#9a8a7a" }}>{u.title}</div>
                  </div>
                  <div style={{ textAlign: "right", marginRight: 16 }}>
                    <div style={{ fontWeight: 800, fontSize: 15, color: "#c4704a" }}>{fmtRM(data.total)}</div>
                    <div style={{ fontSize: 12, color: "#9a8a7a" }}>{pct}% of team</div>
                  </div>
                  <div style={{ width: 100 }}>
                    <div style={{ height: 6, background: "#f0ebe4", borderRadius: 99, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${pct}%`, background: "#c4704a", borderRadius: 99 }} />
                    </div>
                  </div>
                  <span style={{ fontSize: 14, color: "#b0a09a", marginLeft: 4 }}>{expanded ? "▲" : "▼"}</span>
                </div>
                {expanded && (
                  <div style={{ padding: "0 20px 16px", background: "#fdfbf9" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                      <thead>
                        <tr>
                          <th style={{ padding: "8px 12px", textAlign: "left", color: "#7a6a5a", fontWeight: 600, fontSize: 12, borderBottom: "1px solid #f0ebe4" }}>Date</th>
                          <th style={{ padding: "8px 12px", textAlign: "left", color: "#7a6a5a", fontWeight: 600, fontSize: 12, borderBottom: "1px solid #f0ebe4" }}>Category</th>
                          <th style={{ padding: "8px 12px", textAlign: "left", color: "#7a6a5a", fontWeight: 600, fontSize: 12, borderBottom: "1px solid #f0ebe4" }}>Client</th>
                          <th style={{ padding: "8px 12px", textAlign: "right", color: "#7a6a5a", fontWeight: 600, fontSize: 12, borderBottom: "1px solid #f0ebe4" }}>Amount (RM)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.entries.map((e, i) => {
                          const badge = CATEGORY_COLORS[e.category] || { bg: "#eee", color: "#555" };
                          return (
                            <tr key={e.id} style={{ borderBottom: i < data.entries.length - 1 ? "1px solid #f5f0ec" : "none" }}>
                              <td style={{ padding: "8px 12px", color: "#5a4a3a" }}>{e.entry_date}</td>
                              <td style={{ padding: "8px 12px" }}>
                                <span style={{ background: badge.bg, color: badge.color, padding: "2px 8px", borderRadius: 99, fontSize: 11, fontWeight: 700 }}>{CATEGORY_DISPLAY[e.category] || e.category}</span>
                              </td>
                              <td style={{ padding: "8px 12px", color: "#3a2a1a" }}>{e.client_name}</td>
                              <td style={{ padding: "8px 12px", textAlign: "right", fontWeight: 700, color: "#3a2a1a" }}>{fmtRM(e.amount)}</td>
                            </tr>
                          );
                        })}
                        <tr>
                          <td colSpan={3} style={{ padding: "10px 12px", fontWeight: 700, color: "#7a6a5a", fontSize: 13 }}>Total</td>
                          <td style={{ padding: "10px 12px", textAlign: "right", fontWeight: 800, color: "#c4704a", fontSize: 14 }}>{fmtRM(data.total)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
          {Object.keys(byUser).length === 0 && (
            <div style={{ padding: "32px 20px", textAlign: "center", color: "#b0a09a", fontSize: 14 }}>
              No {breakdownCat === "all" ? "" : (CATEGORY_DISPLAY[breakdownCat] || breakdownCat) + " "}entries for this period.
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Modal */}
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(58,42,26,0.4)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000 }}>
          <div style={{ background: "#fff", borderRadius: 16, padding: 28, width: "100%", maxWidth: 420, boxShadow: "0 8px 40px rgba(58,42,26,0.2)" }}>
            <h3 style={{ margin: "0 0 20px", fontSize: 17, fontWeight: 800, color: "#3a2a1a" }}>{editingEntry ? "Edit Entry" : "Add Entry"}</h3>
            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#5a4a3a", marginBottom: 5 }}>Category</label>
                <select value={formCategory} onChange={e => setFormCategory(e.target.value)} required
                  style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1.5px solid #e8ddd5", fontSize: 13, color: "#3a2a1a", background: "#fff", boxSizing: "border-box" }}>
                  {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#5a4a3a", marginBottom: 5 }}>Client Name</label>
                <input value={formClient} onChange={e => setFormClient(e.target.value)} required placeholder="e.g. Acme Corp"
                  style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1.5px solid #e8ddd5", fontSize: 13, color: "#3a2a1a", boxSizing: "border-box" }} />
              </div>
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#5a4a3a", marginBottom: 5 }}>Amount (RM)</label>
                <input type="number" min="0" step="0.01" value={formAmount} onChange={e => setFormAmount(e.target.value)} required placeholder="0.00"
                  style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1.5px solid #e8ddd5", fontSize: 13, color: "#3a2a1a", boxSizing: "border-box" }} />
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#5a4a3a", marginBottom: 5 }}>Date</label>
                <input type="date" value={formDate} onChange={e => setFormDate(e.target.value)} required
                  style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1.5px solid #e8ddd5", fontSize: 13, color: "#3a2a1a", boxSizing: "border-box" }} />
              </div>
              <div style={{ display: "flex", gap: 10 }}>
                <button type="submit" disabled={saving}
                  style={{ flex: 1, background: "#c4704a", color: "#fff", border: "none", borderRadius: 8, padding: "10px 0", fontSize: 14, fontWeight: 700, cursor: saving ? "not-allowed" : "pointer", opacity: saving ? 0.7 : 1 }}>
                  {saving ? "Saving…" : editingEntry ? "Save Changes" : "Add Entry"}
                </button>
                <button type="button" onClick={() => setShowForm(false)}
                  style={{ flex: 1, background: "#f0ebe4", color: "#5a4a3a", border: "none", borderRadius: 8, padding: "10px 0", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ── MAIN APP ──────────────────────────────────────────────────────────────────

// "Remember Me": persist the logged-in user across browser sessions.
// Login is verified server-side; the stored session never includes a password.
const USER_STORAGE_KEY = "saltysquad_user";

function loadStoredUser() {
  try {
    const saved = localStorage.getItem(USER_STORAGE_KEY);
    if (!saved) return null;
    const parsed = JSON.parse(saved);
    if (!parsed || typeof parsed !== "object") return null;
    if (!("password" in parsed)) return parsed;
    const safe = { ...parsed };
    delete safe.password;
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(safe));
    return safe;
  } catch {
    return null;
  }
}

function rememberUser(user) {
  try {
    const { password, ...safe } = user;
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    /* localStorage unavailable (private mode / quota) — login still works */
  }
}

function forgetUser() {
  try {
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export default function App() {
  const [currentUser, setCurrentUser] = useState(loadStoredUser);
  const [page, setPage] = useState("dashboard");
  const [users, setUsers] = useState([]);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [sales, setSales] = useState([]);
  const [salesEntries, setSalesEntries] = useState([]);
  const [checklists, setChecklists] = useState({});
  const [docModal, setDocModal] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    function syncCommissionsLink() {
      if (!commissionsRequestedFromLocation(window.location)) return;
      if (!currentUser) return;
      if (canViewCommissions(currentUser)) {
        setPage("commissions");
        return;
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("page");
      if (url.hash.replace(/^#/, "").split(/[?&]/)[0].toLowerCase() === "commissions") url.hash = "";
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      setPage(prev => (prev === "commissions" ? "dashboard" : prev));
    }
    syncCommissionsLink();
    window.addEventListener("hashchange", syncCommissionsLink);
    return () => window.removeEventListener("hashchange", syncCommissionsLink);
  }, [currentUser]);

  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      const [usersRes, leaveRes, salesRes, salesEntriesRes, checklistRes] = await Promise.all([
        supabase.from("users").select(USER_PUBLIC_COLUMNS),
        supabase.from("leave_requests").select("*"),
        supabase.from("sales_targets").select("*"),
        supabase.from("sales_entries").select("amount, entry_date").eq("category", "sales_closed"),
        supabase.from("checklist_submissions").select("*"),
      ]);
      if (cancelled) return;

      if (usersRes.data) setUsers(usersRes.data.map(mapUser));
      if (leaveRes.data) setLeaveRequests(leaveRes.data.map(mapLeave));
      if (salesRes.data) setSales(salesRes.data.map(mapSales));
      if (salesEntriesRes.data) setSalesEntries(salesEntriesRes.data);

      console.log("[loadData] checklist_submissions — rows:", checklistRes.data?.length, "error:", checklistRes.error);
      if (checklistRes.data) {
        console.log("[loadData] checklist rows detail:", checklistRes.data.map(r => ({ user_id: r.user_id, month_key: r.month_key, checks_count: Object.values(r.checks || {}).filter(Boolean).length })));
        const map = {};
        for (const row of checklistRes.data) {
          const uid = Number(row.user_id);
          const checks = row.checks || {};
          if (!map[uid]) map[uid] = {};
          map[uid][row.month_key] = { checks, remarks: row.remarks || "", directorScore: row.director_score ?? null };
        }
        console.log("[loadData] checklists map keys (user ids):", Object.keys(map));
        setChecklists(map);
      }
      setLoading(false);
    }
    loadData();
    return () => { cancelled = true; };
  }, []);

  if (loading) return <LoadingScreen />;

  if (!currentUser) return <Login onLogin={u => { rememberUser(u); setCurrentUser(u); setPage("dashboard"); }} />;

  const isAdmin = currentUser.role === "admin" || currentUser.role === "supervisor";
  const isSuperAdmin = currentUser.role === "admin"; // founder only
  const allowCommissions = canViewCommissions(currentUser);
  const visiblePage = page === "commissions" && !allowCommissions ? "dashboard" : page;

  function goTo(id) {
    if (id === "commissions" && !allowCommissions) {
      setPage("dashboard");
      return;
    }
    setPage(id);
  }

  // Dashboard + Sales tab read "Achieved" live from Scoreboard sales_closed entries.
  const salesLive = mergeAchievedFromEntries(sales, salesEntries);

  // Re-fetch the sales_closed totals so Dashboard/Sales stay in sync after the
  // Scoreboard adds, edits, or deletes an entry — no page reload needed.
  async function refreshSalesEntries() {
    const { data } = await supabase
      .from("sales_entries")
      .select("amount, entry_date")
      .eq("category", "sales_closed");
    if (data) setSalesEntries(data);
  }

  async function handleLeaveAction(id, action) {
    const req = leaveRequests.find(l => l.id === id);
    if (!req) return;

    const { error } = await supabase
      .from("leave_requests")
      .update({ status: action })
      .eq("id", id);
    if (error) {
      console.error("[handleLeaveAction] Supabase error:", error);
      return;
    }

    // Optimistic local update first
    setLeaveRequests(prev => prev.map(l => l.id === id ? { ...l, status: action } : l));

    // Then re-fetch from Supabase to ensure list is in sync
    const { data: fresh, error: fetchErr } = await supabase.from("leave_requests").select("*");
    if (!fetchErr && fresh) setLeaveRequests(fresh.map(mapLeave));
  }

  const nav = [
    { id: "dashboard", label: "Dashboard", icon: "🏠" },
    { id: "leave", label: "Leave", icon: "🌴" },
    { id: "checklist", label: "Integrity", icon: "✅" },
    { id: "rocks", label: "Rocks", icon: "🪨" },
    { id: "traffic", label: "Traffic Board", icon: "🚦" },
    ...(allowCommissions ? [{ id: "commissions", label: "Commissions", icon: "💸" }] : []),
    ...(isAdmin ? [{ id: "budget", label: "Budget", icon: "📒" }] : []),
    { id: "docs", label: "Documents", icon: "📁" },
    { id: "scoreboard", label: "Scoreboard", icon: "🏆" },
    ...(isSuperAdmin ? [{ id: "admin", label: "Admin", icon: "⚙️" }] : []),
  ];

  return (
    <div style={{ fontFamily: '-apple-system, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif', background: "#faf7f3", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* TOP NAV */}
      <header className="top-header" style={{ background: "#fff", borderBottom: "2px solid #f0ebe4", padding: "0 24px", display: "flex", alignItems: "center", justifyContent: "space-between", height: 60, position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 22, fontWeight: 800, color: "#c4704a", letterSpacing: "-0.5px" }}>SALTY</span>
          <span style={{ fontSize: 22, fontWeight: 400, color: "#5a4a3a", letterSpacing: "-0.5px" }}>SQUAD</span>
          <span style={{ background: "#fde8d8", color: "#c4704a", fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 99, marginLeft: 4, letterSpacing: 1 }}>DASH</span>
        </div>
        <nav className="top-nav" style={{ display: "flex", gap: 4 }}>
          {nav.map(n => (
            <button key={n.id} onClick={() => goTo(n.id)} style={{ background: visiblePage === n.id ? "#fde8d8" : "transparent", color: visiblePage === n.id ? "#c4704a" : "#7a6a5a", border: "none", borderRadius: 8, padding: "6px 14px", cursor: "pointer", fontSize: 13, fontWeight: visiblePage === n.id ? 700 : 400, transition: "all 0.15s" }}>
              {n.icon} {n.label}
            </button>
          ))}
        </nav>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 34, height: 34, borderRadius: "50%", background: "#c4704a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700 }}>{currentUser.avatar}</div>
          <div>
            <div className="header-user-name" style={{ fontSize: 13, fontWeight: 600, color: "#3a2a1a" }}>{currentUser.name}</div>
            <div className="header-user-title" style={{ fontSize: 11, color: "#c4704a" }}>{currentUser.title}</div>
          </div>
          <button onClick={() => { forgetUser(); setCurrentUser(null); }} style={{ background: "none", border: "1px solid #e0d5cc", borderRadius: 8, padding: "4px 10px", cursor: "pointer", fontSize: 12, color: "#7a6a5a" }}>Sign out</button>
        </div>
      </header>

      {/* PAGE CONTENT */}
      <main className="main-content" style={{ flex: 1, padding: "28px 32px", maxWidth: visiblePage === "traffic" || visiblePage === "commissions" ? 1440 : 1200, width: "100%", margin: "0 auto", ...(visiblePage === "traffic" || visiblePage === "commissions" ? { boxSizing: "border-box", minWidth: 0 } : {}) }}>
        {visiblePage === "dashboard" && <DashboardPage currentUser={currentUser} users={users} leaveRequests={leaveRequests} checklists={checklists} sales={salesLive} setSales={setSales} isAdmin={isAdmin} setPage={goTo} onLeaveAction={handleLeaveAction} />}
        {visiblePage === "leave" && <LeavePage currentUser={currentUser} users={users} setUsers={setUsers} leaveRequests={leaveRequests} setLeaveRequests={setLeaveRequests} isAdmin={isAdmin} onLeaveAction={handleLeaveAction} />}

        {visiblePage === "checklist" && <ChecklistPage currentUser={currentUser} users={users} checklists={checklists} setChecklists={setChecklists} isAdmin={isAdmin} />}
        {visiblePage === "budget" && isAdmin && <BudgetPage currentUser={currentUser} salesEntries={salesEntries} isEditor={isAdmin} />}
        {visiblePage === "docs" && <DocsPage docModal={docModal} setDocModal={setDocModal} />}
        {visiblePage === "scoreboard" && <ScoreboardPage currentUser={currentUser} users={users} isAdmin={isAdmin} onSalesEntriesChanged={refreshSalesEntries} />}
        {visiblePage === "rocks" && <RocksPage currentUser={currentUser} users={users} isAdmin={isAdmin} />}
        {visiblePage === "traffic" && <TrafficBoardPage currentUser={currentUser} users={users} canWrite={isAdmin} />}
        {visiblePage === "commissions" && allowCommissions && <CommissionsPage currentUser={currentUser} users={users} canMarkPaid={isSuperAdmin} />}
        {visiblePage === "admin" && isSuperAdmin && <AdminPage users={users} setUsers={setUsers} leaveRequests={leaveRequests} setLeaveRequests={setLeaveRequests} checklists={checklists} />}
      </main>

      {/* BOTTOM TAB BAR — mobile only, controlled by CSS */}
      <nav className="bottom-tab-bar">
        {nav.map(n => (
          <button key={n.id} className={`bottom-tab-btn${visiblePage === n.id ? " active" : ""}`} onClick={() => goTo(n.id)}>
            <span className="bottom-tab-icon">{n.icon}</span>
            <span className="bottom-tab-label">{n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

// ── LOGIN ─────────────────────────────────────────────────────────────────────

function Login({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin(e) {
    if (e) e.preventDefault();
    if (submitting) return;
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError("Invalid email or password. Try again.");
      return;
    }
    setSubmitting(true);
    setError("");
    const { data, error: rpcError } = await supabase.rpc("verify_user_login", {
      p_email: trimmedEmail,
      p_password: password,
    });
    setSubmitting(false);
    if (rpcError) {
      console.error("[login] verify_user_login error:", rpcError);
      setError("Could not sign in. Try again.");
      return;
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) {
      setError("Invalid email or password. Try again.");
      return;
    }
    onLogin(mapUser(row));
  }

  const inputStyle = {
    width: "100%", marginTop: 6, padding: "10px 14px",
    border: "1.5px solid #e8ddd5", borderRadius: 10,
    fontSize: 16,
    outline: "none", boxSizing: "border-box", fontFamily: "inherit",
    WebkitAppearance: "none", appearance: "none",
    touchAction: "manipulation",
  };

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #faf7f3 0%, #fde8d8 100%)", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitBoxAlign: "center", WebkitBoxPack: "center", flexDirection: "column", alignItems: "center", justifyContent: "center", display: "flex", fontFamily: '-apple-system, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif' }}>
      <div className="login-card" style={{ background: "#fff", borderRadius: 20, padding: "48px 44px", width: 380, boxShadow: "0 8px 40px rgba(196,112,74,0.12)" }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>🌊</div>
          <div style={{ fontSize: 26, fontWeight: 800, color: "#c4704a" }}>SALTYSQUAD</div>
          <div style={{ fontSize: 13, color: "#9a8a7a", marginTop: 4 }}>Team Dashboard · Sign In</div>
        </div>
        <form onSubmit={handleLogin} noValidate>
          <div style={{ marginBottom: 16 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#7a6a5a", textTransform: "uppercase", letterSpacing: 0.5 }}>Email</label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@saltycustoms.com"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="email"
              spellCheck="false"
              style={inputStyle}
            />
          </div>
          <div style={{ marginBottom: 8 }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#7a6a5a", textTransform: "uppercase", letterSpacing: 0.5 }}>Password</label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              style={inputStyle}
            />
          </div>
          {error && <div style={{ color: "#e74c3c", fontSize: 13, marginBottom: 8 }}>{error}</div>}
          <button
            type="submit"
            disabled={submitting}
            style={{ width: "100%", background: "#c4704a", color: "#fff", border: "none", borderRadius: 10, padding: "12px", fontSize: 15, fontWeight: 700, cursor: submitting ? "not-allowed" : "pointer", marginTop: 16, transition: "background 0.15s", touchAction: "manipulation", WebkitAppearance: "none", appearance: "none", minHeight: 48, opacity: submitting ? 0.7 : 1 }}
          >
            {submitting ? "Signing in…" : "Sign In →"}
          </button>
        </form>
        <div style={{ marginTop: 20, background: "#faf7f3", borderRadius: 10, padding: "12px 14px", fontSize: 12, color: "#9a8a7a" }}>
          <strong style={{ color: "#7a6a5a" }}>Login with your company email</strong><br />
          Admin: king@saltycustoms.com<br />
          Supervisor: wilson@saltycustoms.com<br />
          Staff: adamo@saltycustoms.com
        </div>
      </div>
    </div>
  );
}

// ── DASHBOARD PAGE ────────────────────────────────────────────────────────────

const SF_PRO = '-apple-system, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif';

// ── TEAM INTEGRITY SECTION (dashboard) ────────────────────────────────────────
// Fetches previous month's checklist_submissions fresh on every mount so the
// dashboard always shows live data regardless of when the admin logged in.

// TeamIntegritySection derives scores directly from the shared `checklists` state
// (passed from App via DashboardPage) so director score saves reflect instantly
// without needing a separate DB fetch.
function TeamIntegritySection({ staffList, prevMonthKey, prevMonthName, prevYear, checklists }) {
  return (
    <div style={{ background: "#fff", borderRadius: 16, padding: "22px 24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
        <div style={{ fontWeight: 700, color: "#3a2a1a", fontSize: 15 }}>👥 Team Integrity — {prevMonthName} {prevYear}</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        {staffList.map(u => {
          const c = checklists[Number(u.id)]?.[prevMonthKey];
          const score = c != null ? combinedPct(c.checks, c.directorScore ?? null) : null;
          const scoreColor = score >= 80 ? "#2ecc71" : score >= 50 ? "#f39c12" : "#e74c3c";
          return (
            <div key={u.id} style={{ background: "#faf7f3", borderRadius: 12, padding: "14px 16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
                <div style={{ width: 30, height: 30, borderRadius: "50%", background: "#c4704a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700 }}>{u.avatar}</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: "#3a2a1a" }}>{u.name}</div>
              </div>
              {score !== null
                ? <><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}><span style={{ fontSize: 12, color: "#7a6a5a" }}>Score</span><span style={{ fontSize: 12, fontWeight: 700, color: scoreColor }}>{score}%</span></div><Bar value={score} max={100} color={scoreColor} /></>
                : <div style={{ fontSize: 12, color: "#b0a09a" }}>Not submitted</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── ROCKS PAGE ────────────────────────────────────────────────────────────────
// 30-Day Rocks board — quarterly priorities grouped by department. Whole board
// stored as one JSONB row (id=1) in rocks_board. Admins/supervisors edit
// everything; any logged-in user can update the Progress + Energy fields.
const rrid = () => Math.random().toString(36).slice(2, 9);
// Per-department colour (soft tint + accent), cycled by position.
const DEPT_COLORS = [
  { bg: "#eaf1fb", accent: "#2f6fb0" }, // blue
  { bg: "#e9f7ef", accent: "#27ae60" }, // green
  { bg: "#fdefe8", accent: "#c4704a" }, // terracotta
  { bg: "#f2ecfa", accent: "#8e44ad" }, // purple
  { bg: "#e6f6f4", accent: "#16a085" }, // teal
  { bg: "#fdf3e0", accent: "#e08a2a" }, // amber
  { bg: "#fdeaf0", accent: "#d6557b" }, // pink
];
const deptColor = i => DEPT_COLORS[i % DEPT_COLORS.length];
// Per-rock status marker.
const ROCK_STATUS = {
  complete:  { color: "#27ae60", label: "Complete" },
  attention: { color: "#f39c12", label: "Needs attention" },
  dropped:   { color: "#e74c3c", label: "Dropped" },
};
const ROCK_STATUS_ORDER = ["complete", "attention", "dropped"];
const ROCKS_SQL = `create table if not exists rocks_board (
  id         int primary key,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table rocks_board enable row level security;
drop policy if exists anon_full_access on rocks_board;
create policy anon_full_access on rocks_board for all to anon, authenticated using (true) with check (true);`;
const ROCKS_AUDIT_SQL = `create table if not exists rocks_audit (
  id         uuid primary key default gen_random_uuid(),
  detail     text not null,
  user_id    integer,
  user_name  text,
  created_at timestamptz not null default now()
);
create index if not exists rocks_audit_created_idx on rocks_audit (created_at desc);
alter table rocks_audit enable row level security;
drop policy if exists anon_full_access on rocks_audit;
create policy anon_full_access on rocks_audit for all to anon, authenticated using (true) with check (true);`;
const ROCKS_ARCHIVE_SQL = `create table if not exists rocks_archive (
  id         uuid primary key default gen_random_uuid(),
  task       text not null,
  dept       text,
  details    jsonb,
  user_id    integer,
  user_name  text,
  created_at timestamptz not null default now()
);
alter table rocks_archive add column if not exists details jsonb;
create index if not exists rocks_archive_created_idx on rocks_archive (created_at desc);
alter table rocks_archive enable row level security;
drop policy if exists anon_full_access on rocks_archive;
create policy anon_full_access on rocks_archive for all to anon, authenticated using (true) with check (true);`;
const ROCKS_FIELD_LABEL = { item: "title", notes: "success notes", pic: "PIC", deadline: "deadline", updates: "progress", remarks: "remarks", energy: "energy" };
const rockClip = s => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > 40 ? t.slice(0, 40) + "…" : t; };

const rockGrow = el => { if (el) { el.style.height = "auto"; el.style.height = Math.max(el.scrollHeight, 34) + "px"; } };

// Inline click-to-edit field. Everyone/manager gating handled by `canEdit`.
function Editable({ value, onSave, canEdit, placeholder = "—", multiline, type, style = {}, editStyle = {}, display }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || "");
  useEffect(() => { if (!editing) setDraft(value || ""); }, [value, editing]);
  const commit = () => { setEditing(false); if (draft !== (value || "")) onSave(draft); };
  const baseEdit = { width: "100%", font: "inherit", border: "1.5px solid #c4704a", borderRadius: 6, padding: "5px 7px", boxSizing: "border-box", outline: "none", ...editStyle };
  if (editing && canEdit) {
    if (multiline) return <textarea autoFocus defaultValue={draft} ref={rockGrow} onInput={e => { setDraft(e.target.value); rockGrow(e.target); }} onBlur={commit} onKeyDown={e => { if (e.key === "Escape") setEditing(false); }} style={{ ...baseEdit, resize: "none", overflow: "hidden", lineHeight: 1.5 }} />;
    return <input autoFocus type={type || "text"} value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit} onKeyDown={e => { if (e.key === "Enter") commit(); if (e.key === "Escape") setEditing(false); }} style={baseEdit} />;
  }
  const empty = !value;
  return (
    <span onDoubleClick={() => canEdit && setEditing(true)}
      title={canEdit ? "Double-click to edit" : undefined}
      style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", cursor: canEdit ? "pointer" : "default", color: empty ? "#c0b5ae" : "inherit", ...style }}>
      {empty ? placeholder : (display != null ? display : value)}
    </span>
  );
}

const PIC_COLORS = ["#c4704a", "#27ae60", "#2980b9", "#8e44ad", "#e67e22", "#16a085"];
// Fixed, distinct colour per known PIC so no two teammates collide.
const PIC_FIXED = { king: "#c4704a", puteri: "#8e44ad", leon: "#2980b9", wilson: "#27ae60", angeline: "#e67e22", adam: "#16a085", eric: "#d6557b", justin: "#2f6fb0" };
const picColor = name => {
  const k = String(name || "").trim().toLowerCase();
  if (PIC_FIXED[k]) return PIC_FIXED[k];
  return PIC_COLORS[[...k].reduce((a, c) => a + c.charCodeAt(0), 0) % PIC_COLORS.length];
};
function fmtDeadline(d) {
  if (!d) return "";
  const dt = new Date(d);
  return isNaN(dt) ? d : dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function RocksPage({ currentUser, isAdmin }) {
  const [board, setBoard] = useState(null);      // null = loading
  const [tableMissing, setTableMissing] = useState(false);
  const [audit, setAudit] = useState([]);
  const [showAudit, setShowAudit] = useState(false);
  const [auditMissing, setAuditMissing] = useState(false);
  const [archives, setArchives] = useState([]);
  const [archiveMissing, setArchiveMissing] = useState(false);
  const [openArchive, setOpenArchive] = useState(null);
  const saveTimer = useRef(null);
  const canManage = isAdmin;                       // admin/supervisor
  const canProgress = true;                        // any logged-in user
  const missingTable = e => /does not exist|PGRST205|42P01|find the table|schema cache/i.test((e?.message || "") + " " + (e?.code || ""));

  useEffect(() => { load(); loadAudit(); loadArchives(); return () => clearTimeout(saveTimer.current); }, []);

  async function load() {
    const { data, error } = await supabase.from("rocks_board").select("data").eq("id", 1).maybeSingle();
    if (error) {
      if (missingTable(error)) { setTableMissing(true); return; }
      console.error("[rocks load]", error);
    }
    if (data && data.data && Array.isArray(data.data.categories)) { setBoard(data.data); return; }
    const seed = JSON.parse(JSON.stringify(DEFAULT_ROCKS));
    setBoard(seed);
    await supabase.from("rocks_board").upsert({ id: 1, data: seed }, { onConflict: "id" });
  }

  async function loadAudit() {
    const { data, error } = await supabase.from("rocks_audit").select("*").order("created_at", { ascending: false }).limit(150);
    if (error) { if (missingTable(error)) setAuditMissing(true); else console.error("[rocks audit load]", error); return; }
    if (data) setAudit(data);
  }
  async function logRock(detail) {
    const { data, error } = await supabase.from("rocks_audit").insert({ detail, user_id: currentUser?.id ?? null, user_name: currentUser?.name ?? null }).select().single();
    if (error) { if (missingTable(error)) setAuditMissing(true); else console.error("[rocks audit]", error); return; }
    if (data) setAudit(prev => [data, ...prev]);
  }
  async function loadArchives() {
    const { data, error } = await supabase.from("rocks_archive").select("*").order("created_at", { ascending: false }).limit(200);
    if (error) { if (missingTable(error)) setArchiveMissing(true); else console.error("[rocks archive load]", error); return; }
    if (data) setArchives(data);
  }
  async function archiveTask(catId, rock) {
    if (!window.confirm("Congrats on landing your task! Proceed to log this into our Task Complete Archives")) return;
    const base = { task: rock.item, dept: catOf(catId).name, user_id: currentUser?.id ?? null, user_name: currentUser?.name ?? null };
    let { data, error } = await supabase.from("rocks_archive").insert({ ...base, details: rock }).select().single();
    if (error && /details|column|PGRST204|42703/i.test((error.message || "") + " " + (error.code || ""))) {
      // `details` column not added yet — fall back to a summary-only insert.
      ({ data, error } = await supabase.from("rocks_archive").insert(base).select().single());
    }
    if (error) { if (missingTable(error)) { setArchiveMissing(true); setShowAudit(true); alert("Archive table isn't set up yet — see the Audit Trail panel for the one-time SQL."); } else { alert("Archive failed: " + error.message); } return; }
    if (data) setArchives(prev => [data, ...prev]);
    // Remove the line from its department — it now lives in the Complete Archives.
    persist({ ...board, categories: board.categories.map(c => c.id !== catId ? c : { ...c, rocks: c.rocks.filter(r => r.id !== rock.id) }) });
    logRock(`completed & archived "${rockClip(rock.item)}" to Task Complete Archives`);
  }

  function persist(next) {
    setBoard(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const { error } = await supabase.from("rocks_board").upsert({ id: 1, data: next, updated_at: new Date().toISOString() }, { onConflict: "id" });
      if (error) console.error("[rocks save]", error);
    }, 300);
  }

  const catOf = id => board.categories.find(c => c.id === id) || {};
  const rockOf = (catId, rockId) => (catOf(catId).rocks || []).find(r => r.id === rockId) || {};

  const setHeader = (field, v) => { persist({ ...board, header: { ...board.header, [field]: v } }); logRock(`updated header · ${field}`); };
  const setRock = (catId, rockId, field, v) => {
    const item = rockOf(catId, rockId).item;
    persist({ ...board, categories: board.categories.map(c => c.id !== catId ? c : { ...c, rocks: c.rocks.map(r => r.id !== rockId ? r : { ...r, [field]: v }) }) });
    logRock(`updated ${ROCKS_FIELD_LABEL[field] || field} on "${rockClip(item)}"`);
  };
  const setStatus = (catId, rockId, status) => {
    const item = rockOf(catId, rockId).item;
    persist({ ...board, categories: board.categories.map(c => c.id !== catId ? c : { ...c, rocks: c.rocks.map(r => r.id !== rockId ? r : { ...r, status }) }) });
    logRock(status ? `marked "${rockClip(item)}" as ${ROCK_STATUS[status].label}` : `cleared status on "${rockClip(item)}"`);
  };
  const renameCategory = (catId, name) => { const old = catOf(catId).name; persist({ ...board, categories: board.categories.map(c => c.id !== catId ? c : { ...c, name }) }); if (name && name !== old) logRock(`renamed department "${old}" → "${name}"`); };
  const addRock = catId => { persist({ ...board, categories: board.categories.map(c => c.id !== catId ? c : { ...c, rocks: [...c.rocks, { id: rrid(), item: "New rock", notes: "", pic: "", deadline: "", energy: "", updates: "", remarks: "" }] }) }); logRock(`added a rock to ${catOf(catId).name}`); };
  const deleteRock = (catId, rockId, item) => { if (window.confirm(`Delete rock "${item || "Untitled"}"?`)) { persist({ ...board, categories: board.categories.map(c => c.id !== catId ? c : { ...c, rocks: c.rocks.filter(r => r.id !== rockId) }) }); logRock(`deleted rock "${rockClip(item)}" from ${catOf(catId).name}`); } };
  const addCategory = () => { persist({ ...board, categories: [...board.categories, { id: rrid(), name: "New Category", rocks: [] }] }); logRock("added a new department"); };
  const deleteCategory = (catId, name, n) => { if (window.confirm(`Delete department "${name}" and its ${n} rock(s)?`)) { persist({ ...board, categories: board.categories.filter(c => c.id !== catId) }); logRock(`deleted department "${name}" (${n} rock${n === 1 ? "" : "s"})`); } };

  if (tableMissing) {
    return (
      <div style={{ background: "#fff", borderRadius: 16, padding: "28px 30px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", maxWidth: 680 }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: "#3a2a1a", marginTop: 0 }}>🪨 One-time setup</h2>
        <p style={{ color: "#7a6a5a", fontSize: 14, lineHeight: 1.6 }}>The Rocks board needs its tables. Open <strong>Supabase → SQL Editor</strong>, run this once, then reload:</p>
        <pre style={{ background: "#faf7f3", border: "1px solid #ece3da", borderRadius: 8, padding: "12px 14px", fontSize: 12, overflowX: "auto", whiteSpace: "pre", color: "#5a4a3a" }}>{ROCKS_SQL + "\n\n" + ROCKS_AUDIT_SQL + "\n\n" + ROCKS_ARCHIVE_SQL}</pre>
      </div>
    );
  }
  if (!board) return <div style={{ color: "#9a8a7a", padding: 40 }}>Loading board…</div>;

  const H = board.header || {};
  const fieldLabel = { fontSize: 11, fontWeight: 700, color: "#9a8a7a", textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 3 };

  return (
    <div>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", gap: 10, marginBottom: 6 }}>
        <h2 style={{ fontSize: 22, fontWeight: 700, color: "#3a2a1a", margin: 0 }}>🪨 30-Day Rocks</h2>
      </div>
      <p style={{ color: "#9a8a7a", fontSize: 13, marginBottom: 20 }}>
        Quarterly priorities. {canManage ? "Double-click any field to edit." : "Double-click the Updates / Progression cell to add an update."}
      </p>

      {/* ── HEADER BLOCK ── */}
      <div style={{ background: "#fff", borderRadius: 16, padding: "18px 22px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", marginBottom: 22, borderLeft: "4px solid #c4704a" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, marginBottom: 14 }}>
          <div><div style={fieldLabel}>Theme of 2026</div><div style={{ fontSize: 15, fontWeight: 600, color: "#3a2a1a" }}><Editable value={H.theme} canEdit={canManage} placeholder="Set theme…" onSave={v => setHeader("theme", v)} /></div></div>
          <div><div style={fieldLabel}>Break Even (BEP)</div><div style={{ fontSize: 15, fontWeight: 600, color: "#3a2a1a" }}><Editable value={H.bep} canEdit={canManage} onSave={v => setHeader("bep", v)} /></div></div>
          <div><div style={fieldLabel}>Goal</div><div style={{ fontSize: 15, fontWeight: 700, color: "#27ae60" }}><Editable value={H.goal} canEdit={canManage} onSave={v => setHeader("goal", v)} /></div></div>
        </div>
        <div style={fieldLabel}>Rules</div>
        <div style={{ fontSize: 13, color: "#5a4a3a", lineHeight: 1.6 }}><Editable value={H.rules} canEdit={canManage} multiline placeholder="House rules…" onSave={v => setHeader("rules", v)} /></div>
      </div>

      {/* ── ROCKS TABLE ── */}
      {(() => {
        const COLS = [
          { key: "item",     label: "Items",                         w: 230, multiline: true,  manage: true },
          { key: "notes",    label: "Notes (what success looks like)", w: 250, multiline: true,  manage: true },
          { key: "pic",      label: "PIC",                           w: 90,  multiline: false, manage: true },
          { key: "deadline", label: "Est. Deadline",                 w: 130, multiline: false, manage: true },
          { key: "updates",  label: "Updates / Progression",         w: 270, multiline: true,  manage: false },
          { key: "remarks",  label: "Remarks",                       w: 170, multiline: true,  manage: true },
        ];
        const STATUS_W = 80, ARCHIVE_W = 64;
        const totalCols = COLS.length + 2 + (canManage ? 1 : 0); // +2 for Status & Archive
        const th = { padding: "10px 12px", textAlign: "left", fontSize: 11, fontWeight: 700, color: "#9a8a7a", textTransform: "uppercase", letterSpacing: 0.4, borderBottom: "2px solid #f0ebe4", whiteSpace: "nowrap" };
        const td = { padding: "10px 12px", fontSize: 13, color: "#3a2a1a", verticalAlign: "top", borderBottom: "1px solid #f5f0ec", lineHeight: 1.5 };
        const StatusDots = ({ rock, catId }) => (
          <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
            {ROCK_STATUS_ORDER.map(k => {
              const on = rock.status === k, col = ROCK_STATUS[k].color;
              return <button key={k} title={ROCK_STATUS[k].label} disabled={!canProgress}
                onClick={() => setStatus(catId, rock.id, on ? "" : k)}
                style={{ width: 16, height: 16, borderRadius: "50%", padding: 0, background: on ? col : "transparent", border: `2px solid ${col}`, opacity: on ? 1 : 0.35, cursor: canProgress ? "pointer" : "default" }} />;
            })}
          </div>
        );
        return (
          <div style={{ background: "#fff", borderRadius: 16, boxShadow: "0 2px 12px rgba(0,0,0,0.06)", overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
            <table style={{ borderCollapse: "collapse", width: "100%", minWidth: COLS.reduce((s, c) => s + c.w, 0) + STATUS_W + ARCHIVE_W + (canManage ? 44 : 0) }}>
              <thead>
                <tr>
                  <th style={{ ...th, minWidth: STATUS_W }}>Status</th>
                  {COLS.map(c => <th key={c.key} style={{ ...th, minWidth: c.w }}>{c.label}</th>)}
                  <th style={{ ...th, minWidth: ARCHIVE_W, textAlign: "center" }}>Done</th>
                  {canManage && <th style={{ ...th, minWidth: 44 }} />}
                </tr>
              </thead>
              <tbody>
                {board.categories.map((cat, ci) => { const dc = deptColor(ci); return (
                  <Fragment key={cat.id}>
                    <tr>
                      <td colSpan={totalCols} style={{ background: dc.bg, padding: "10px 12px", borderBottom: `1px solid ${dc.accent}22`, borderTop: `1px solid ${dc.accent}22`, borderLeft: `4px solid ${dc.accent}` }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          <span style={{ width: 7, height: 7, borderRadius: "50%", background: dc.accent }} />
                          <span style={{ fontSize: 13, fontWeight: 800, color: dc.accent, textTransform: "uppercase", letterSpacing: 0.5 }}>
                            <Editable value={cat.name} canEdit={canManage} onSave={v => renameCategory(cat.id, v)} style={{ color: dc.accent }} editStyle={{ fontWeight: 800 }} />
                          </span>
                          <span style={{ fontSize: 11, color: dc.accent, background: `${dc.accent}1a`, borderRadius: 99, padding: "1px 8px", fontWeight: 700 }}>{cat.rocks.length}</span>
                          {canManage && <button title="Delete department" onClick={() => deleteCategory(cat.id, cat.name, cat.rocks.length)} style={{ border: "none", background: "none", cursor: "pointer", color: dc.accent, opacity: 0.6, fontSize: 13, marginLeft: 4 }}>✕</button>}
                        </span>
                      </td>
                    </tr>
                    {cat.rocks.map(r => { const st = ROCK_STATUS[r.status]; const dropped = r.status === "dropped"; return (
                      <tr key={r.id} style={st ? { background: st.color + "0d" } : {}}>
                        <td style={{ ...td, background: st ? st.color + "0d" : undefined, borderLeft: `4px solid ${st ? st.color : "transparent"}` }}>
                          <StatusDots rock={r} catId={cat.id} />
                        </td>
                        {COLS.map(c => {
                          const editable = c.manage ? canManage : canProgress;
                          let content;
                          if (c.key === "pic") {
                            content = <span style={{ display: "inline-block", fontSize: 12, fontWeight: 700, color: "#fff", background: picColor(r.pic), borderRadius: 99, padding: "2px 9px" }}>
                              <Editable value={r.pic} canEdit={canManage} placeholder="PIC" onSave={v => setRock(cat.id, r.id, "pic", v)} style={{ color: "#fff" }} editStyle={{ width: 80, color: "#3a2a1a" }} />
                            </span>;
                          } else if (c.key === "deadline") {
                            content = canManage
                              ? <Editable value={r.deadline} display={fmtDeadline(r.deadline)} canEdit type="date" placeholder="set date" onSave={v => setRock(cat.id, r.id, "deadline", v)} editStyle={{ width: 140 }} />
                              : <span style={{ whiteSpace: "nowrap" }}>{fmtDeadline(r.deadline) || "—"}</span>;
                          } else {
                            content = <Editable value={r[c.key]} canEdit={editable} multiline={c.multiline}
                              placeholder={c.key === "updates" ? "Add update…" : editable ? "—" : "—"}
                              onSave={v => setRock(cat.id, r.id, c.key, v)}
                              style={c.key === "item" ? { fontWeight: 600, ...(dropped ? { textDecoration: "line-through", color: "#b0a09a" } : {}) } : c.key === "updates" ? {} : { color: "#5a4a3a" }} />;
                          }
                          return <td key={c.key} style={{ ...td, ...(c.key === "updates" ? { background: "#fffdf9" } : {}) }}>{content}</td>;
                        })}
                        <td style={{ ...td, textAlign: "center" }}>
                          <button title="Mark done & archive" disabled={!canProgress} onClick={() => archiveTask(cat.id, r)} style={{ border: "none", background: "none", cursor: canProgress ? "pointer" : "default", fontSize: 17, lineHeight: 1, padding: 2 }}>✅</button>
                        </td>
                        {canManage && <td style={{ ...td, textAlign: "center" }}><button title="Delete rock" onClick={() => deleteRock(cat.id, r.id, r.item)} style={{ border: "none", background: "none", cursor: "pointer", color: "#c0b5ae", fontSize: 13 }}>🗑</button></td>}
                      </tr>
                    ); })}
                    {canManage && (
                      <tr>
                        <td colSpan={totalCols} style={{ padding: "8px 12px", borderBottom: "1px solid #f5f0ec" }}>
                          <button onClick={() => addRock(cat.id)} style={{ background: "none", border: "none", cursor: "pointer", color: "#7a6a5a", fontSize: 13, fontWeight: 600, padding: 0 }}>+ Add rock</button>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ); })}
              </tbody>
            </table>
          </div>
      )})()}
      <div style={{ height: 16 }} />

      {canManage && <button onClick={addCategory} style={{ background: "#c4704a", color: "#fff", border: "none", borderRadius: 8, padding: "9px 18px", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>+ Add department</button>}

      {/* AUDIT TRAIL */}
      <div style={{ background: "#fff", borderRadius: 16, padding: "18px 22px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", marginTop: 22 }}>
        <button onClick={() => setShowAudit(s => !s)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15, fontWeight: 700, color: "#3a2a1a", padding: 0, display: "flex", alignItems: "center", gap: 8 }}>
          🕒 Audit Trail <span style={{ fontSize: 12, color: "#9a8a7a", fontWeight: 400 }}>({audit.length})</span>
          <span style={{ fontSize: 12, color: "#c4704a" }}>{showAudit ? "▲ hide" : "▼ show"}</span>
        </button>
        {showAudit && (
          <div style={{ marginTop: 14 }}>
            {auditMissing ? (
              <div style={{ color: "#7a6a5a", fontSize: 13, lineHeight: 1.6 }}>
                The audit trail needs a table. Run this once in <strong>Supabase → SQL Editor</strong>, then reload:
                <pre style={{ background: "#faf7f3", border: "1px solid #ece3da", borderRadius: 8, padding: "12px 14px", fontSize: 11.5, overflowX: "auto", whiteSpace: "pre", color: "#5a4a3a", marginTop: 10 }}>{ROCKS_AUDIT_SQL}</pre>
              </div>
            ) : audit.length === 0 ? (
              <div style={{ color: "#9a8a7a", fontSize: 13 }}>No edits recorded yet.</div>
            ) : audit.map(a => (
              <div key={a.id} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "baseline", padding: "8px 0", borderBottom: "1px solid #f8f5f2", fontSize: 12.5 }}>
                <span style={{ fontWeight: 700, color: "#3a2a1a" }}>{a.user_name || "—"}</span>
                <span style={{ color: "#7a6a5a" }}>{a.detail}</span>
                <span style={{ marginLeft: "auto", color: "#b0a294", fontSize: 11 }}>{budgetAuditTime(a.created_at)}</span>
              </div>
            ))}

            {/* ── Task Complete Archives ── */}
            <div style={{ marginTop: 22, paddingTop: 16, borderTop: "2px solid #f0ebe4" }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#27ae60", marginBottom: 10 }}>🏆 Task Complete Archives <span style={{ fontSize: 12, color: "#9a8a7a", fontWeight: 400 }}>({archives.length})</span></div>
              {archiveMissing ? (
                <div style={{ color: "#7a6a5a", fontSize: 13, lineHeight: 1.6 }}>
                  The archive needs a table. Run this once in <strong>Supabase → SQL Editor</strong>, then reload:
                  <pre style={{ background: "#faf7f3", border: "1px solid #ece3da", borderRadius: 8, padding: "12px 14px", fontSize: 11.5, overflowX: "auto", whiteSpace: "pre", color: "#5a4a3a", marginTop: 10 }}>{ROCKS_ARCHIVE_SQL}</pre>
                </div>
              ) : archives.length === 0 ? (
                <div style={{ color: "#9a8a7a", fontSize: 13 }}>No tasks archived yet — hit the ✅ on a completed rock.</div>
              ) : archives.map(a => {
                const d = a.details || {};
                const hasDetails = d && (d.notes || d.pic || d.deadline || d.updates || d.remarks);
                const open = openArchive === a.id;
                return (
                  <div key={a.id} style={{ borderBottom: "1px solid #f8f5f2" }}>
                    <div onClick={() => hasDetails && setOpenArchive(open ? null : a.id)}
                      style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "baseline", padding: "8px 0", fontSize: 12.5, cursor: hasDetails ? "pointer" : "default" }}>
                      <span>✅</span>
                      <span style={{ fontWeight: 700, color: "#3a2a1a" }}>{a.task}</span>
                      {a.dept && <span style={{ fontSize: 11, color: "#7a6a5a", background: "#f0ebe4", borderRadius: 99, padding: "1px 8px" }}>{a.dept}</span>}
                      <span style={{ color: "#9a8a7a" }}>· by {a.user_name || "—"}</span>
                      {hasDetails && <span style={{ fontSize: 11, color: "#c4704a", fontWeight: 600 }}>{open ? "▲ hide details" : "▼ view details"}</span>}
                      <span style={{ marginLeft: "auto", color: "#b0a294", fontSize: 11 }}>{budgetAuditTime(a.created_at)}</span>
                    </div>
                    {open && hasDetails && (
                      <div style={{ background: "#faf7f3", borderRadius: 8, padding: "12px 14px", margin: "2px 0 10px", fontSize: 12.5, color: "#5a4a3a", lineHeight: 1.6 }}>
                        {d.pic && <div><strong style={{ color: "#7a6a5a" }}>PIC:</strong> {d.pic}</div>}
                        {d.deadline && <div><strong style={{ color: "#7a6a5a" }}>Est. Deadline:</strong> {fmtDeadline(d.deadline)}</div>}
                        {d.notes && <div style={{ marginTop: 4 }}><strong style={{ color: "#7a6a5a" }}>What success looks like:</strong><br />{d.notes}</div>}
                        {d.updates && <div style={{ marginTop: 4 }}><strong style={{ color: "#7a6a5a" }}>Updates / Progression:</strong><br />{d.updates}</div>}
                        {d.remarks && <div style={{ marginTop: 4 }}><strong style={{ color: "#7a6a5a" }}>Remarks:</strong> {d.remarks}</div>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function DashboardPage({ currentUser, users, leaveRequests, checklists, sales, setSales, isAdmin, setPage, onLeaveAction }) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();
  const currentMonthName = MONTHS[currentMonthIdx];

  // Only the superadmin (admin role) may edit monthly targets — not supervisors.
  const isSuperAdmin = currentUser.role === "admin";
  const [editingTargetMonth, setEditingTargetMonth] = useState(null);
  const [targetDraft, setTargetDraft] = useState("");

  function startEditTarget(row) {
    setEditingTargetMonth(row.m);
    setTargetDraft(String(row.target ?? ""));
  }

  async function saveTarget(row) {
    setEditingTargetMonth(null);
    const newTarget = Number(targetDraft);
    if (!Number.isFinite(newTarget) || newTarget === row.target) return;
    if (row.id) {
      const { error } = await supabase.from("sales_targets").update({ target: newTarget }).eq("id", row.id);
      if (error) { alert("Save failed: " + error.message); return; }
      setSales(prev => prev.map(s => s.id !== row.id ? s : { ...s, target: newTarget }));
    } else {
      // No DB row for this month yet — create one for the current year.
      const { data, error } = await supabase.from("sales_targets")
        .insert({ month: row.m, year: currentYear, target: newTarget, achieved: 0 })
        .select().single();
      if (error) { alert("Save failed: " + error.message); return; }
      setSales(prev => [...prev, mapSales(data)]);
    }
  }
  const pendingLeave = leaveRequests.filter(l => l.status === "Pending" && (isAdmin || l.userId === currentUser.id));
  // Exclude admins from Team Integrity grid — only supervisors and staff
  const staffList = users.filter(u => u.role !== "admin");

  // ── Previous month (for Team Integrity Overview) ──
  const prevMonthIdx = currentMonthIdx === 0 ? 11 : currentMonthIdx - 1;
  const prevYear = currentMonthIdx === 0 ? currentYear - 1 : currentYear;
  const prevMonthKey = `${prevYear}-${String(prevMonthIdx + 1).padStart(2, "0")}`;
  const prevMonthName = MONTHS[prevMonthIdx];

  // ── Sales calculations ──
  const currentSales = sales.find(s => s.month === currentMonthName);
  const monthTarget = currentSales?.target || 500000;
  const currentAchieved = currentSales?.achieved || 0;
  const currentRemaining = Math.max(0, monthTarget - currentAchieved);
  const currentPct = monthTarget > 0 ? Math.min(Math.round((currentAchieved / monthTarget) * 100), 100) : 0;
  const hitTarget = currentAchieved >= monthTarget && currentAchieved > 0;
  const salesColor = currentPct >= 90 ? "#27ae60" : currentPct >= 50 ? "#f39c12" : "#e74c3c";
  const salesBg   = currentPct >= 90 ? "#eafaf1" : currentPct >= 50 ? "#fff8e6" : "#fdf0f0";

  // ── Year-to-date ──
  const ytdRows = sales.filter(s => {
    const mIdx = MONTHS.indexOf(s.month);
    return mIdx <= currentMonthIdx;
  });
  const ytdTarget   = ytdRows.reduce((sum, s) => sum + s.target, 0);
  const ytdAchieved = ytdRows.reduce((sum, s) => sum + s.achieved, 0);
  const ytdPct      = ytdTarget > 0 ? Math.min(Math.round((ytdAchieved / ytdTarget) * 100), 100) : 0;
  const ytdColor    = ytdPct >= 90 ? "#27ae60" : ytdPct >= 50 ? "#f39c12" : "#e74c3c";
  const ytdHit      = ytdRows.filter(s => s.achieved >= s.target && s.achieved > 0).length;
  const ytdMissed   = ytdRows.filter((s, i) => {
    const mIdx = MONTHS.indexOf(s.month);
    return mIdx < currentMonthIdx && s.achieved < s.target;
  }).length;

  // ── All 12 months for breakdown table ──
  const allMonths = MONTHS.map((m, i) => {
    const row     = sales.find(s => s.month === m);
    const isPast  = i < currentMonthIdx;
    const isCurr  = i === currentMonthIdx;
    const isFuture = i > currentMonthIdx;
    const target   = row?.target || 500000;
    const achieved = row?.achieved || 0;
    const pctVal   = target > 0 && achieved > 0 ? Math.round((achieved / target) * 100) : 0;
    const hit      = achieved >= target && achieved > 0;
    let statusIcon, statusLabel, statusColor;
    if (isFuture)     { statusIcon = "⏳"; statusLabel = "Upcoming";    statusColor = "#b0a09a"; }
    else if (isCurr)  { statusIcon = "🔄"; statusLabel = "In Progress"; statusColor = "#3498db"; }
    else if (hit)     { statusIcon = "✅"; statusLabel = "Hit";         statusColor = "#27ae60"; }
    else              { statusIcon = "❌"; statusLabel = "Missed";      statusColor = "#e74c3c"; }
    return { m, id: row?.id, target, achieved, pctVal, hit, isPast, isCurr, isFuture, statusIcon, statusLabel, statusColor };
  });

  const totalTarget   = allMonths.reduce((sum, r) => sum + r.target, 0);
  const totalAchieved = allMonths.reduce((sum, r) => sum + r.achieved, 0);
  const totalPct      = totalTarget > 0 && totalAchieved > 0 ? Math.round((totalAchieved / totalTarget) * 100) : 0;
  const totalColor    = totalPct >= 90 ? "#27ae60" : totalPct >= 50 ? "#f39c12" : "#e74c3c";

  const SmallCard = ({ title, children, accent, onClick }) => (
    <div onClick={onClick} style={{ background: "#fff", borderRadius: 16, padding: "22px 24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", borderLeft: `4px solid ${accent}`, cursor: onClick ? "pointer" : "default", transition: "transform 0.15s, box-shadow 0.15s" }}
      onMouseEnter={e => { if(onClick) { e.currentTarget.style.transform="translateY(-2px)"; e.currentTarget.style.boxShadow="0 6px 20px rgba(0,0,0,0.1)"; }}}
      onMouseLeave={e => { e.currentTarget.style.transform="none"; e.currentTarget.style.boxShadow="0 2px 12px rgba(0,0,0,0.06)"; }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: "#9a8a7a", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 8 }}>{title}</div>
      {children}
    </div>
  );

  return (
    <div>
      {/* Greeting */}
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700, color: "#3a2a1a", margin: 0, fontFamily: SF_PRO }}>
          Good {now.getHours() < 12 ? "morning" : now.getHours() < 17 ? "afternoon" : "evening"}, {currentUser.name.split(" ")[0]} 👋
        </h1>
        <div style={{ color: "#9a8a7a", fontSize: 14, marginTop: 4 }}>
          {now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        </div>
      </div>

      <LiveCashIndicator onOpen={() => setPage("traffic")} />

      {/* ══════════════════════════════════════════════════
          HERO: SALES SECTION
      ══════════════════════════════════════════════════ */}
      <div style={{ marginBottom: 32 }}>

        {/* A) Current Month Hero Card */}
        <div style={{ background: "#fff", borderRadius: 20, padding: "28px 32px", boxShadow: "0 4px 24px rgba(0,0,0,0.08)", marginBottom: 16, border: `2px solid ${salesColor}30`, position: "relative", overflow: "hidden" }}>
          {/* Subtle tinted accent strip */}
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 4, background: salesColor, borderRadius: "20px 20px 0 0" }} />

          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: 20, marginBottom: 24 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#9a8a7a", textTransform: "uppercase", letterSpacing: 1, marginBottom: 6 }}>
                Sales Performance
              </div>
              <div style={{ fontSize: 22, fontWeight: 700, color: "#3a2a1a", fontFamily: SF_PRO }}>
                {currentMonthName} {currentYear}
              </div>
              {hitTarget && (
                <div style={{ marginTop: 8, fontSize: 14, fontWeight: 700, color: "#27ae60" }}>
                  🎯 Target Hit! Congratulations!
                </div>
              )}
            </div>

            {/* Big bold percentage */}
            <div style={{ background: salesBg, borderRadius: 20, padding: "16px 28px", textAlign: "center", minWidth: 130 }}>
              <div style={{ fontSize: 58, fontWeight: 800, color: salesColor, lineHeight: 1, fontFamily: SF_PRO, letterSpacing: "-2px" }}>
                {currentPct}<span style={{ fontSize: 26, letterSpacing: 0 }}>%</span>
              </div>
              <div style={{ fontSize: 11, fontWeight: 600, color: "#9a8a7a", marginTop: 4, textTransform: "uppercase", letterSpacing: 0.5 }}>
                achieved
              </div>
            </div>
          </div>

          {/* Stats row */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 14, marginBottom: 22 }}>
            {[
              { label: "Target", value: `RM ${monthTarget.toLocaleString()}`, color: "#3a2a1a" },
              { label: "Achieved", value: `RM ${currentAchieved.toLocaleString()}`, color: salesColor },
              { label: "Remaining", value: currentRemaining > 0 ? `RM ${currentRemaining.toLocaleString()}` : "None 🎉", color: currentRemaining > 0 ? "#e74c3c" : "#27ae60" },
            ].map(stat => (
              <div key={stat.label} style={{ background: "#faf7f3", borderRadius: 12, padding: "14px 16px" }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: "#9a8a7a", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>{stat.label}</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: stat.color, fontFamily: SF_PRO }}>{stat.value}</div>
              </div>
            ))}
          </div>

          {/* Progress bar */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 12, color: "#9a8a7a", fontWeight: 600 }}>Progress to target</span>
              <span style={{ fontSize: 12, fontWeight: 700, color: salesColor }}>{currentPct}%</span>
            </div>
            <div style={{ background: "#ede8e3", borderRadius: 99, height: 12, overflow: "hidden" }}>
              <div style={{ width: `${currentPct}%`, height: "100%", background: salesColor, borderRadius: 99, transition: "width 0.6s ease" }} />
            </div>
          </div>
        </div>

        {/* B) Year-to-Date Summary */}
        <div style={{ background: "#fff", borderRadius: 16, padding: "20px 24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#9a8a7a", textTransform: "uppercase", letterSpacing: 1, marginBottom: 16 }}>
            Year-to-Date Summary — {currentYear}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 16, marginBottom: 16 }}>
            {[
              { label: "Total Target",   value: `RM ${ytdTarget.toLocaleString()}`,   color: "#3a2a1a" },
              { label: "Total Achieved", value: `RM ${ytdAchieved.toLocaleString()}`, color: ytdColor },
              { label: "Overall %",      value: `${ytdPct}%`,                          color: ytdColor },
              { label: "Months Hit",     value: `${ytdHit} hit`,                       color: "#27ae60",
                sub: ytdMissed > 0 ? `${ytdMissed} missed` : null },
            ].map(stat => (
              <div key={stat.label}>
                <div style={{ fontSize: 11, color: "#9a8a7a", fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>{stat.label}</div>
                <div style={{ fontSize: 17, fontWeight: 700, color: stat.color, fontFamily: SF_PRO }}>{stat.value}</div>
                {stat.sub && <div style={{ fontSize: 12, color: "#e74c3c", marginTop: 2 }}>{stat.sub}</div>}
              </div>
            ))}
          </div>
          <div style={{ background: "#ede8e3", borderRadius: 99, height: 8, overflow: "hidden" }}>
            <div style={{ width: `${ytdPct}%`, height: "100%", background: ytdColor, borderRadius: 99, transition: "width 0.6s ease" }} />
          </div>
        </div>

        {/* C) Monthly Breakdown Table */}
        <div style={{ background: "#fff", borderRadius: 16, padding: "20px 24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#9a8a7a", textTransform: "uppercase", letterSpacing: 1, marginBottom: 16 }}>
            Monthly Breakdown — {currentYear}
          </div>
          <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 480 }}>
              <thead>
                <tr style={{ borderBottom: "2px solid #f0ebe4" }}>
                  {["Month", "Target", "Achieved", "%", "Status"].map((h, i) => (
                    <th key={h} style={{ textAlign: i === 0 ? "left" : i === 4 ? "center" : "right", padding: "8px 12px", color: "#9a8a7a", fontWeight: 700, fontSize: 11, textTransform: "uppercase", letterSpacing: 0.5, fontFamily: SF_PRO }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allMonths.map((r, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid #f8f5f2", background: r.isCurr ? "#fffbf5" : "transparent", opacity: r.isFuture ? 0.55 : 1 }}>
                    <td style={{ padding: "11px 12px", fontWeight: r.isCurr ? 700 : 400, color: r.isCurr ? "#c4704a" : "#3a2a1a" }}>
                      {r.m}
                      {r.isCurr && <span style={{ fontSize: 10, background: "#fde8d8", color: "#c4704a", borderRadius: 99, padding: "1px 6px", marginLeft: 6, fontWeight: 700 }}>NOW</span>}
                    </td>
                    <td style={{ padding: "11px 12px", textAlign: "right", color: "#3a2a1a" }}>
                      {editingTargetMonth === r.m ? (
                        <input
                          autoFocus type="number" value={targetDraft}
                          onChange={e => setTargetDraft(e.target.value)}
                          onBlur={() => saveTarget(r)}
                          onKeyDown={e => { if (e.key === "Enter") saveTarget(r); if (e.key === "Escape") setEditingTargetMonth(null); }}
                          style={{ width: 110, textAlign: "right", border: "1.5px solid #c4704a", borderRadius: 6, padding: "3px 6px", fontSize: 13, fontFamily: "inherit", outline: "none" }}
                        />
                      ) : isSuperAdmin ? (
                        <span onClick={() => startEditTarget(r)} title="Click to edit target"
                          style={{ cursor: "pointer", borderBottom: "1px dashed #cdbfb3" }}>
                          RM {r.target.toLocaleString()}
                        </span>
                      ) : (
                        <>RM {r.target.toLocaleString()}</>
                      )}
                    </td>
                    <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: r.achieved > 0 ? 600 : 400, color: r.isFuture ? "#b0a09a" : r.hit ? "#27ae60" : r.achieved > 0 ? "#e74c3c" : "#b0a09a" }}>
                      {r.isFuture ? "—" : `RM ${r.achieved.toLocaleString()}`}
                    </td>
                    <td style={{ padding: "11px 12px", textAlign: "right", fontWeight: 700, color: r.isFuture ? "#b0a09a" : r.pctVal >= 90 ? "#27ae60" : r.pctVal >= 50 ? "#f39c12" : r.pctVal > 0 ? "#e74c3c" : "#b0a09a" }}>
                      {r.isFuture || r.pctVal === 0 ? "—" : `${r.pctVal}%`}
                    </td>
                    <td style={{ padding: "11px 12px", textAlign: "center", color: r.statusColor, fontWeight: 600, fontSize: 13 }}>
                      {r.statusIcon} {r.statusLabel}
                    </td>
                  </tr>
                ))}
                {/* TOTAL row */}
                <tr style={{ borderTop: "2px solid #f0ebe4", background: "#faf7f3" }}>
                  <td style={{ padding: "12px 12px", fontWeight: 700, color: "#3a2a1a", fontFamily: SF_PRO }}>TOTAL</td>
                  <td style={{ padding: "12px 12px", textAlign: "right", fontWeight: 700, color: "#3a2a1a" }}>RM {totalTarget.toLocaleString()}</td>
                  <td style={{ padding: "12px 12px", textAlign: "right", fontWeight: 700, color: totalColor }}>RM {totalAchieved.toLocaleString()}</td>
                  <td style={{ padding: "12px 12px", textAlign: "right", fontWeight: 700, color: totalColor }}>{totalPct > 0 ? `${totalPct}%` : "—"}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════
          REST OF DASHBOARD
      ══════════════════════════════════════════════════ */}

      {/* Pending leave requests */}
      {pendingLeave.length > 0 && (
        <div style={{ background: "#fffbf5", border: "1.5px solid #fde8d8", borderRadius: 14, padding: "18px 22px", marginBottom: 22 }}>
          <div style={{ fontWeight: 700, color: "#c4704a", marginBottom: 12 }}>⏳ Pending Leave Requests {isAdmin && `(${pendingLeave.length})`}</div>
          {pendingLeave.map(l => {
            const u = users.find(u => u.id === l.userId);
            return (
              <div key={l.id} className="pending-item" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: "1px solid #f0ebe4" }}>
                <div>
                  {isAdmin && <span style={{ fontWeight: 600, color: "#5a4a3a" }}>{u?.name} · </span>}
                  <span style={{ color: "#7a6a5a" }}>{l.type} Leave · {l.days} day{l.days > 1 ? "s" : ""}</span>
                  <span style={{ color: "#9a8a7a", fontSize: 12 }}> · {l.from} to {l.to}</span>
                </div>
                {isAdmin ? (
                  <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                    <button type="button" onClick={() => onLeaveAction(l.id, "Approved")} style={{ background: "#2ecc71", color: "#fff", border: "none", borderRadius: 7, padding: "5px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>✓ Approve</button>
                    <button type="button" onClick={() => onLeaveAction(l.id, "Rejected")} style={{ background: "#e74c3c", color: "#fff", border: "none", borderRadius: 7, padding: "5px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>✕ Reject</button>
                  </div>
                ) : (
                  <span style={{ background: "#fff4e0", color: "#f39c12", fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 99 }}>Pending</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Admin: team integrity overview */}
      {isAdmin && (
        <TeamIntegritySection
          staffList={staffList}
          prevMonthKey={prevMonthKey}
          prevMonthName={prevMonthName}
          prevYear={prevYear}
          checklists={checklists}
        />
      )}
    </div>
  );
}

// ── LEAVE PAGE ────────────────────────────────────────────────────────────────

function LeavePage({ currentUser, users, setUsers, leaveRequests, setLeaveRequests, isAdmin, onLeaveAction }) {
  const [tab, setTab] = useState("apply");
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({ type: "Annual", from: today, to: today, reason: "" });
  const [msg, setMsg] = useState("");

  // Admin: record leave for staff
  const nonAdminUsers = users.filter(u => u.role !== "admin");
  const [recordForm, setRecordForm] = useState({ userId: "", type: "Annual", from: today, to: today, reason: "" });
  const [recordMsg, setRecordMsg] = useState("");

  // Admin: edit existing leave
  const [editingLeave, setEditingLeave] = useState(null);
  const [editLeaveVals, setEditLeaveVals] = useState({});

  function calcDays(from, to) {
    if (!from || !to) return 0;
    const d1 = new Date(from), d2 = new Date(to);
    return Math.max(0, Math.round((d2 - d1) / 86400000) + 1);
  }

  async function handleApply() {
    const days = calcDays(form.from, form.to);
    if (!form.from || !form.to || !form.reason) { setMsg("Please fill in all fields."); return; }
    if (days <= 0) { setMsg("End date must be on or after start date."); return; }

    const { data, error } = await supabase
      .from("leave_requests")
      .insert({ user_id: currentUser.id, type: form.type, from_date: form.from, to_date: form.to, days, reason: form.reason, status: "Pending" })
      .select().single();

    if (error) { setMsg("❌ Failed to submit. Please try again."); return; }
    setLeaveRequests(prev => [...prev, mapLeave(data)]);
    setMsg("✅ Leave application submitted successfully!");
    setForm({ type: "Annual", from: today, to: today, reason: "" });
  }

  async function handleRecord() {
    const uid = Number(recordForm.userId) || nonAdminUsers[0]?.id;
    if (!uid || !recordForm.from || !recordForm.to || !recordForm.reason) { setRecordMsg("Please fill in all fields."); return; }
    const days = calcDays(recordForm.from, recordForm.to);
    if (days <= 0) { setRecordMsg("End date must be on or after start date."); return; }
    const targetUser = users.find(u => u.id === uid);

    const { data, error } = await supabase
      .from("leave_requests")
      .insert({ user_id: uid, type: recordForm.type, from_date: recordForm.from, to_date: recordForm.to, days, reason: recordForm.reason, status: "Pending" })
      .select().single();

    if (error) { setRecordMsg("❌ Failed to record leave."); return; }
    setLeaveRequests(prev => [...prev, mapLeave(data)]);

    setRecordMsg(`✅ Leave recorded for ${targetUser?.name || "staff"}!`);
    setRecordForm(prev => ({ ...prev, from: today, to: today, reason: "" }));
  }

  function startEditLeave(l) {
    setEditingLeave(l.id);
    setEditLeaveVals({ type: l.type, from: l.from, to: l.to, reason: l.reason, status: l.status });
  }

  async function handleSaveEditLeave(l) {
    const days = calcDays(editLeaveVals.from, editLeaveVals.to);
    if (days <= 0) return;
    const { error } = await supabase.from("leave_requests").update({
      type: editLeaveVals.type, from_date: editLeaveVals.from, to_date: editLeaveVals.to,
      days, reason: editLeaveVals.reason, status: editLeaveVals.status,
    }).eq("id", l.id);
    if (!error) {
      setLeaveRequests(prev => prev.map(r => r.id !== l.id ? r : {
        ...r, type: editLeaveVals.type, from: editLeaveVals.from, to: editLeaveVals.to,
        days, reason: editLeaveVals.reason, status: editLeaveVals.status,
      }));
    }
    setEditingLeave(null);
  }

  async function handleDeleteLeave(id) {
    if (!window.confirm("Delete this leave request? This cannot be undone.")) return;
    const { error } = await supabase.from("leave_requests").delete().eq("id", id);
    if (!error) setLeaveRequests(prev => prev.filter(r => r.id !== id));
  }

  const myRequests = leaveRequests.filter(l => l.userId === currentUser.id);
  const allRequests = leaveRequests;
  const days = calcDays(form.from, form.to);
  const recordDays = calcDays(recordForm.from, recordForm.to);

  const TabBtn = ({ id, label }) => (
    <button onClick={() => setTab(id)} style={{ background: tab === id ? "#c4704a" : "#fff", color: tab === id ? "#fff" : "#7a6a5a", border: "1.5px solid " + (tab === id ? "#c4704a" : "#e8ddd5"), borderRadius: 8, padding: "7px 18px", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>{label}</button>
  );

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, color: "#3a2a1a", marginBottom: 24 }}>🌴 Leave Management</h2>

      <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        <TabBtn id="apply" label="Apply for Leave" />
        <TabBtn id="history" label="My History" />
        {isAdmin && <TabBtn id="all" label="All Requests" />}
        {isAdmin && <TabBtn id="record" label="Record for Staff" />}
      </div>

      {tab === "apply" && (
        <div className="leave-form" style={{ background: "#fff", borderRadius: 16, padding: "28px", maxWidth: 500, boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
          <div style={{ display: "grid", gap: 16 }}>
            <div>
              <label style={labelStyle}>Leave Type</label>
              <select value={form.type} onChange={e => setForm({...form, type: e.target.value})} style={inputStyle}>
                <option>Annual</option>
              </select>
            </div>
            <div className="date-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={labelStyle}>From</label>
                <input type="date" value={form.from} onChange={e => setForm({...form, from: e.target.value})} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>To</label>
                <input type="date" value={form.to} onChange={e => setForm({...form, to: e.target.value})} style={inputStyle} />
              </div>
            </div>
            {days > 0 && <div style={{ background: "#fde8d8", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#c4704a", fontWeight: 600 }}>📅 {days} day{days > 1 ? "s" : ""} selected</div>}
            <div>
              <label style={labelStyle}>Reason</label>
              <textarea value={form.reason} onChange={e => setForm({...form, reason: e.target.value})} rows={3} placeholder="Brief reason for leave..." style={{ ...inputStyle, resize: "vertical" }} />
            </div>
            {msg && <div style={{ color: msg.startsWith("✅") ? "#2ecc71" : "#e74c3c", fontSize: 13 }}>{msg}</div>}
            <button onClick={handleApply} style={{ background: "#c4704a", color: "#fff", border: "none", borderRadius: 10, padding: "12px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Submit Application</button>
          </div>
        </div>
      )}

      {tab === "history" && (
        <div>
          {myRequests.length === 0 ? <div style={{ color: "#9a8a7a", fontSize: 14 }}>No leave applications yet.</div> : (
            myRequests.map(l => <LeaveCard key={l.id} l={l} users={users} showUser={false} />)
          )}
        </div>
      )}

      {tab === "all" && isAdmin && (
        <div>
          {allRequests.length === 0 ? <div style={{ color: "#9a8a7a", fontSize: 14 }}>No applications yet.</div> : (
            allRequests.map(l =>
              editingLeave === l.id ? (
                <div key={l.id} style={{ background: "#fff", borderRadius: 12, padding: "18px 20px", marginBottom: 10, boxShadow: "0 2px 10px rgba(0,0,0,0.08)", border: "1.5px solid #c4704a" }}>
                  <div style={{ fontWeight: 700, color: "#c4704a", marginBottom: 14, fontSize: 14 }}>Edit Leave — {users.find(u => u.id === l.userId)?.name}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
                    <div>
                      <label style={labelStyle}>Type</label>
                      <select value={editLeaveVals.type} onChange={e => setEditLeaveVals({...editLeaveVals, type: e.target.value})} style={inputStyle}>
                        <option>Annual</option><option>Sick</option><option>Unpaid</option>
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>Status</label>
                      <select value={editLeaveVals.status} onChange={e => setEditLeaveVals({...editLeaveVals, status: e.target.value})} style={inputStyle}>
                        <option>Pending</option><option>Approved</option><option>Rejected</option>
                      </select>
                    </div>
                    <div>
                      <label style={labelStyle}>From</label>
                      <input type="date" value={editLeaveVals.from} onChange={e => setEditLeaveVals({...editLeaveVals, from: e.target.value})} style={inputStyle} />
                    </div>
                    <div>
                      <label style={labelStyle}>To</label>
                      <input type="date" value={editLeaveVals.to} onChange={e => setEditLeaveVals({...editLeaveVals, to: e.target.value})} style={inputStyle} />
                    </div>
                  </div>
                  <div style={{ marginBottom: 12 }}>
                    <label style={labelStyle}>Reason</label>
                    <textarea value={editLeaveVals.reason} onChange={e => setEditLeaveVals({...editLeaveVals, reason: e.target.value})} rows={2} style={{ ...inputStyle, resize: "vertical" }} />
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button onClick={() => handleSaveEditLeave(l)} style={{ background: "#c4704a", color: "#fff", border: "none", borderRadius: 8, padding: "8px 16px", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>Save Changes</button>
                    <button onClick={() => setEditingLeave(null)} style={{ background: "#f0ebe4", color: "#7a6a5a", border: "none", borderRadius: 8, padding: "8px 16px", cursor: "pointer", fontSize: 13 }}>Cancel</button>
                  </div>
                </div>
              ) : (
                <LeaveCard key={l.id} l={l} users={users} showUser={true} isAdmin={isAdmin} onAction={onLeaveAction}
                  onEdit={() => startEditLeave(l)} onDelete={() => handleDeleteLeave(l.id)} />
              )
            )
          )}
        </div>
      )}

      {tab === "record" && isAdmin && (
        <div className="leave-form" style={{ background: "#fff", borderRadius: 16, padding: "28px", maxWidth: 500, boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
          <div style={{ fontWeight: 700, color: "#3a2a1a", marginBottom: 16, fontSize: 15 }}>Record Leave on Behalf of Staff</div>
          <div style={{ display: "grid", gap: 16 }}>
            <div>
              <label style={labelStyle}>Staff Member</label>
              <select value={recordForm.userId || nonAdminUsers[0]?.id} onChange={e => setRecordForm({...recordForm, userId: Number(e.target.value)})} style={inputStyle}>
                {nonAdminUsers.map(u => <option key={u.id} value={u.id}>{u.name} ({u.title})</option>)}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Leave Type</label>
              <select value={recordForm.type} onChange={e => setRecordForm({...recordForm, type: e.target.value})} style={inputStyle}>
                <option>Annual</option><option>Sick</option><option>Unpaid</option>
              </select>
            </div>
            <div className="date-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={labelStyle}>From</label>
                <input type="date" value={recordForm.from} onChange={e => setRecordForm({...recordForm, from: e.target.value})} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>To</label>
                <input type="date" value={recordForm.to} onChange={e => setRecordForm({...recordForm, to: e.target.value})} style={inputStyle} />
              </div>
            </div>
            {recordDays > 0 && <div style={{ background: "#fde8d8", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#c4704a", fontWeight: 600 }}>📅 {recordDays} day{recordDays > 1 ? "s" : ""} selected</div>}
            <div>
              <label style={labelStyle}>Reason</label>
              <textarea value={recordForm.reason} onChange={e => setRecordForm({...recordForm, reason: e.target.value})} rows={3} placeholder="Brief reason..." style={{ ...inputStyle, resize: "vertical" }} />
            </div>
            {recordMsg && <div style={{ color: recordMsg.startsWith("✅") ? "#2ecc71" : "#e74c3c", fontSize: 13 }}>{recordMsg}</div>}
            <button onClick={handleRecord} style={{ background: "#c4704a", color: "#fff", border: "none", borderRadius: 10, padding: "12px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Record Leave</button>
          </div>
        </div>
      )}
    </div>
  );
}

function LeaveCard({ l, users, showUser, isAdmin, onAction, onEdit, onDelete }) {
  const u = users.find(u => u.id === l.userId);
  return (
    <div className="leave-card" style={{ background: "#fff", borderRadius: 12, padding: "16px 20px", marginBottom: 10, boxShadow: "0 1px 6px rgba(0,0,0,0.05)", display: "flex", justifyContent: "space-between", alignItems: "center", borderLeft: `4px solid ${statusColor(l.status)}` }}>
      <div>
        {showUser && <div style={{ fontWeight: 700, color: "#3a2a1a", marginBottom: 2 }}>{u?.name}</div>}
        <div style={{ fontSize: 13, color: "#5a4a3a" }}><strong>{l.type}</strong> · {l.days} day{l.days > 1 ? "s" : ""} · {l.from} → {l.to}</div>
        <div style={{ fontSize: 12, color: "#9a8a7a", marginTop: 2 }}>{l.reason}</div>
      </div>
      <div className="leave-card-actions" style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
        <span style={{ background: l.status === "Approved" ? "#eafaf1" : l.status === "Rejected" ? "#fdf0f0" : "#fff4e0", color: statusColor(l.status), fontSize: 12, fontWeight: 700, padding: "4px 12px", borderRadius: 99 }}>{l.status}</span>
        {isAdmin && l.status === "Pending" && (
          <>
            <button type="button" onClick={() => onAction(l.id, "Approved")} style={{ background: "#2ecc71", color: "#fff", border: "none", borderRadius: 7, padding: "5px 12px", cursor: "pointer", fontSize: 12 }}>✓ Approve</button>
            <button type="button" onClick={() => onAction(l.id, "Rejected")} style={{ background: "#e74c3c", color: "#fff", border: "none", borderRadius: 7, padding: "5px 12px", cursor: "pointer", fontSize: 12 }}>✕ Reject</button>
          </>
        )}
        {isAdmin && onEdit && (
          <button type="button" onClick={onEdit} style={{ background: "#f0ebe4", color: "#7a6a5a", border: "none", borderRadius: 7, padding: "5px 10px", cursor: "pointer", fontSize: 12 }}>✏️</button>
        )}
        {isAdmin && onDelete && (
          <button type="button" onClick={onDelete} style={{ background: "#fdf0f0", color: "#e74c3c", border: "none", borderRadius: 7, padding: "5px 10px", cursor: "pointer", fontSize: 12 }}>🗑</button>
        )}
      </div>
    </div>
  );
}

// ── CHECKLIST PAGE ────────────────────────────────────────────────────────────

function ChecklistPage({ currentUser, users, checklists, setChecklists, isAdmin }) {
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;
  const [selectedUser, setSelectedUser] = useState(currentUser.id);
  const [selectedMonth, setSelectedMonth] = useState(monthKey);
  const [tab, setTab] = useState("fill");

  // Only the founder (admin role) may view/edit other people's checklists and
  // set Director's Scoring. Supervisors & staff edit only their own current
  // month, plus their own previous month through the 7th of the new month.
  const isSuperAdmin = currentUser.role === "admin";
  const viewUserId = Number(isSuperAdmin ? selectedUser : currentUser.id);
  const cl = checklists[viewUserId]?.[selectedMonth] || { checks: {}, remarks: "", directorScore: null };
  const { canEdit, graceNote } = checklistMonthEditState({
    isAdmin: isSuperAdmin,
    isOwn: viewUserId === currentUser.id,
    selectedMonth,
    currentMonth: monthKey,
    today: now,
  });

  // Ref always points to latest checklists — prevents stale closure in async functions
  const checklistsRef = useRef(checklists);
  checklistsRef.current = checklists;

  // Local remarks state to avoid a DB write on every keystroke
  const [localRemarks, setLocalRemarks] = useState(cl.remarks || "");
  useEffect(() => { setLocalRemarks(cl.remarks || ""); }, [viewUserId, selectedMonth, cl.remarks]);

  // Local director score state
  const [localDirScore, setLocalDirScore] = useState(cl.directorScore ?? "");
  useEffect(() => { setLocalDirScore(cl.directorScore ?? ""); }, [viewUserId, selectedMonth, cl.directorScore]);

  // Save & Submit state
  const [saveStatus, setSaveStatus] = useState(null); // null | "saving" | "saved" | "error"
  const [lastSaved, setLastSaved] = useState(null);   // time string from last in-session save
  // Reset save status whenever user or month changes
  useEffect(() => { setSaveStatus(null); setLastSaved(null); }, [viewUserId, selectedMonth]);

  function toggle(id) {
    if (!canEdit) return;
    // Compute newChecks from current state — pure, no side-effects in updater
    const currentChecks = cl.checks || {};
    const newChecks = { ...currentChecks, [id]: !currentChecks[id] };
    setChecklists(prev => ({
      ...prev,
      [viewUserId]: {
        ...(prev[viewUserId] || {}),
        [selectedMonth]: { ...(prev[viewUserId]?.[selectedMonth] || { checks: {}, remarks: "" }), checks: newChecks },
      },
    }));
    // Save to Supabase in the background — no state update on complete
    supabase
      .from("checklist_submissions")
      .upsert(
        { user_id: Number(viewUserId), month_key: selectedMonth, checks: newChecks, remarks: cl.remarks || "", director_score: cl.directorScore ?? null },
        { onConflict: "user_id,month_key" }
      )
      .select()
      .then(({ data, error }) => {
        if (error) console.error("[toggle] Supabase save error:", error);
        else console.log("[toggle] saved ok, returned row:", data);
      });
  }

  async function saveRemarks() {
    if (localRemarks === (cl.remarks || "")) return;
    // Read latest checks from ref to avoid overwriting optimistic checkbox updates
    const latestChecks = checklistsRef.current[viewUserId]?.[selectedMonth]?.checks || {};
    const latestDirScore = checklistsRef.current[viewUserId]?.[selectedMonth]?.directorScore ?? null;
    await supabase
      .from("checklist_submissions")
      .upsert(
        { user_id: Number(viewUserId), month_key: selectedMonth, checks: latestChecks, remarks: localRemarks, director_score: latestDirScore },
        { onConflict: "user_id,month_key" }
      );
    // Use functional update so we never overwrite concurrent checkbox toggles
    setChecklists(prev => ({
      ...prev,
      [viewUserId]: {
        ...(prev[viewUserId] || {}),
        [selectedMonth]: { ...(prev[viewUserId]?.[selectedMonth] || { checks: {}, remarks: "", directorScore: null }), remarks: localRemarks },
      },
    }));
  }

  async function saveDirScore() {
    const newScore = localDirScore === "" ? null : Number(localDirScore);
    if (newScore === (cl.directorScore ?? null)) return;
    // Optimistic update first so all views (Dashboard, Bird's Eye View) reflect
    // the change immediately via the shared checklists state in App.
    setChecklists(prev => ({
      ...prev,
      [viewUserId]: {
        ...(prev[viewUserId] || {}),
        [selectedMonth]: { ...(prev[viewUserId]?.[selectedMonth] || { checks: {}, remarks: "", directorScore: null }), directorScore: newScore },
      },
    }));
    // Then persist to DB in the background
    const latestChecks = checklistsRef.current[viewUserId]?.[selectedMonth]?.checks || {};
    const latestRemarks = checklistsRef.current[viewUserId]?.[selectedMonth]?.remarks || "";
    const { error } = await supabase
      .from("checklist_submissions")
      .upsert(
        { user_id: Number(viewUserId), month_key: selectedMonth, checks: latestChecks, remarks: latestRemarks, director_score: newScore },
        { onConflict: "user_id,month_key" }
      );
    if (error) console.error("[saveDirScore] Supabase save error:", error);
  }

  async function handleSaveSubmit() {
    setSaveStatus("saving");
    const latestChecks = checklistsRef.current[viewUserId]?.[selectedMonth]?.checks || {};
    const uid = Number(viewUserId);
    const dirScoreVal = isSuperAdmin ? (localDirScore === "" ? null : Number(localDirScore)) : (cl.directorScore ?? null);
    const payload = { user_id: uid, month_key: selectedMonth, checks: latestChecks, remarks: localRemarks, director_score: dirScoreVal };
    // ── DEBUG ──────────────────────────────────────────────────────────────
    console.log("[handleSaveSubmit] month_key:", selectedMonth);
    console.log("[handleSaveSubmit] user_id:", uid, "(original viewUserId:", viewUserId, typeof viewUserId, ")");
    console.log("[handleSaveSubmit] checks being saved:", latestChecks);
    console.log("[handleSaveSubmit] full payload:", payload);
    // ──────────────────────────────────────────────────────────────────────
    const { data, error } = await supabase
      .from("checklist_submissions")
      .upsert(payload, { onConflict: "user_id,month_key" })
      .select();
    console.log("[handleSaveSubmit] Supabase response — data:", data, "error:", error);
    if (error) {
      console.error("[handleSaveSubmit] error:", error);
      setSaveStatus("error");
      setTimeout(() => setSaveStatus(null), 3000);
      return;
    }
    // Persist remarks and director score into shared state so score card reflects them too
    setChecklists(prev => ({
      ...prev,
      [viewUserId]: {
        ...(prev[viewUserId] || {}),
        [selectedMonth]: { ...(prev[viewUserId]?.[selectedMonth] || { checks: {}, remarks: "", directorScore: null }), checks: latestChecks, remarks: localRemarks, directorScore: dirScoreVal },
      },
    }));
    const t = new Date();
    setLastSaved(t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
    setSaveStatus("saved");
    setTimeout(() => setSaveStatus(null), 4000);
  }

  // Build month options — 2026 only (Jan–Dec)
  const monthOptions = MONTHS.map((m, i) => ({
    key: `2026-${String(i + 1).padStart(2, "0")}`,
    label: `${m} 2026`,
  }));

  const score = scoreOf(cl.checks);
  const staffList = users.filter(u => u.role !== "admin");

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, color: "#3a2a1a", marginBottom: 6 }}>✅ Professional Integrity Checklist</h2>
      <p style={{ color: "#9a8a7a", fontSize: 13, marginBottom: 20 }}>Monthly self-assessment. Check each item you've fulfilled this month.</p>

      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        <button onClick={() => setTab("fill")} style={{ background: tab==="fill"?"#c4704a":"#fff", color: tab==="fill"?"#fff":"#7a6a5a", border:"1.5px solid "+(tab==="fill"?"#c4704a":"#e8ddd5"), borderRadius:8, padding:"7px 18px", cursor:"pointer", fontSize:13, fontWeight:600 }}>My Checklist</button>
        <button onClick={() => setTab("overview")} style={{ background: tab==="overview"?"#c4704a":"#fff", color: tab==="overview"?"#fff":"#7a6a5a", border:"1.5px solid "+(tab==="overview"?"#c4704a":"#e8ddd5"), borderRadius:8, padding:"7px 18px", cursor:"pointer", fontSize:13, fontWeight:600 }}>Bird's Eye View</button>
      </div>

      {tab === "fill" && (
        <div className="checklist-layout" style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: 20, alignItems: "start" }}>
          <div>
            <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
              {isSuperAdmin && (
                <select value={selectedUser} onChange={e => setSelectedUser(Number(e.target.value))} style={{ ...inputStyle, width: "auto" }}>
                  {staffList.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              )}
              <select value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)} style={{ ...inputStyle, width: "auto" }}>
                {monthOptions.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
              </select>
              {!canEdit && <span style={{ fontSize: 12, color: "#9a8a7a", alignSelf: "center" }}>👁 View only</span>}
              {graceNote && <span style={{ fontSize: 12, background: "#fde8d8", color: "#c4704a", padding: "3px 8px", borderRadius: 6, fontWeight: 600, alignSelf: "center" }}>Editable until the 7th</span>}
              {isSuperAdmin && viewUserId !== currentUser.id && <span style={{ fontSize: 12, background: "#fde8d8", color: "#c4704a", padding: "3px 8px", borderRadius: 6, fontWeight: 600, alignSelf: "center" }}>Admin editing</span>}
            </div>

            {CHECKLIST_SECTIONS.map(section => (
              <div key={section.id} style={{ background: "#fff", borderRadius: 14, padding: "18px 20px", marginBottom: 14, boxShadow: "0 1px 6px rgba(0,0,0,0.05)" }}>
                <div style={{ fontWeight: 700, color: "#5a4a3a", fontSize: 14, marginBottom: 12, paddingBottom: 8, borderBottom: "1px solid #f0ebe4" }}>{section.label}</div>
                {section.items.map(item => (
                  <div key={item.id} className="checklist-item" onClick={() => toggle(item.id)} style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "8px 6px", borderRadius: 8, cursor: canEdit ? "pointer" : "default", transition: "background 0.1s" }}
                    onMouseEnter={e => { if(canEdit) e.currentTarget.style.background="#faf7f3"; }}
                    onMouseLeave={e => e.currentTarget.style.background="transparent"}>
                    <div className="check-box" style={{ width: 20, height: 20, borderRadius: 5, border: `2px solid ${cl.checks[item.id] ? "#c4704a" : "#d0c5bc"}`, background: cl.checks[item.id] ? "#c4704a" : "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1, transition: "all 0.15s" }}>
                      {cl.checks[item.id] && <span style={{ color: "#fff", fontSize: 12, fontWeight: 700 }}>✓</span>}
                    </div>
                    <span style={{ fontSize: 13, color: cl.checks[item.id] ? "#3a2a1a" : "#7a6a5a", lineHeight: 1.5 }}>{item.text}</span>
                  </div>
                ))}
              </div>
            ))}

            <div style={{ background: "#fff", borderRadius: 14, padding: "18px 20px", boxShadow: "0 1px 6px rgba(0,0,0,0.05)" }}>
              <div style={{ fontWeight: 700, color: "#5a4a3a", fontSize: 14, marginBottom: 10 }}>📝 Remarks</div>
              <textarea
                value={localRemarks}
                onChange={e => setLocalRemarks(e.target.value)}
                onBlur={saveRemarks}
                readOnly={!canEdit}
                rows={3}
                placeholder={canEdit ? "Add your self-assessment remarks here..." : "No remarks added."}
                style={{ ...inputStyle, resize: "vertical", width: "100%", boxSizing: "border-box" }}
              />
            </div>

            {/* Director's Scoring — admin can edit, staff can view */}
            <div style={{ background: "#fff", borderRadius: 14, padding: "18px 20px", boxShadow: "0 1px 6px rgba(0,0,0,0.05)", borderLeft: "4px solid #c0622a" }}>
              <div style={{ fontWeight: 700, color: "#c0622a", fontSize: 14, marginBottom: 12 }}>⭐ Director's Scoring</div>
              {isSuperAdmin ? (
                <div>
                  <label style={{ fontSize: 12, fontWeight: 700, color: "#7a6a5a", textTransform: "uppercase", letterSpacing: 0.5, display: "block", marginBottom: 6 }}>Score (0–10)</label>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={localDirScore}
                      onChange={e => {
                        const v = e.target.value;
                        if (v === "" || (Number(v) >= 0 && Number(v) <= 10)) setLocalDirScore(v);
                      }}
                      onBlur={saveDirScore}
                      placeholder="0–10"
                      style={{ ...inputStyle, width: 90 }}
                    />
                    {localDirScore !== "" && (
                      <div style={{ fontSize: 13, color: "#c0622a", fontWeight: 700 }}>
                        = {Math.round((Number(localDirScore) / 10) * 100)}%
                      </div>
                    )}
                  </div>
                  {localDirScore !== "" && (
                    <div style={{ marginTop: 10, background: "#fdf4f0", borderRadius: 8, padding: "8px 12px", fontSize: 13, color: "#5a4a3a" }}>
                      Overall: <strong style={{ color: "#c0622a" }}>{combinedPct(cl.checks, Number(localDirScore))}%</strong>
                      <span style={{ color: "#9a8a7a", marginLeft: 8, fontSize: 12 }}>
                        (checklist {pct(cl.checks)}% + director {Math.round((Number(localDirScore)/10)*100)}%) ÷ 2
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  {cl.directorScore != null ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                      <div style={{ background: "#fde8d8", borderRadius: 10, padding: "10px 18px", textAlign: "center" }}>
                        <div style={{ fontSize: 28, fontWeight: 800, color: "#c0622a", lineHeight: 1 }}>{cl.directorScore}<span style={{ fontSize: 14 }}>/10</span></div>
                        <div style={{ fontSize: 11, color: "#9a8a7a", marginTop: 2 }}>director score</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 13, color: "#5a4a3a" }}>= {Math.round((cl.directorScore / 10) * 100)}% director</div>
                        <div style={{ fontSize: 13, fontWeight: 700, color: "#c0622a", marginTop: 4 }}>
                          Overall: {combinedPct(cl.checks, cl.directorScore)}%
                        </div>
                        <div style={{ fontSize: 12, color: "#9a8a7a" }}>
                          (checklist {pct(cl.checks)}% + director {Math.round((cl.directorScore/10)*100)}%) ÷ 2
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 13, color: "#b0a09a", fontStyle: "italic" }}>Not yet scored by director.</div>
                  )}
                </div>
              )}
            </div>

            {canEdit && (() => {
              const monthLabel = monthOptions.find(m => m.key === selectedMonth)?.label || selectedMonth;
              const staffName = users.find(u => u.id === viewUserId)?.name;
              const isAdminOnBehalf = isSuperAdmin && viewUserId !== currentUser.id;
              const successMsg = isAdminOnBehalf
                ? `✅ Saved for ${staffName} — ${monthLabel}`
                : `✅ Checklist saved for ${monthLabel}!`;
              return (
                <div style={{ marginTop: 8 }}>
                  <button
                    onClick={handleSaveSubmit}
                    disabled={score === 0 || saveStatus === "saving"}
                    style={{
                      width: "100%", padding: "13px 20px", borderRadius: 12, border: "none", cursor: score === 0 || saveStatus === "saving" ? "not-allowed" : "pointer",
                      background: score === 0 ? "#ede8e3" : saveStatus === "saved" ? "#2ecc71" : saveStatus === "error" ? "#e74c3c" : "#c4704a",
                      color: score === 0 ? "#b0a09a" : "#fff", fontSize: 15, fontWeight: 700,
                      transition: "background 0.2s, transform 0.1s",
                      boxShadow: score > 0 && saveStatus !== "saving" ? "0 3px 12px rgba(196,112,74,0.3)" : "none",
                    }}
                    onMouseEnter={e => { if (score > 0 && saveStatus !== "saving") e.currentTarget.style.transform = "translateY(-1px)"; }}
                    onMouseLeave={e => { e.currentTarget.style.transform = "none"; }}
                  >
                    {saveStatus === "saving" ? "Saving…"
                      : saveStatus === "saved" ? successMsg
                      : saveStatus === "error" ? "⚠️ Save failed — try again"
                      : score === 0 ? "Tick at least one item to save"
                      : "💾 Save & Submit"}
                  </button>
                  {(lastSaved || checklists[viewUserId]?.[selectedMonth]) && saveStatus !== "saved" && (
                    <div style={{ textAlign: "center", fontSize: 12, color: "#9a8a7a", marginTop: 8 }}>
                      {lastSaved ? `Last saved: ${lastSaved}` : "Previously submitted — changes save instantly"}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Score card */}
          <div className="score-card-sticky" style={{ position: "sticky", top: 80 }}>
            <div style={{ background: "#fff", borderRadius: 16, padding: "24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", textAlign: "center" }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#9a8a7a", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 16 }}>Monthly Score</div>
              <div style={{ fontSize: 56, fontWeight: 800, color: score/TOTAL_ITEMS >= 0.8 ? "#2ecc71" : score/TOTAL_ITEMS >= 0.6 ? "#f39c12" : "#e74c3c", lineHeight: 1 }}>{score}</div>
              <div style={{ color: "#9a8a7a", fontSize: 14, marginBottom: 16 }}>out of {TOTAL_ITEMS}</div>
              <div style={{ background: "#ede8e3", borderRadius: 99, height: 10, overflow: "hidden", marginBottom: 8 }}>
                <div style={{ width: `${pct(cl.checks)}%`, height: "100%", background: pct(cl.checks) >= 80 ? "#2ecc71" : pct(cl.checks) >= 60 ? "#f39c12" : "#e74c3c", borderRadius: 99, transition: "width 0.4s" }} />
              </div>
              <div style={{ fontSize: 13, color: "#7a6a5a", marginBottom: 4 }}>Checklist: <strong>{pct(cl.checks)}%</strong></div>

              {/* Combined overall score */}
              {(() => {
                const dirVal = isSuperAdmin && localDirScore !== "" ? Number(localDirScore) : cl.directorScore;
                const overall = combinedPct(cl.checks, dirVal ?? null);
                return dirVal != null ? (
                  <div style={{ background: "#fdf4f0", border: "1.5px solid #f0c8b0", borderRadius: 10, padding: "10px 14px", marginTop: 8 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#c0622a", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 }}>Overall Score</div>
                    <div style={{ fontSize: 34, fontWeight: 800, color: overall >= 80 ? "#2ecc71" : overall >= 60 ? "#f39c12" : "#e74c3c", lineHeight: 1 }}>{overall}%</div>
                    <div style={{ fontSize: 11, color: "#9a8a7a", marginTop: 4 }}>Director: {dirVal}/10</div>
                  </div>
                ) : null;
              })()}

              {/* Historical scores */}
              <div style={{ marginTop: 20, textAlign: "left" }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#9a8a7a", textTransform: "uppercase", marginBottom: 10 }}>History</div>
                {monthOptions.slice(0,4).map(m => {
                  const past = checklists[viewUserId]?.[m.key];
                  const p = past ? combinedPct(past.checks, past.directorScore ?? null) : null;
                  return (
                    <div key={m.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <span style={{ fontSize: 12, color: "#7a6a5a" }}>{m.label}</span>
                      {p !== null ? <span style={{ fontSize: 12, fontWeight: 700, color: p>=80?"#2ecc71":p>=60?"#f39c12":"#e74c3c" }}>{p}%</span> : <span style={{ fontSize: 11, color: "#c0b5ae" }}>—</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "overview" && (
        <OverviewTab
          checklists={checklists}
          setChecklists={setChecklists}
          staffList={staffList}
          monthOptions={monthOptions}
          now={now}
        />
      )}
    </div>
  );
}

// ── BIRD'S EYE VIEW (Overview Tab) ───────────────────────────────────────────

function RemarksModal({ cell, onClose }) {
  if (!cell) return null;
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, background: "rgba(58,42,26,0.35)",
        display: "flex", alignItems: "center", justifyContent: "center",
        zIndex: 1000, padding: 20,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: "#f5f0e8", borderRadius: 16, padding: "28px 28px 24px",
          maxWidth: 420, width: "100%", boxShadow: "0 8px 32px rgba(58,42,26,0.18)",
          position: "relative",
        }}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          style={{
            position: "absolute", top: 14, right: 14, background: "none",
            border: "none", cursor: "pointer", fontSize: 18, color: "#9a8a7a",
            lineHeight: 1, padding: 4,
          }}
        >✕</button>

        {/* Header */}
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#c0622a", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 4 }}>
            Integrity Remarks
          </div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "#3a2a1a" }}>{cell.userName}</div>
          <div style={{ fontSize: 13, color: "#7a6a5a", marginTop: 2 }}>{cell.monthLabel}</div>
        </div>

        {/* Score badge */}
        <div style={{ marginBottom: 18, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{
            background: cell.pct >= 80 ? "#eafaf1" : cell.pct >= 60 ? "#fff4e0" : "#fdf0f0",
            color: cell.pct >= 80 ? "#27ae60" : cell.pct >= 60 ? "#f39c12" : "#e74c3c",
            fontWeight: 700, fontSize: 20, padding: "6px 14px", borderRadius: 10,
          }}>{cell.pct}%</span>
          <span style={{ fontSize: 12, color: "#9a8a7a" }}>
            {cell.directorScore != null ? "overall score" : "checklist score"}
          </span>
          {cell.directorScore != null && (
            <span style={{ fontSize: 12, color: "#c0622a", background: "#fdf4f0", padding: "3px 8px", borderRadius: 6, fontWeight: 600 }}>
              ★ Dir: {cell.directorScore}/10 · Checklist: {cell.checklistPct}%
            </span>
          )}
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: "#e8ddd5", marginBottom: 16 }} />

        {/* Remarks */}
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#c0622a", textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 8 }}>
            Remarks
          </div>
          {cell.remarks
            ? <p style={{ fontSize: 14, color: "#3a2a1a", lineHeight: 1.6, margin: 0, whiteSpace: "pre-wrap" }}>{cell.remarks}</p>
            : <p style={{ fontSize: 14, color: "#b0a898", fontStyle: "italic", margin: 0 }}>No remarks added.</p>
          }
        </div>
      </div>
    </div>
  );
}

function OverviewTab({ checklists, setChecklists, staffList, monthOptions, now }) {
  const currentMonthIdx = now.getMonth(); // 0-based, e.g. 2 for March
  // Jan 2026 … current month, in chronological order
  const overviewMonths = monthOptions.slice(0, currentMonthIdx + 1);
  const currentMonthKey = overviewMonths[overviewMonths.length - 1]?.key;

  const scrollRef = useRef(null);
  const [fetching, setFetching] = useState(false);
  const [selectedCell, setSelectedCell] = useState(null);

  // Re-fetch all checklist_submissions every time this tab mounts so the
  // admin always sees the freshest data (catches saves by other users).
  useEffect(() => {
    async function refetch() {
      setFetching(true);
      const { data, error } = await supabase
        .from("checklist_submissions")
        .select("user_id, month_key, checks, remarks, director_score");

      console.log("[OverviewTab] refetch — rows:", data?.length, "error:", error);
      if (data) {
        console.log("[OverviewTab] raw rows:", data.map(r => ({
          user_id: r.user_id,
          user_id_type: typeof r.user_id,
          month_key: r.month_key,
          checked: Object.values(r.checks || {}).filter(Boolean).length,
        })));

        const map = {};
        for (const row of data) {
          const uid = Number(row.user_id);
          if (!map[uid]) map[uid] = {};
          map[uid][row.month_key] = { checks: row.checks || {}, remarks: row.remarks || "", directorScore: row.director_score ?? null };
        }
        console.log("[OverviewTab] rebuilt map — keys:", Object.keys(map));
        // Log each staff member lookup
        staffList.forEach(u => {
          overviewMonths.forEach(m => {
            const found = !!map[Number(u.id)]?.[m.key];
            console.log(`[OverviewTab] lookup: user=${u.name}(id=${u.id}, type=${typeof u.id}) month=${m.key} → found=${found}`);
          });
        });
        setChecklists(map);
      }
      setFetching(false);
    }
    refetch();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-scroll to current month column once data loads
  useEffect(() => {
    if (!scrollRef.current) return;
    // Scroll all the way right so the current (last) month is visible
    scrollRef.current.scrollLeft = scrollRef.current.scrollWidth;
  }, [fetching]);

  return (
    <div>
      <RemarksModal cell={selectedCell} onClose={() => setSelectedCell(null)} />
      <div style={{ background: "#fff", borderRadius: 16, padding: "24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#3a2a1a" }}>Month-on-Month Integrity Scores</div>
          {fetching && <span style={{ fontSize: 12, color: "#9a8a7a" }}>Refreshing…</span>}
        </div>
        <div
          ref={scrollRef}
          style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}
        >
          <table style={{ borderCollapse: "collapse", fontSize: 13, minWidth: "max-content" }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", padding: "8px 16px", color: "#9a8a7a", fontWeight: 700, borderBottom: "2px solid #f0ebe4", whiteSpace: "nowrap", position: "sticky", left: 0, background: "#fff", zIndex: 2 }}>
                  Staff Member
                </th>
                {overviewMonths.map(m => {
                  const isCurrent = m.key === currentMonthKey;
                  return (
                    <th
                      key={m.key}
                      style={{
                        textAlign: "center", padding: "8px 16px", fontWeight: 700,
                        borderBottom: "2px solid #f0ebe4", minWidth: 100, whiteSpace: "nowrap",
                        color: isCurrent ? "#c4704a" : "#9a8a7a",
                        background: isCurrent ? "#fffbf5" : "transparent",
                        borderTop: isCurrent ? "2px solid #fde8d8" : "none",
                      }}
                    >
                      {m.label}
                      {isCurrent && <span style={{ display: "block", fontSize: 9, fontWeight: 700, color: "#c4704a", letterSpacing: 0.5, textTransform: "uppercase", marginTop: 2 }}>current</span>}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {staffList.map(u => (
                <tr key={u.id} style={{ borderBottom: "1px solid #f8f5f2" }}>
                  <td style={{ padding: "12px 16px", fontWeight: 600, color: "#3a2a1a", whiteSpace: "nowrap", position: "sticky", left: 0, background: "#fff", zIndex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <div style={{ width: 26, height: 26, borderRadius: "50%", background: "#c4704a", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, flexShrink: 0 }}>{u.avatar}</div>
                      {u.name}
                    </div>
                  </td>
                  {overviewMonths.map(m => {
                    const isCurrent = m.key === currentMonthKey;
                    const c = checklists[Number(u.id)]?.[m.key];
                    const p = c ? combinedPct(c.checks, c.directorScore ?? null) : null;
                    const hasRemarks = !!(c?.remarks?.trim());
                    const hasDirector = c?.directorScore != null;
                    return (
                      <td key={m.key} style={{ textAlign: "center", padding: "12px 16px", background: isCurrent ? "#fffbf5" : "transparent" }}>
                        {p !== null
                          ? (
                            <button
                              onClick={() => setSelectedCell({ userName: u.name, monthLabel: m.label, pct: p, checklistPct: pct(c.checks), directorScore: c.directorScore ?? null, remarks: c?.remarks || "" })}
                              style={{
                                background: "none", border: "none", cursor: "pointer",
                                display: "inline-flex", alignItems: "center", gap: 5, padding: 0,
                              }}
                              title="Click to view remarks"
                            >
                              <span style={{ background: p>=80?"#eafaf1":p>=60?"#fff4e0":"#fdf0f0", color: p>=80?"#27ae60":p>=60?"#f39c12":"#e74c3c", fontWeight: 700, fontSize: 13, padding: "4px 10px", borderRadius: 8 }}>{p}%</span>
                              {hasDirector && <span style={{ fontSize: 11, color: "#c0622a", fontWeight: 700 }}>★</span>}
                              {hasRemarks && <span style={{ fontSize: 13, lineHeight: 1 }} title="Has remarks">💬</span>}
                            </button>
                          )
                          : <span style={{ color: "#c0b5ae" }}>—</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── SALES PAGE ────────────────────────────────────────────────────────────────

const MONTH_ORDER = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function SalesPage({ sales, setSales, isAdmin }) {
  const [editing, setEditing] = useState(null);
  const [editVals, setEditVals] = useState({});

  // For each month, pick the row with the highest year (most current data).
  // Then sort all 12 months in canonical order so every month always appears.
  const byMonth = {};
  for (const s of sales) {
    if (!byMonth[s.month] || s.year > byMonth[s.month].year) {
      byMonth[s.month] = s;
    }
  }
  const dedupedSales = MONTH_ORDER
    .map(m => byMonth[m])
    .filter(Boolean); // only months that exist in the DB

  function startEdit(month) {
    const idx = dedupedSales.findIndex(s => s.month === month);
    setEditing(month);
    setEditVals({ target: dedupedSales[idx].target });
  }

  async function saveEdit(month) {
    const s = dedupedSales.find(r => r.month === month);
    const newTarget = Number(editVals.target);
    // Only `target` is editable — `achieved` is derived live from sales_closed entries.
    const { error } = await supabase
      .from("sales_targets")
      .update({ target: newTarget })
      .eq("id", s.id);
    if (!error) {
      setSales(prev => prev.map(row => row.id !== s.id ? row : { ...row, target: newTarget }));
    }
    setEditing(null);
  }

  const maxVal = Math.max(...dedupedSales.map(s => Math.max(s.target, s.achieved)), 1);
  const BAR_HEIGHT = 100;

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, color: "#3a2a1a", marginBottom: 6 }}>📊 Team Sales Targets</h2>
      <p style={{ color: "#9a8a7a", fontSize: 13, marginBottom: 24 }}>Monthly team sales performance. {isAdmin ? "Click a row to edit targets and achieved scores." : "View-only."}</p>

      {dedupedSales.length === 0 && (
        <div style={{ background: "#fff", borderRadius: 16, padding: "40px 24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", textAlign: "center", color: "#9a8a7a" }}>
          <div style={{ fontSize: 36, marginBottom: 12 }}>📭</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#5a4a3a", marginBottom: 8 }}>No sales data found</div>
          <div style={{ fontSize: 13 }}>No rows returned from the sales_targets table. Check your Supabase data and RLS policies.</div>
        </div>
      )}

      {/* Chart */}
      {dedupedSales.length > 0 && <div style={{ background: "#fff", borderRadius: 16, padding: "20px 16px 16px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", marginBottom: 24 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#9a8a7a", marginBottom: 12 }}>Visual Overview</div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: BAR_HEIGHT + 28, width: "100%" }}>
          {dedupedSales.map(s => {
            const tH = Math.max(2, Math.round((s.target / maxVal) * BAR_HEIGHT));
            const aH = s.achieved > 0 ? Math.max(2, Math.round((s.achieved / maxVal) * BAR_HEIGHT)) : 0;
            const hit = s.achieved >= s.target && s.achieved > 0;
            return (
              <div key={s.month} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 1, height: BAR_HEIGHT, width: "100%" }}>
                  <div
                    title={`Target: RM${s.target.toLocaleString()}`}
                    style={{ flex: 1, minWidth: 0, height: tH, background: "#d8cfc8", borderRadius: "3px 3px 0 0" }}
                  />
                  <div
                    title={`Achieved: RM${s.achieved.toLocaleString()}`}
                    style={{ flex: 1, minWidth: 0, height: aH, background: hit ? "#2ecc71" : aH > 0 ? "#c4704a" : "transparent", borderRadius: "3px 3px 0 0" }}
                  />
                </div>
                <div style={{ fontSize: 9, color: "#9a8a7a", fontWeight: 600, marginTop: 4, textAlign: "center", lineHeight: 1 }}>{s.month}</div>
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 10, fontSize: 12, color: "#9a8a7a" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ display: "inline-block", width: 10, height: 10, background: "#d8cfc8", borderRadius: 2 }} /> Target</span>
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ display: "inline-block", width: 10, height: 10, background: "#c4704a", borderRadius: 2 }} /> Achieved</span>
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}><span style={{ display: "inline-block", width: 10, height: 10, background: "#2ecc71", borderRadius: 2 }} /> Hit Target</span>
        </div>
      </div>}

      {/* Table */}
      {dedupedSales.length > 0 && <div style={{ background: "#fff", borderRadius: 16, padding: "24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
        {dedupedSales.map(s => {
          const achieved_pct = s.target > 0 && s.achieved > 0 ? Math.round((s.achieved / s.target) * 100) : 0;
          const hit = s.achieved >= s.target && s.achieved > 0;
          return (
            <div key={s.month} style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 0", borderBottom: "1px solid #f8f5f2" }}>
              <div style={{ width: 40, fontSize: 14, fontWeight: 700, color: "#5a4a3a" }}>{s.month}</div>
              {editing === s.month && isAdmin ? (
                <>
                  <div style={{ flex: 1, display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
                    <div><label style={{ fontSize: 11, color: "#9a8a7a" }}>Target (RM)</label><input type="number" value={editVals.target} onChange={e => setEditVals({...editVals, target: e.target.value})} style={{ ...inputStyle, padding: "6px 10px" }} /></div>
                    <div style={{ fontSize: 11, color: "#9a8a7a" }}>Achieved is calculated automatically from Scoreboard "Sales Closed" entries.</div>
                  </div>
                  <button onClick={() => saveEdit(s.month)} style={{ background: "#c4704a", color: "#fff", border: "none", borderRadius: 8, padding: "7px 14px", cursor: "pointer", fontSize: 13 }}>Save</button>
                  <button onClick={() => setEditing(null)} style={{ background: "#f0ebe4", color: "#7a6a5a", border: "none", borderRadius: 8, padding: "7px 14px", cursor: "pointer", fontSize: 13 }}>Cancel</button>
                </>
              ) : (
                <>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                      <span style={{ fontSize: 13, color: "#7a6a5a" }}>Target: <strong style={{ color: "#3a2a1a" }}>RM {s.target.toLocaleString()}</strong></span>
                      <span style={{ fontSize: 13, color: "#7a6a5a" }}>Achieved: <strong style={{ color: hit ? "#2ecc71" : s.achieved > 0 ? "#c4704a" : "#c0b5ae" }}>RM {s.achieved.toLocaleString()}</strong></span>
                      {achieved_pct > 0 && <span style={{ fontSize: 13, fontWeight: 700, color: hit ? "#2ecc71" : "#c4704a" }}>{achieved_pct}% {hit && "🎯"}</span>}
                    </div>
                    <Bar value={s.achieved} max={s.target} color={hit ? "#2ecc71" : "#c4704a"} />
                  </div>
                  {isAdmin && <button onClick={() => startEdit(s.month)} style={{ background: "#faf7f3", color: "#7a6a5a", border: "1px solid #e8ddd5", borderRadius: 8, padding: "6px 12px", cursor: "pointer", fontSize: 12 }}>✏️ Edit</button>}
                </>
              )}
            </div>
          );
        })}
      </div>}
    </div>
  );
}

// ── BUDGET TRACKER (wide grid: Monthly Budgeted + Jan–Dec actuals + Total) ─────

function bFmt(n) {
  const v = Number(n) || 0;
  if (v === 0) return "–";
  const neg = v < 0;
  const s = Math.abs(v).toLocaleString("en-MY", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return neg ? `(${s})` : s;
}

function budgetAuditTime(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

// Traffic Board deals for the GST line. Pages past Supabase's default row cap.
async function fetchBudgetDeals(forYear) {
  const pageSize = 1000;
  const start = `${forYear}-01-01`;
  const end = `${forYear + 1}-01-01`;
  let from = 0;
  const all = [];
  for (;;) {
    const { data, error } = await supabase
      .from("traffic_deals")
      .select("entity, amount_myr, deal_close_date")
      .gte("deal_close_date", start)
      .lt("deal_close_date", end)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) return { data: [], error };
    all.push(...(data || []));
    if (!data || data.length < pageSize) break;
    from += pageSize;
  }
  return { data: all, error: null };
}

function BudgetPage({ currentUser, salesEntries, isEditor }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const yearRef = useRef(year);
  yearRef.current = year;
  const [lines, setLines] = useState({});          // line_key -> { id, monthly_budget, actuals }
  const [dbYears, setDbYears] = useState([]);
  const [yearAuditCount, setYearAuditCount] = useState(null);
  const [priorLineCount, setPriorLineCount] = useState(null);
  const [monthStatus, setMonthStatus] = useState({}); // month -> checked
  const [visibility, setVisibility] = useState({});   // line_key -> bool
  const [audit, setAudit] = useState([]);
  const [sgDeals, setSgDeals] = useState([]);       // Traffic Board deals, for the GST line
  const [gstLoadError, setGstLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [settingUp, setSettingUp] = useState(false);
  const [showAudit, setShowAudit] = useState(false);
  const [editing, setEditing] = useState(null);     // `${key}:${month}` or `${key}:budget`
  const [editVal, setEditVal] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newSection, setNewSection] = useState(BUDGET_ADDABLE_SECTIONS[0].label);
  const [hasHidden, setHasHidden] = useState(true);   // budget_lines.hidden column present?
  const [hasCustom, setHasCustom] = useState(true);   // budget_lines.is_custom/label/section present?

  async function loadAll(forYear = year) {
    setLoading(true);
    const [lnRes, msRes, visRes, audRes, yearsRes, yearAuditRes, priorRes, dealRes] = await Promise.all([
      supabase.from("budget_lines").select("*").eq("year", forYear),
      supabase.from("budget_month_status").select("*").eq("year", forYear),
      supabase.from("budget_line_visibility").select("*"),
      supabase.from("budget_audit").select("*").order("created_at", { ascending: false }).limit(150),
      supabase.from("budget_lines").select("year").order("year", { ascending: false }).limit(5000),
      supabase.from("budget_audit").select("id", { count: "exact", head: true }).eq("year", forYear),
      supabase.from("budget_lines").select("id", { count: "exact", head: true }).eq("year", forYear - 1),
      fetchBudgetDeals(forYear),
    ]);
    if (yearRef.current !== forYear) return null;
    if (lnRes.error && /does not exist|schema cache|relation/i.test(lnRes.error.message || "")) {
      setSetupNeeded(true); setLoading(false); return null;
    }
    // Detect which optional columns exist so the app degrades gracefully if a
    // migration hasn't been run yet (delete needs `hidden`; add-line needs
    // `is_custom`/`label`/`section`).
    const [hidProbe, cusProbe] = await Promise.all([
      supabase.from("budget_lines").select("hidden").limit(1),
      supabase.from("budget_lines").select("is_custom").limit(1),
    ]);
    if (yearRef.current !== forYear) return null;
    const hiddenOk = !hidProbe.error;
    const customOk = !cusProbe.error;
    setHasHidden(hiddenOk);
    setHasCustom(customOk);
    const map = {};
    for (const row of lnRes.data || []) map[row.line_key] = { id: row.id, monthly_budget: Number(row.monthly_budget), actuals: row.actuals || {}, hidden: !!row.hidden, is_custom: !!row.is_custom, label: row.label, section: row.section };
    const ms = {};
    for (const row of msRes.data || []) ms[row.month] = row.checked;
    const vis = {};
    for (const row of visRes.data || []) vis[row.line_key] = row.staff_visible;
    if (!yearsRes.error) setDbYears([...new Set((yearsRes.data || []).map(r => Number(r.year)))]);
    setYearAuditCount(yearAuditRes.error || yearAuditRes.count == null ? null : yearAuditRes.count);
    setPriorLineCount(priorRes.error || priorRes.count == null ? null : priorRes.count);
    setMonthStatus(ms); setVisibility(vis); setAudit(audRes.data || []);
    setSgDeals(dealRes.error ? [] : (dealRes.data || []));
    setGstLoadError(dealRes.error ? "The GST line could not be read from the Traffic Board, so it is showing as zero. Reload the page before using this profit figure." : "");
    setLines(map); setLoading(false);
    return { map, hasHidden: hiddenOk, hasCustom: customOk };
  }

  // Empty year: copy the latest earlier year's lines and monthly budgets with
  // blank actuals. Never write the template's placeholder actuals. If nothing
  // earlier exists, seed the template structure at zero actuals.
  async function rowsForNewYear(targetYear, flags) {
    const { data: yearRows, error } = await supabase
      .from("budget_lines")
      .select("year")
      .lt("year", targetYear)
      .order("year", { ascending: false })
      .limit(1000);
    const priorYear = error ? null : latestPriorBudgetYear((yearRows || []).map(r => r.year), targetYear);
    if (priorYear != null) {
      const { data, error: lineErr } = await supabase.from("budget_lines").select("*").eq("year", priorYear);
      if (!lineErr && data?.length) return copyBudgetLinesWithBlankActuals(data, targetYear, flags);
    }
    return templateBudgetLines(targetYear, flags);
  }

  async function seedEmptyYear(forYear, flags) {
    if (yearRef.current !== forYear) return;
    setSeeding(true);
    try {
      const rows = await rowsForNewYear(forYear, flags);
      if (yearRef.current !== forYear) return;
      const { error } = await supabase.from("budget_lines").upsert(rows, { onConflict: "year,line_key" });
      if (error) console.error("[budget seed]", error);
    } finally {
      if (yearRef.current === forYear) setSeeding(false);
    }
    if (yearRef.current !== forYear) return;
    await loadAll(forYear);
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loaded = await loadAll(year);
      if (cancelled || !loaded) return;
      if (Object.keys(loaded.map).length === 0 && isEditor) {
        await seedEmptyYear(year, { includeHidden: loaded.hasHidden, includeCustom: loaded.hasCustom });
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year]);

  // Total Sales actuals auto-linked from Scoreboard "Sales Closed".
  const salesByMonth = useMemo(() => salesClosedByBudgetMonth(salesEntries, year), [salesEntries, year]);

  // GST inside Singapore deal amounts, from the Traffic Board (SG deals x 9/109).
  const gstByMonth = useMemo(() => gstByBudgetMonth(sgDeals, year), [sgDeals, year]);

  const rows = computeBudgetRows(lines, salesByMonth, isEditor && showArchived, gstByMonth);
  const visibleRows = isEditor ? rows : filterBudgetForStaff(rows, visibility);
  const net = rows.find(r => r.key === "net_profit") || { total: 0, budget: 0 };
  const archivedCount = Object.values(lines).filter(l => l.hidden).length;
  const labelOf = key => BUDGET_LABELS[key] || lines[key]?.label || key;

  function mkAudit(line_key, field, oldV, newV, month = null) {
    return { line_key, field, year, month, old_value: String(oldV), new_value: String(newV), user_id: currentUser.id, user_name: currentUser.name };
  }
  async function logAudit(rowsToLog) {
    if (!rowsToLog.length) return;
    const { data, error } = await supabase.from("budget_audit").insert(rowsToLog).select();
    if (error) {
      console.error("[budget audit] write failed:", error);
      if (/row-level security/i.test(error.message || "")) {
        alert("Audit trail isn't recording yet. Run this once in Supabase → SQL Editor:\n\nalter table budget_audit disable row level security;");
      }
      return false;
    }
    if (data) setAudit(prev => [...data, ...prev]);
    return true;
  }

  // Replace this year with a blank-actuals copy of the previous calendar year.
  // Deletes this year's lines and month checks first, then writes one audit row.
  async function setupYearFromPrior() {
    if (settingUp || !isEditor) return;
    const prior = year - 1;
    const flags = { includeHidden: hasHidden, includeCustom: hasCustom };
    const { data: source, error: sourceErr } = await supabase.from("budget_lines").select("*").eq("year", prior);
    if (sourceErr) { alert("Could not read " + prior + ": " + sourceErr.message); return; }
    if (!source?.length) { alert(prior + " has no budget lines to copy."); return; }
    const copied = copyBudgetLinesWithBlankActuals(source, year, flags);
    const history = yearAuditCount > 0
      ? `${year} already has ${yearAuditCount} recorded edit${yearAuditCount === 1 ? "" : "s"}. Continuing will DELETE every ${year} budget line and month check.\n\n`
      : "";
    const ok = window.confirm(
      `Set up ${year} from ${prior}?\n\n${history}This deletes every ${year} budget line and month check, then copies ${copied.length} lines from ${prior}.\n\nMonthly budgets, names, sections, and hidden flags are copied. All actuals start blank. No months are checked. ${prior} is not changed.`
    );
    if (!ok || yearRef.current !== year) return;
    setSettingUp(true);
    const forYear = year;
    const monthDel = await supabase.from("budget_month_status").delete().eq("year", forYear);
    if (monthDel.error) { setSettingUp(false); alert("Could not clear month checks: " + monthDel.error.message); return; }
    const lineDel = await supabase.from("budget_lines").delete().eq("year", forYear);
    if (lineDel.error) { setSettingUp(false); alert("Could not clear " + forYear + " lines: " + lineDel.error.message); return; }
    let inserted = await supabase.from("budget_lines").insert(copied);
    if (inserted.error) inserted = await supabase.from("budget_lines").insert(copied);
    if (inserted.error) {
      setSettingUp(false);
      alert("Copy failed after the old " + forYear + " lines were removed: " + inserted.error.message + "\n\nReload the page, or run sql/2027-reset-from-2026.sql for 2027.");
      return;
    }
    await logAudit([mkAudit("__year__", "year_setup", String(prior), `${copied.length} lines copied, actuals blank`)]);
    setSettingUp(false);
    if (yearRef.current === forYear) await loadAll(forYear);
  }

  function startEdit(key, which) {
    const ln = lines[key] || { monthly_budget: 0, actuals: {} };
    const cur = which === "budget" ? ln.monthly_budget : (ln.actuals?.[which] ?? 0);
    setEditing(`${key}:${which}`);
    setEditVal(cur === 0 ? "" : String(cur));
  }

  // Preserve custom-line metadata on every upsert (PostgREST upsert can wipe
  // columns that aren't included in the payload).
  function lineMeta(ln) {
    const o = {};
    if (hasHidden) o.hidden = !!ln.hidden;
    if (hasCustom) { o.is_custom = !!ln.is_custom; o.label = ln.label ?? null; o.section = ln.section ?? null; }
    return o;
  }

  async function saveEdit(key, which) {
    const ln = lines[key] || { monthly_budget: 0, actuals: emptyActuals() };
    const newNum = Number(editVal) || 0;
    let payload, oldV;
    if (which === "budget") {
      oldV = ln.monthly_budget || 0;
      payload = { year, line_key: key, monthly_budget: newNum, actuals: ln.actuals || {}, ...lineMeta(ln) };
    } else {
      oldV = ln.actuals?.[which] ?? 0;
      payload = { year, line_key: key, monthly_budget: ln.monthly_budget || 0, actuals: { ...(ln.actuals || {}), [which]: newNum }, ...lineMeta(ln) };
    }
    setEditing(null);
    if (newNum === oldV) return;
    const { data, error } = await supabase.from("budget_lines").upsert(payload, { onConflict: "year,line_key" }).select().single();
    if (error) { console.error("[budget save]", error); alert("Save failed: " + error.message); return; }
    setLines(prev => ({ ...prev, [key]: { ...prev[key], id: data.id, monthly_budget: data.monthly_budget, actuals: data.actuals || {} } }));
    logAudit([mkAudit(key, which === "budget" ? "budget" : "actual", oldV, newNum, which === "budget" ? null : which)]);
  }

  async function toggleMonth(month) {
    const cur = !!monthStatus[month], next = !cur;
    const { error } = await supabase.from("budget_month_status").upsert({ year, month, checked: next }, { onConflict: "year,month" });
    if (error) { console.error(error); return; }
    setMonthStatus(prev => ({ ...prev, [month]: next }));
    logAudit([mkAudit("__month__", "month_status", cur ? "unchecked" : "checked", next ? "checked" : "unchecked", month)]);
  }

  async function setLineHidden(key, hidden) {
    const ln = lines[key] || { monthly_budget: 0, actuals: emptyActuals() };
    const { data, error } = await supabase.from("budget_lines")
      .upsert({ year, line_key: key, monthly_budget: ln.monthly_budget || 0, actuals: ln.actuals || {}, ...lineMeta(ln), hidden }, { onConflict: "year,line_key" })
      .select().single();
    if (error) {
      console.error("[budget delete]", error);
      alert(/hidden/i.test(error.message || "")
        ? "This needs a one-time DB update: run the budget_lines ALTER from chat in Supabase, then try again."
        : "Action failed: " + error.message);
      return;
    }
    setLines(prev => ({ ...prev, [key]: { ...prev[key], id: data.id, hidden: !!data.hidden } }));
    logAudit([mkAudit(key, hidden ? "delete" : "restore", hidden ? "active" : "archived", hidden ? "removed" : "active")]);
  }

  function deleteLine(key, label) {
    if (window.confirm(`Remove "${label}" from the budget?\n\nIt will be excluded from all totals. You can restore it anytime via "Show archived".`)) {
      setLineHidden(key, true);
    }
  }

  async function addCustomLine() {
    const label = newLabel.trim();
    if (!label) { alert("Give the line a name."); return; }
    const key = `custom_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const { data, error } = await supabase.from("budget_lines")
      .upsert({ year, line_key: key, monthly_budget: 0, actuals: emptyActuals(), is_custom: true, label, section: newSection, hidden: false }, { onConflict: "year,line_key" })
      .select().single();
    if (error) {
      console.error("[budget add]", error);
      alert(/is_custom|label|section/i.test(error.message || "")
        ? "This needs a one-time DB update: run the budget_lines ALTER from chat in Supabase, then try again."
        : "Add failed: " + error.message);
      return;
    }
    setLines(prev => ({ ...prev, [key]: { id: data.id, monthly_budget: 0, actuals: data.actuals || {}, hidden: false, is_custom: true, label, section: newSection } }));
    logAudit([mkAudit(key, "add_line", newSection, label)]);
    setAddOpen(false); setNewLabel("");
  }

  function downloadExcel() {
    const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
    const header = ["Line Item", "Monthly Budgeted", ...BUDGET_MONTHS.map(m => `${m}-${String(year).slice(2)}`), "Total"];
    const aoa = [[`SaltyORIGINS & Basics Budget ${year}`], [], header];
    for (const row of visibleRows) {
      if (row.kind === "group" || row.kind === "sub") { aoa.push([row.label]); continue; }
      if (row.kind === "npm") {
        aoa.push([row.label, "", ...BUDGET_MONTHS.map(m => row.pct[m] ? round2(row.pct[m]) : 0), row.total ? round2(row.total) : 0]);
        continue;
      }
      aoa.push([row.label, round2(row.budget), ...BUDGET_MONTHS.map(m => round2(row.actuals[m])), round2(row.total)]);
    }
    aoa.push([]);
    aoa.push(["Months checked & good:", BUDGET_MONTHS.filter(m => monthStatus[m]).join(", ") || "none"]);
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [{ wch: 42 }, { wch: 16 }, ...BUDGET_MONTHS.map(() => ({ wch: 12 })), { wch: 14 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Budget ${year}`);
    XLSX.writeFile(wb, `SaltyBudget_${year}.xlsx`);
  }

  if (loading || seeding || settingUp) return <div style={{ padding: 40, textAlign: "center", color: "#9a8a7a" }}>{seeding || settingUp ? `Setting up ${year}…` : "Loading budget…"}</div>;

  if (setupNeeded) return (
    <div style={{ background: "#fff", borderRadius: 16, padding: "32px 24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", maxWidth: 640 }}>
      <h2 style={{ fontSize: 20, fontWeight: 800, color: "#3a2a1a", marginTop: 0 }}>📒 Budget Tracker — one-time setup</h2>
      <p style={{ color: "#7a6a5a", fontSize: 14, lineHeight: 1.6 }}>The budget tables don't exist in Supabase yet. Open <strong>Supabase → SQL Editor</strong>, run the budget section from <code style={{ background: "#faf7f3", padding: "1px 6px", borderRadius: 6 }}>schema.sql</code>, then reload this page.</p>
    </div>
  );

  const monthColW = 78, budgetColW = 96, labelColW = 230, totalColW = 104;
  const cellPad = "7px 8px";
  const headerBg = "#f7f1ea";
  const stickyLabel = (extra = {}) => ({ position: "sticky", left: 0, zIndex: 2, background: "#fff", minWidth: labelColW, maxWidth: labelColW, ...extra });

  function monthBg(month) {
    if (monthStatus[month]) return "#eafaf1";        // checked & good — green
    return "#fdeceb";                                // not checked — pink
  }

  const yearTabs = budgetYearTabs(dbYears, now);
  // Only a year with no audit row offers the reset, so a live year such as 2026
  // cannot be replaced from the page. Repeating 2027 later is the SQL file.
  const showSetupBanner = isEditor && yearAuditCount === 0 && priorLineCount > 0;
  const setupLabel = `Set up ${year} from ${year - 1}`;

  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 10 }}>
        <h2 style={{ fontSize: 22, fontWeight: 700, color: "#3a2a1a", margin: 0 }}>📒 SaltyORIGINS & Basics Budget {year}</h2>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {isEditor && hasCustom && (
            <button onClick={() => setAddOpen(o => !o)} title="Add a new line item"
              style={{ background: "#c4704a", color: "#fff", border: "1px solid transparent", borderRadius: 8, padding: "6px 10px", cursor: "pointer", fontSize: 13, fontFamily: "inherit", fontWeight: 600, lineHeight: "normal" }}>
              ➕ Add line
            </button>
          )}
          {isEditor && archivedCount > 0 && (
            <button onClick={() => setShowArchived(s => !s)} title="Show or hide removed lines"
              style={{ background: showArchived ? "#fde8d8" : "#fff", color: "#7a6a5a", border: "1px solid #e0d5cc", borderRadius: 8, padding: "6px 10px", cursor: "pointer", fontSize: 13, fontFamily: "inherit" }}>
              {showArchived ? "Hide archived" : `Show archived (${archivedCount})`}
            </button>
          )}
          <button onClick={downloadExcel} title="Download the whole budget as an Excel file"
            style={{ display: "flex", alignItems: "center", gap: 6, background: "#1e7a46", color: "#fff", border: "1px solid transparent", borderRadius: 8, padding: "6px 10px", cursor: "pointer", fontSize: 13, fontFamily: "inherit", fontWeight: 600, lineHeight: "normal" }}>
            ⬇ Excel
          </button>
        </div>
      </div>

      <div role="tablist" aria-label="Budget year" style={{ display: "inline-flex", flexWrap: "wrap", gap: 4, background: "#fff", border: "1px solid #e0d5cc", borderRadius: 999, padding: 4, marginBottom: 14 }}>
        {yearTabs.map(y => {
          const active = y === year;
          return (
            <button key={y} type="button" role="tab" aria-selected={active} onClick={() => { setYear(y); setEditing(null); }}
              style={{ border: "none", borderRadius: 999, padding: "6px 16px", background: active ? "#c4704a" : "transparent", color: active ? "#fff" : "#7a6a5a", fontWeight: active ? 700 : 500, fontSize: 14, fontFamily: "inherit", cursor: "pointer", lineHeight: "normal" }}>
              {y}
            </button>
          );
        })}
      </div>

      {showSetupBanner && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", justifyContent: "space-between", background: "#fff8ee", border: "1px solid #f0dcc0", borderRadius: 12, padding: "12px 14px", marginBottom: 14 }}>
          <div style={{ fontSize: 13, color: "#6a5a48", lineHeight: 1.5, flex: "1 1 280px" }}>
            <strong style={{ color: "#3a2a1a" }}>{year} has no edit history.</strong>{" "}
            Replace it with the {year - 1} lines and monthly budgets. Actuals start blank, no months are checked, and {year - 1} is left as it is.
          </div>
          <button type="button" onClick={setupYearFromPrior}
            style={{ background: "#c4704a", color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontSize: 13, fontFamily: "inherit", fontWeight: 700, lineHeight: "normal" }}>
            {setupLabel}
          </button>
        </div>
      )}

      {isEditor && addOpen && (
        <div style={{ background: "#fff", borderRadius: 12, padding: "16px 18px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", margin: "8px 0 14px", display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 240px" }}>
            <label style={{ fontSize: 11, color: "#9a8a7a", fontWeight: 700, display: "block", marginBottom: 4 }}>NEW LINE NAME</label>
            <input autoFocus value={newLabel} onChange={e => setNewLabel(e.target.value)} onKeyDown={e => e.key === "Enter" && addCustomLine()} placeholder="e.g. Influencer Marketing"
              style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #e0d5cc", fontSize: 13, fontFamily: "inherit", boxSizing: "border-box" }} />
          </div>
          <div style={{ flex: "0 1 230px" }}>
            <label style={{ fontSize: 11, color: "#9a8a7a", fontWeight: 700, display: "block", marginBottom: 4 }}>UNDER SECTION</label>
            <select value={newSection} onChange={e => setNewSection(e.target.value)}
              style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #e0d5cc", fontSize: 13, fontFamily: "inherit", background: "#fff", cursor: "pointer" }}>
              {BUDGET_ADDABLE_SECTIONS.map(s => <option key={s.label} value={s.label}>{s.label}</option>)}
            </select>
          </div>
          <button onClick={addCustomLine} style={{ background: "#c4704a", color: "#fff", border: "none", borderRadius: 8, padding: "9px 16px", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>Add</button>
          <button onClick={() => { setAddOpen(false); setNewLabel(""); }} style={{ background: "#f0ebe4", color: "#7a6a5a", border: "none", borderRadius: 8, padding: "9px 14px", cursor: "pointer", fontSize: 13 }}>Cancel</button>
        </div>
      )}
      <p style={{ color: "#9a8a7a", fontSize: 13, marginBottom: 16 }}>
        Monthly Budgeted target vs actuals per month, with live Net Profit (RM).{" "}
        Click any cell to edit · click a month header to mark it checked/good · 🗑 remove a line · ➕ add a line.
      </p>
      {gstLoadError && (
        <div style={{ background: "#fdeceb", border: "1px solid #f3c9c6", borderRadius: 10, padding: "10px 14px", marginBottom: 16, fontSize: 12.5, color: "#8a3a32" }}>
          {gstLoadError}
        </div>
      )}
      {isEditor && (!hasHidden || !hasCustom) && (
        <div style={{ background: "#fff8ee", border: "1px solid #f0dcc0", borderRadius: 10, padding: "10px 14px", marginBottom: 16, fontSize: 12.5, color: "#8a6a3a" }}>
          ⚙️ To enable {[!hasHidden && "remove/restore", !hasCustom && "add custom lines"].filter(Boolean).join(" and ")}, run this once in Supabase → SQL Editor:
          <code style={{ display: "block", background: "#fff", border: "1px solid #eee", borderRadius: 6, padding: "8px 10px", marginTop: 6, color: "#5a4a3a", whiteSpace: "pre-wrap" }}>
            alter table budget_lines add column if not exists hidden boolean not null default false;{"\n"}alter table budget_lines add column if not exists is_custom boolean not null default false;{"\n"}alter table budget_lines add column if not exists label text;{"\n"}alter table budget_lines add column if not exists section text;
          </code>
        </div>
      )}

      {/* SUMMARY */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginBottom: 18 }}>
        <div style={{ background: "#fff", borderRadius: 14, padding: "16px 18px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#9a8a7a", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>Net Profit (Actual YTD)</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: net.total >= 0 ? "#2ecc71" : "#e74c3c" }}>RM {bFmt(net.total)}</div>
        </div>
        <div style={{ background: "#fff", borderRadius: 14, padding: "16px 18px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#9a8a7a", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 6 }}>Months Checked</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: "#c4704a" }}>{BUDGET_MONTHS.filter(m => monthStatus[m]).length} / 12</div>
        </div>
      </div>

      {/* GRID */}
      <div style={{ background: "#fff", borderRadius: 16, boxShadow: "0 2px 12px rgba(0,0,0,0.06)", overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", fontSize: 12, width: "100%", minWidth: labelColW + budgetColW + monthColW * 12 + totalColW }}>
          <thead>
            <tr>
              <th style={{ ...stickyLabel({ textAlign: "left", padding: cellPad, borderBottom: "2px solid #eadfd5", color: "#9a8a7a", fontSize: 11 }) }}>Line Item</th>
              <th style={{ minWidth: budgetColW, padding: cellPad, textAlign: "right", background: "#fbeecb", borderBottom: "2px solid #eadfd5", color: "#7a6a5a", fontSize: 10, fontWeight: 700 }}>MONTHLY<br/>BUDGETED</th>
              {BUDGET_MONTHS.map(m => (
                <th key={m} onClick={() => isEditor && toggleMonth(m)}
                  title={isEditor ? (monthStatus[m] ? "Checked & good — click to unmark" : "Not checked — click to mark good") : ""}
                  style={{ minWidth: monthColW, padding: cellPad, textAlign: "right", background: monthBg(m), borderBottom: "2px solid #eadfd5", color: "#5a4a3a", fontSize: 11, fontWeight: 700, cursor: isEditor ? "pointer" : "default", whiteSpace: "nowrap" }}>
                  {m}-{String(year).slice(2)} {monthStatus[m] ? "✓" : ""}
                </th>
              ))}
              <th style={{ minWidth: totalColW, padding: cellPad, textAlign: "right", background: headerBg, borderBottom: "2px solid #eadfd5", color: "#7a6a5a", fontSize: 11, fontWeight: 700 }}>TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 && (
              <tr><td colSpan={15} style={{ padding: "30px", textAlign: "center", color: "#9a8a7a" }}>No line items have been shared with staff yet.</td></tr>
            )}
            {visibleRows.map((row, i) => {
              if (row.kind === "group") return (
                <tr key={"g" + i}><td colSpan={15} style={{ ...stickyLabel({ padding: "14px 8px 5px" }), fontSize: 13, fontWeight: 800, color: "#c4704a", textTransform: "uppercase", letterSpacing: 0.5 }}>{row.label}</td></tr>
              );
              if (row.kind === "sub") return (
                <tr key={"s" + i}><td colSpan={15} style={{ ...stickyLabel({ padding: "9px 8px 3px" }), fontSize: 12, fontWeight: 700, color: "#7a6a5a" }}>{row.label}</td></tr>
              );

              const isComputed = row.kind !== "input";
              const isNet = row.kind === "net";
              const isNpm = row.kind === "npm";
              const emph = row.kind === "subtotal" || isNet;
              const rowBg = isNet ? "#fdf6f1" : row.emphasis ? "#fbf9f7" : isComputed ? "#fcfaf8" : "#fff";

              return (
                <tr key={row.key} style={{ background: row.archived ? "#f4f1ee" : rowBg, borderTop: emph ? "1px solid #eadfd5" : "1px solid #f6f1ec", opacity: row.archived ? 0.6 : 1 }}>
                  <td style={{ ...stickyLabel({ background: row.archived ? "#f4f1ee" : rowBg }), padding: cellPad, color: emph ? "#3a2a1a" : "#5a4a3a", fontWeight: emph ? 700 : 400 }}>
                    {isEditor && row.key && !isComputed && !row.archived && hasHidden && row.autoSource !== "gst" && (
                      <button title="Remove this line (excluded from totals; restorable)" onClick={() => deleteLine(row.key, row.label)}
                        style={{ marginRight: 6, border: "none", background: "transparent", cursor: "pointer", fontSize: 12, opacity: 0.55 }}>🗑</button>
                    )}
                    {isEditor && row.archived && (
                      <button title="Restore this line" onClick={() => setLineHidden(row.key, false)}
                        style={{ marginRight: 6, border: "1px solid #cdbfb3", background: "#fff", borderRadius: 6, cursor: "pointer", fontSize: 11, padding: "1px 7px", color: "#7a6a5a" }}>↩ Restore</button>
                    )}
                    <span style={{ textDecoration: row.archived ? "line-through" : "none" }}>{row.label}</span>
                    {row.custom && <span title="Custom line" style={{ marginLeft: 5, fontSize: 10, color: "#c4704a", background: "#fde8d8", padding: "1px 5px", borderRadius: 99 }}>custom</span>}
                    {row.autoActual && <span title={row.autoSource === "gst" ? "Auto-calculated: 9/109 of Singapore deal amounts on the Traffic Board" : "Actuals auto-linked from Scoreboard Sales Closed"} style={{ marginLeft: 5, color: "#c4704a" }}>🔗</span>}
                  </td>

                  {/* Budget */}
                  <td onClick={() => isEditor && !isComputed && startEdit(row.key, "budget")}
                    style={{ padding: cellPad, textAlign: "right", background: "#fdf6e3", fontWeight: emph ? 700 : 500, cursor: isEditor && !isComputed ? "pointer" : "default", color: "#5a4a3a" }}>
                    {editing === `${row.key}:budget`
                      ? <input autoFocus type="number" value={editVal} onChange={e => setEditVal(e.target.value)} onBlur={() => saveEdit(row.key, "budget")} onKeyDown={e => e.key === "Enter" && saveEdit(row.key, "budget")} style={{ width: budgetColW - 16, textAlign: "right", border: "1px solid #c4704a", borderRadius: 5, padding: "3px 4px", font: "inherit" }} />
                      : (isNpm ? "" : bFmt(row.budget))}
                  </td>

                  {/* Months */}
                  {BUDGET_MONTHS.map(m => {
                    const auto = row.autoActual;
                    const editable = isEditor && !isComputed && !auto;
                    const cellId = `${row.key}:${m}`;
                    const display = isNpm ? (row.pct[m] ? row.pct[m].toFixed(1) + "%" : "–") : bFmt(row.actuals[m]);
                    return (
                      <td key={m} onClick={() => editable && startEdit(row.key, m)}
                        style={{ padding: cellPad, textAlign: "right", background: monthBg(m), cursor: editable ? "pointer" : "default", color: isNet ? (row.actuals[m] >= 0 ? "#1e9e57" : "#c0392b") : "#5a4a3a", fontWeight: emph ? 700 : 400, whiteSpace: "nowrap" }}>
                        {editing === cellId
                          ? <input autoFocus type="number" value={editVal} onChange={e => setEditVal(e.target.value)} onBlur={() => saveEdit(row.key, m)} onKeyDown={e => e.key === "Enter" && saveEdit(row.key, m)} style={{ width: monthColW - 16, textAlign: "right", border: "1px solid #c4704a", borderRadius: 5, padding: "3px 4px", font: "inherit" }} />
                          : <>{display}{auto && row.actuals[m] !== 0 && <span style={{ color: "#c4704a", marginLeft: 2 }}>🔗</span>}</>}
                      </td>
                    );
                  })}

                  {/* Total */}
                  <td style={{ padding: cellPad, textAlign: "right", background: headerBg, fontWeight: 700, color: isNet ? (row.total >= 0 ? "#1e9e57" : "#c0392b") : "#3a2a1a", whiteSpace: "nowrap" }}>
                    {isNpm ? (row.total ? row.total.toFixed(1) + "%" : "–") : bFmt(row.total)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* LEGEND */}
      <div style={{ display: "flex", gap: 18, marginTop: 12, fontSize: 12, color: "#9a8a7a", flexWrap: "wrap" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 12, height: 12, background: "#eafaf1", border: "1px solid #bfe9cf", borderRadius: 3 }} /> Month checked & good</span>
        <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 12, height: 12, background: "#fdeceb", border: "1px solid #f3c9c6", borderRadius: 3 }} /> Month not checked</span>
        <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 12, height: 12, background: "#fdf6e3", border: "1px solid #ecd9a8", borderRadius: 3 }} /> Monthly budgeted</span>
        {isEditor && <span>🔗 auto-calculated — Total Sales from the Scoreboard, GST from Singapore deals (9/109)</span>}
      </div>

      {/* AUDIT TRAIL */}
      {isEditor && (
        <div style={{ background: "#fff", borderRadius: 16, padding: "18px 22px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", marginTop: 22 }}>
          <button onClick={() => setShowAudit(s => !s)} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 15, fontWeight: 700, color: "#3a2a1a", padding: 0, display: "flex", alignItems: "center", gap: 8 }}>
            🕒 Audit Trail <span style={{ fontSize: 12, color: "#9a8a7a", fontWeight: 400 }}>({audit.length})</span>
            <span style={{ fontSize: 12, color: "#c4704a" }}>{showAudit ? "▲ hide" : "▼ show"}</span>
          </button>
          {showAudit && (
            <div style={{ marginTop: 14 }}>
              {audit.length === 0 && <div style={{ color: "#9a8a7a", fontSize: 13 }}>No edits recorded yet.</div>}
              {audit.map(a => (
                <div key={a.id} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "baseline", padding: "8px 0", borderBottom: "1px solid #f8f5f2", fontSize: 12.5 }}>
                  <span style={{ fontWeight: 700, color: "#3a2a1a" }}>{a.user_name || "—"}</span>
                  <span style={{ color: "#7a6a5a" }}>
                    {a.field === "month_status" ? <>marked <strong>{a.month} {a.year}</strong> {a.new_value}</>
                      : a.field === "year_setup" ? <>set up <strong>{a.year}</strong> from {a.old_value} · {a.new_value}</>
                      : a.field === "visibility" ? <>set <strong>{labelOf(a.line_key)}</strong> {a.new_value}</>
                      : a.field === "add_line" ? <>added line <strong>{a.new_value}</strong> under {a.old_value}</>
                      : a.field === "delete" ? <>removed <strong>{labelOf(a.line_key)}</strong></>
                      : a.field === "restore" ? <>restored <strong>{labelOf(a.line_key)}</strong></>
                      : <>changed <strong>{labelOf(a.line_key)}</strong>{a.month ? ` · ${a.month}` : " · budget"}</>}
                  </span>
                  {["budget", "actual"].includes(a.field) && <span style={{ color: "#9a8a7a" }}>{bFmt(a.old_value)} → {bFmt(a.new_value)}</span>}
                  <span style={{ marginLeft: "auto", color: "#b0a294", fontSize: 11 }}>{budgetAuditTime(a.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── DOCS PAGE ─────────────────────────────────────────────────────────────────

function DocNode({ node, idx }) {
  const A = "#c4704a"; // brand orange
  switch (node.t) {
    case "h1": return <h2 key={idx} style={{ fontSize: 24, fontWeight: 800, color: "#3a2a1a", margin: "0 0 20px", letterSpacing: "-0.3px" }}>{node.c}</h2>;
    case "h2": return <h3 key={idx} style={{ fontSize: 16, fontWeight: 700, color: A, margin: "28px 0 10px", paddingBottom: 6, borderBottom: "2px solid #fde8d8", textTransform: "uppercase", letterSpacing: "0.5px" }}>{node.c}</h3>;
    case "h3": return <h4 key={idx} style={{ fontSize: 14, fontWeight: 700, color: "#5a4a3a", margin: "16px 0 6px" }}>{node.c}</h4>;
    case "p":  return <p key={idx} style={{ fontSize: 14, color: "#5a4a3a", lineHeight: 1.75, margin: "8px 0" }}>{node.c}</p>;
    case "callout": return (
      <div key={idx} style={{ background: "#fffbf5", border: "1.5px solid #fde8d8", borderLeft: `4px solid ${A}`, borderRadius: 10, padding: "14px 18px", margin: "16px 0" }}>
        <p style={{ fontSize: 14, color: "#5a4a3a", lineHeight: 1.7, margin: 0, fontStyle: "italic" }}>{node.c}</p>
      </div>
    );
    case "ul": return (
      <ul key={idx} style={{ margin: "8px 0 12px", paddingLeft: 0, listStyle: "none" }}>
        {node.items.map((item, j) => (
          <li key={j} style={{ display: "flex", gap: 10, marginBottom: 7, fontSize: 14, color: "#5a4a3a", lineHeight: 1.6 }}>
            <span style={{ color: A, fontWeight: 800, flexShrink: 0, marginTop: 1 }}>›</span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    );
    case "ol": return (
      <ol key={idx} style={{ margin: "8px 0 12px", paddingLeft: 0, listStyle: "none", counterReset: "doc-ol" }}>
        {node.items.map((item, j) => (
          <li key={j} style={{ display: "flex", gap: 12, marginBottom: 9, fontSize: 14, color: "#5a4a3a", lineHeight: 1.6 }}>
            <span style={{ background: "#fde8d8", color: A, fontWeight: 800, fontSize: 12, minWidth: 24, height: 24, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{j+1}</span>
            <span>{item}</span>
          </li>
        ))}
      </ol>
    );
    case "steps": return (
      <div key={idx} style={{ margin: "12px 0 16px", display: "flex", flexDirection: "column", gap: 10 }}>
        {node.items.map((step, j) => (
          <div key={j} style={{ background: "#faf7f3", borderRadius: 10, padding: "12px 16px", borderLeft: `3px solid ${A}` }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: A, marginBottom: 4 }}>{step.label}</div>
            <div style={{ fontSize: 13, color: "#5a4a3a", lineHeight: 1.6 }}>{step.desc}</div>
          </div>
        ))}
      </div>
    );
    case "kv": return (
      <div key={idx} style={{ margin: "10px 0 14px", display: "flex", flexDirection: "column", gap: 8 }}>
        {node.items.map((row, j) => (
          <div key={j} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#faf7f3", borderRadius: 8, padding: "10px 16px" }}>
            <span style={{ fontSize: 13, color: "#5a4a3a", fontWeight: 600 }}>{row.key}</span>
            <span style={{ fontSize: 13, fontWeight: 800, color: A, background: "#fde8d8", padding: "3px 12px", borderRadius: 99 }}>{row.val}</span>
          </div>
        ))}
      </div>
    );
    case "divider": return <hr key={idx} style={{ border: "none", borderTop: "2px solid #f0ebe4", margin: "24px 0" }} />;
    default: return null;
  }
}

function DocsPage({ docModal, setDocModal }) {
  if (docModal) {
    const doc = CORE_DOCS.find(d => d.id === docModal);
    return (
      <div>
        <button onClick={() => setDocModal(null)} style={{ background: "#faf7f3", color: "#7a6a5a", border: "1px solid #e8ddd5", borderRadius: 8, padding: "7px 14px", cursor: "pointer", fontSize: 13, marginBottom: 20, display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600 }}>
          ← Back to Documents
        </button>
        <div style={{ background: "#fff", borderRadius: 16, padding: "32px 36px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", maxWidth: 720 }}>
          {/* Doc header */}
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 6 }}>
            <div style={{ width: 52, height: 52, borderRadius: 14, background: "#fde8d8", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, flexShrink: 0 }}>{doc.icon}</div>
            <div style={{ flex: 1 }}>
              <h2 style={{ fontSize: 20, fontWeight: 800, color: "#3a2a1a", margin: 0 }}>{doc.title}</h2>
              <div style={{ fontSize: 12, color: "#9a8a7a", marginTop: 3 }}>{doc.desc}</div>
            </div>
            <span style={{ background: "#fde8d8", color: "#c4704a", fontSize: 11, fontWeight: 700, padding: "3px 12px", borderRadius: 99, flexShrink: 0 }}>READ ONLY</span>
          </div>
          <hr style={{ border: "none", borderTop: "2px solid #f0ebe4", margin: "20px 0" }} />
          {/* Doc body */}
          <div>
            {doc.nodes.map((node, i) => <DocNode key={i} node={node} idx={i} />)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, color: "#3a2a1a", marginBottom: 6 }}>📁 Core Documents</h2>
      <p style={{ color: "#9a8a7a", fontSize: 13, marginBottom: 24 }}>Read-only reference documents for all team members.</p>
      <div className="docs-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16 }}>
        {CORE_DOCS.map(doc => (
          <div key={doc.id} onClick={() => setDocModal(doc.id)}
            style={{ background: "#fff", borderRadius: 16, padding: "28px 24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", cursor: "pointer", transition: "all 0.2s", border: "1.5px solid transparent" }}
            onMouseEnter={e => { e.currentTarget.style.transform="translateY(-3px)"; e.currentTarget.style.boxShadow="0 8px 24px rgba(196,112,74,0.12)"; e.currentTarget.style.borderColor="#fde8d8"; }}
            onMouseLeave={e => { e.currentTarget.style.transform="none"; e.currentTarget.style.boxShadow="0 2px 12px rgba(0,0,0,0.06)"; e.currentTarget.style.borderColor="transparent"; }}>
            <div style={{ width: 48, height: 48, borderRadius: 12, background: "#fde8d8", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, marginBottom: 16 }}>{doc.icon}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#3a2a1a", marginBottom: 6 }}>{doc.title}</div>
            <div style={{ fontSize: 12, color: "#9a8a7a", lineHeight: 1.5, marginBottom: 14 }}>{doc.desc}</div>
            <div style={{ fontSize: 12, color: "#c4704a", fontWeight: 700, display: "flex", alignItems: "center", gap: 4 }}>🔒 Read Only · Click to view →</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── ADMIN PAGE ────────────────────────────────────────────────────────────────

function AdminPage({ users, setUsers, leaveRequests, setLeaveRequests, checklists }) {
  const staffList = users.filter(u => u.role !== "admin");
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`;

  // User management
  const [userModal, setUserModal] = useState(null); // null | "add" | userId
  const [userForm, setUserForm] = useState({ name: "", email: "", password: "", role: "staff", title: "" });
  const [userMsg, setUserMsg] = useState("");

  function genAvatar(name) {
    return name.trim().split(/\s+/).map(w => w[0] || "").join("").substring(0, 2).toUpperCase() || "?";
  }

  function openAddUser() {
    setUserForm({ name: "", email: "", password: "", role: "staff", title: "" });
    setUserMsg("");
    setUserModal("add");
  }

  function openEditUser(u) {
    setUserForm({ name: u.name, email: u.email, password: "", role: u.role, title: u.title || "" });
    setUserMsg("");
    setUserModal(u.id);
  }

  async function handleSaveUser() {
    const name = userForm.name.trim();
    const email = userForm.email.trim().toLowerCase();
    const title = userForm.title.trim();
    const nextPassword = userForm.password;
    const changingPassword = nextPassword.trim().length > 0;
    if (!name || !email || !title || (userModal === "add" && !changingPassword)) {
      setUserMsg("Please fill in all fields."); return;
    }
    const avatar = genAvatar(name);
    const profile = { name, email, role: userForm.role, job_title: title, avatar };

    if (userModal === "add") {
      const { data, error } = await supabase.from("users").insert({
        ...profile,
        annual_left: 12,
      }).select(USER_PUBLIC_COLUMNS).single();
      if (error || !data) { setUserMsg("❌ Failed: " + (error?.message || "unknown error")); return; }
      const { error: pwError } = await supabase.rpc("set_user_password", {
        p_user_id: data.id,
        p_password: nextPassword,
      });
      if (pwError) {
        await supabase.from("users").delete().eq("id", data.id);
        setUserMsg("❌ Failed to set password: " + (pwError.message || "unknown error"));
        return;
      }
      setUsers(prev => [...prev, mapUser(data)]);
      setUserMsg("✅ User added!");
      setTimeout(() => setUserModal(null), 800);
    } else {
      const { error } = await supabase.from("users").update(profile).eq("id", userModal);
      if (error) { setUserMsg("❌ Failed: " + (error.message || "unknown error")); return; }
      if (changingPassword) {
        const { error: pwError } = await supabase.rpc("set_user_password", {
          p_user_id: userModal,
          p_password: nextPassword,
        });
        if (pwError) {
          setUsers(prev => prev.map(u => u.id !== userModal ? u : {
            ...u, name, email, role: userForm.role, title, avatar,
          }));
          setUserMsg("❌ Profile saved, but password was not updated: " + (pwError.message || "unknown error"));
          return;
        }
      }
      setUsers(prev => prev.map(u => u.id !== userModal ? u : {
        ...u, name, email, role: userForm.role, title, avatar,
      }));
      setUserMsg("✅ Updated!");
      setTimeout(() => setUserModal(null), 800);
    }
  }

  async function handleDeleteUser(uid) {
    if (!window.confirm("Delete this user? This cannot be undone.")) return;
    const { error } = await supabase.from("users").delete().eq("id", uid);
    if (error) { alert("Failed to delete user."); return; }
    setUsers(prev => prev.filter(u => u.id !== uid));
  }

  return (
    <div>
      <h2 style={{ fontSize: 22, fontWeight: 700, color: "#3a2a1a", marginBottom: 6 }}>⚙️ Admin Overview</h2>
      <p style={{ color: "#9a8a7a", fontSize: 13, marginBottom: 24 }}>Full team snapshot for supervisors and admins.</p>

      <div className="admin-stats-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16, marginBottom: 28 }}>
        {[
          { label: "Total Staff", value: staffList.length, color: "#c4704a", icon: "👥" },
          { label: "Pending Leave", value: leaveRequests.filter(l=>l.status==="Pending").length, color: "#f39c12", icon: "⏳" },
          { label: "Approved Leave", value: leaveRequests.filter(l=>l.status==="Approved").length, color: "#2ecc71", icon: "✅" },
          { label: "Checklists Submitted", value: staffList.filter(u=>checklists[u.id]?.[monthKey]).length, color: "#a07ab8", icon: "📋" },
        ].map(stat => (
          <div key={stat.label} style={{ background: "#fff", borderRadius: 14, padding: "20px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)", textAlign: "center" }}>
            <div style={{ fontSize: 24, marginBottom: 6 }}>{stat.icon}</div>
            <div style={{ fontSize: 32, fontWeight: 800, color: stat.color }}>{stat.value}</div>
            <div style={{ fontSize: 12, color: "#9a8a7a" }}>{stat.label}</div>
          </div>
        ))}
      </div>

      <div style={{ background: "#fff", borderRadius: 16, padding: "24px", boxShadow: "0 2px 12px rgba(0,0,0,0.06)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <div style={{ fontWeight: 700, color: "#3a2a1a", fontSize: 15 }}>Staff Management</div>
          <button onClick={openAddUser} style={{ background: "#c4704a", color: "#fff", border: "none", borderRadius: 8, padding: "8px 18px", cursor: "pointer", fontSize: 13, fontWeight: 700 }}>+ Add User</button>
        </div>
        <div className="table-scroll">
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr>
                {["Staff Member", "Role", "Title", "Checklist", "Actions"].map(h => (
                  <th key={h} style={{ textAlign: "left", padding: "8px 12px", color: "#9a8a7a", fontWeight: 700, borderBottom: "2px solid #f0ebe4" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.filter(u => u.role !== "admin").map(u => {
                const cl = checklists[u.id]?.[monthKey];
                const score = cl ? pct(cl.checks) : null;
                return (
                  <tr key={u.id} style={{ borderBottom: "1px solid #f8f5f2" }}>
                    <td style={{ padding: "12px 12px" }}>
                      <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                        <div style={{ width:28, height:28, borderRadius:"50%", background:"#c4704a", color:"#fff", display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:700 }}>{u.avatar}</div>
                        <span style={{ fontWeight:600, color:"#3a2a1a" }}>{u.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: "12px", color:"#7a6a5a", textTransform: "capitalize" }}>{u.role}</td>
                    <td style={{ padding: "12px", color:"#7a6a5a" }}>{u.title}</td>
                    <td style={{ padding: "12px" }}>
                      {score !== null
                        ? <span style={{ background: score>=80?"#eafaf1":score>=60?"#fff4e0":"#fdf0f0", color:score>=80?"#27ae60":score>=60?"#f39c12":"#e74c3c", fontWeight:700, fontSize:12, padding:"3px 10px", borderRadius:99 }}>{score}%</span>
                        : <span style={{ color:"#c0b5ae", fontSize:12 }}>—</span>}
                    </td>
                    <td style={{ padding: "12px" }}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => openEditUser(u)} style={{ background: "#f0ebe4", color: "#7a6a5a", border: "none", borderRadius: 7, padding: "5px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600 }}>✏️ Edit</button>
                        <button onClick={() => handleDeleteUser(u.id)} style={{ background: "#fdf0f0", color: "#e74c3c", border: "none", borderRadius: 7, padding: "5px 10px", cursor: "pointer", fontSize: 12 }}>🗑</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit User Modal */}
      {userModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}>
          <div style={{ background: "#fff", borderRadius: 20, padding: "32px 28px", width: 440, maxWidth: "100%", boxShadow: "0 8px 40px rgba(0,0,0,0.2)", maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ fontWeight: 700, fontSize: 17, color: "#3a2a1a", marginBottom: 20 }}>
              {userModal === "add" ? "Add New User" : "Edit User"}
            </div>
            <div style={{ display: "grid", gap: 14 }}>
              <div>
                <label style={labelStyle}>Full Name</label>
                <input value={userForm.name} onChange={e => setUserForm({...userForm, name: e.target.value})} placeholder="First Last" style={inputStyle} />
              </div>
              {userForm.name.trim() && (
                <div style={{ fontSize: 12, color: "#9a8a7a", marginTop: -8 }}>
                  Avatar: <span style={{ display:"inline-flex", width:22, height:22, borderRadius:"50%", background:"#c4704a", color:"#fff", alignItems:"center", justifyContent:"center", fontSize:10, fontWeight:700, marginLeft:4 }}>{genAvatar(userForm.name)}</span>
                </div>
              )}
              <div>
                <label style={labelStyle}>Email</label>
                <input type="email" value={userForm.email} onChange={e => setUserForm({...userForm, email: e.target.value})} placeholder="name@saltycustoms.com" style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>Password</label>
                <input
                  type="password"
                  value={userForm.password}
                  onChange={e => setUserForm({...userForm, password: e.target.value})}
                  placeholder={userModal === "add" ? "Set a password" : "Leave blank to keep current password"}
                  autoComplete="new-password"
                  style={inputStyle}
                />
              </div>
              <div>
                <label style={labelStyle}>Role</label>
                <select value={userForm.role} onChange={e => setUserForm({...userForm, role: e.target.value})} style={inputStyle}>
                  <option value="staff">Staff</option>
                  <option value="supervisor">Supervisor</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <div>
                <label style={labelStyle}>Job Title</label>
                <input value={userForm.title} onChange={e => setUserForm({...userForm, title: e.target.value})} placeholder="e.g. Sales Executive" style={inputStyle} />
              </div>
              {userMsg && <div style={{ color: userMsg.startsWith("✅") ? "#2ecc71" : "#e74c3c", fontSize: 13, fontWeight: 600 }}>{userMsg}</div>}
              <div style={{ display: "flex", gap: 10, marginTop: 4 }}>
                <button onClick={handleSaveUser} style={{ flex: 1, background: "#c4704a", color: "#fff", border: "none", borderRadius: 10, padding: "12px", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
                  {userModal === "add" ? "Add User" : "Save Changes"}
                </button>
                <button onClick={() => setUserModal(null)} style={{ background: "#f0ebe4", color: "#7a6a5a", border: "none", borderRadius: 10, padding: "12px 18px", fontSize: 14, cursor: "pointer" }}>Cancel</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── SHARED STYLES ─────────────────────────────────────────────────────────────

const inputStyle = {
  width: "100%",
  padding: "10px 14px",
  border: "1.5px solid #e8ddd5",
  borderRadius: 10,
  fontSize: 14,
  outline: "none",
  fontFamily: '-apple-system, "SF Pro Text", "Helvetica Neue", Arial, sans-serif',
  background: "#fff",
  color: "#3a2a1a",
  boxSizing: "border-box",
};

const labelStyle = {
  fontSize: 12,
  fontWeight: 700,
  color: "#7a6a5a",
  textTransform: "uppercase",
  letterSpacing: 0.5,
  display: "block",
  marginBottom: 6,
};
