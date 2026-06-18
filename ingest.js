import fetch from "node-fetch";
import dotenv from "dotenv";

dotenv.config();

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;
const GEMINI_KEY = process.env.GEMINI_KEY;

/**
 * 1. GEMINI EMBEDDING (3072-dim)
 */
async function embed(text) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${GEMINI_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: {
          parts: [{ text }]
        }
      })
    }
  );

  const data = await res.json();

  if (!data.embedding?.values) {
    throw new Error("Embedding failed: " + JSON.stringify(data));
  }

  return data.embedding.values;
}

/**
 * 2. INSERT INTO SUPABASE
 */
async function insertDocument(content, metadata, embedding) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/documents`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal"
    },
    body: JSON.stringify({
      content,
      metadata,
      embedding
    })
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error("Supabase insert failed: " + err);
  }
}

/**
 * 3. REAL CHUNK DATA — ROI Spectrum Terms & Conditions + Privacy Policy,
 *    split by section so each chunk is one self-contained clause.
 */
const chunks = [
  { content: "These Terms & Conditions (\"Terms\") govern your use of ROI Spectrum's website, services, and platform. By accessing or using our services, you agree to these Terms.", metadata: { source: "terms", section: "intro" } },
  { content: "1. Services Provided. ROI Spectrum offers customized SEO strategies, reporting, and analytics integrations designed to deliver measurable business growth.", metadata: { source: "terms", section: "1. Services Provided" } },
  { content: "2. Eligibility. You must be at least 18 years old to use our services. By using ROI Spectrum, you represent that you meet this requirement.", metadata: { source: "terms", section: "2. Eligibility" } },
  { content: "3. Accounts & Responsibilities. You are responsible for maintaining the confidentiality of your account login details. You agree to provide accurate information when registering. You must not misuse our platform (e.g., attempt to hack, reverse-engineer, or disrupt services).", metadata: { source: "terms", section: "3. Accounts & Responsibilities" } },
  { content: "4. Payments & Subscriptions. Our Starter Plan begins at $89/month with additional customized plans available. Payments are billed in advance on a monthly or annual basis. Refunds are only provided as per our 1 Month Risk-Free Trial policy for first-time custom strategy subscribers.", metadata: { source: "terms", section: "4. Payments & Subscriptions" } },
  { content: "5. Intellectual Property. All content, trademarks, and materials on the platform belong to ROI Spectrum unless otherwise stated. You may not copy, distribute, or use them without permission.", metadata: { source: "terms", section: "5. Intellectual Property" } },
  { content: "6. Limitation of Liability. ROI Spectrum provides services as is. We do not guarantee specific SEO rankings or outcomes. Our liability is limited to the amount paid for the services in the last 3 months.", metadata: { source: "terms", section: "6. Limitation of Liability" } },
  { content: "7. Termination. We may suspend or terminate your account if you violate these Terms. You may cancel your subscription anytime via your account dashboard.", metadata: { source: "terms", section: "7. Termination" } },
  { content: "8. Changes to Terms. We may update these Terms at any time. Continued use of our services means you accept the updated Terms.", metadata: { source: "terms", section: "8. Changes to Terms" } },
  { content: "9. Governing Law. These Terms are governed by the laws of Noida. Any disputes shall be resolved in the courts of Noida.", metadata: { source: "terms", section: "9. Governing Law" } },
  { content: "ROI Spectrum (\"Company\", \"we\", \"our\", or \"us\") values your privacy. This Privacy Policy explains how we collect, use, and protect your personal information when you use our website, services, and platform.", metadata: { source: "privacy", section: "intro" } },
  { content: "1. Information We Collect. Personal Information: Name, email address, company name, billing details when you subscribe. Usage Data: IP address, browser type, pages visited, and time spent on our website. SEO Data: With your permission, we access Google Analytics, Google Search Console, and related integrations to provide measurable insights.", metadata: { source: "privacy", section: "1. Information We Collect" } },
  { content: "2. How We Use Information. We use your information to: deliver customized SEO strategies and reporting; provide customer support and respond to inquiries; improve and update our platform based on usage patterns; send relevant updates, reports, and promotional offers (you can opt out anytime).", metadata: { source: "privacy", section: "2. How We Use Information" } },
  { content: "3. Data Sharing & Disclosure. We do not sell your data. We may share information only with Service Providers (payment processors, hosting partners, analytics tools) and for Legal Obligations if required by law, court order, or government regulation.", metadata: { source: "privacy", section: "3. Data Sharing & Disclosure" } },
  { content: "4. Data Security. We use encryption, secure servers, and access controls to protect your data. However, no online service is 100% secure, and we cannot guarantee absolute security.", metadata: { source: "privacy", section: "4. Data Security" } },
  { content: "5. Cookies & Tracking. We use cookies and similar technologies to improve site performance, track engagement, and personalize content. You can disable cookies in your browser settings.", metadata: { source: "privacy", section: "5. Cookies & Tracking" } },
  { content: "6. Your Rights. You have the right to access, update, or delete your personal information, request data portability, and opt out of marketing communications.", metadata: { source: "privacy", section: "6. Your Rights" } },
  { content: "7. Third-Party Links. Our site may contain links to external websites. We are not responsible for their privacy practices.", metadata: { source: "privacy", section: "7. Third-Party Links" } },
  { content: "8. Contact Us. If you have questions about this Privacy Policy, contact us at Email: growth@roispectrum.com, Phone: +91 998 878 7151, Address: A-21, 1st Floor, Block A, Sector 67, Noida, Uttar Pradesh, 201301.", metadata: { source: "privacy", section: "8. Contact Us" } },

  // --- Rest of the roispectrum.com site (Features, About, How It Works, Pricing, Company, Contact, Blog) ---
  { content: "ROI Spectrum is an SEO and organic growth platform developed and owned by X-Strategy Services LLP, based in India and serving clients worldwide remotely. The platform focuses on data-driven SEO strategies, transparent reporting, and measurable ROI rather than vanity metrics like rankings alone.", metadata: { source: "company", section: "Company Overview" } },
  { content: "ROI Spectrum's mission is to make world-class SEO accessible, transparent, and tailored for businesses that want to grow without gimmicks. The company emphasizes transparency, results-driven strategies, and long-term client partnerships, positioning itself against traditional SEO agencies that rely on vague monthly reports and black-box strategies.", metadata: { source: "about", section: "Mission & Values" } },
  { content: "Key platform features include an AI-powered SEO Strategy Planner that builds a personalized strategy from a client's website, keywords, and competitors; an Activity Selector that lets clients pick high-impact SEO actions; a Dynamic Proposal Generator that turns selected activities into a downloadable proposal; and a unified SEO dashboard for tracking keyword rankings and backlinks. Clients can also rate and review completed work and submit service requests directly from the dashboard. An AI Assistant feature for plain-English Q&A is listed as coming soon.", metadata: { source: "features", section: "Platform Features" } },
  { content: "ROI Spectrum's process has five steps. First, the client submits their website, target keywords, location, and a competitor to generate an initial strategy. Second, the client chooses between the Starter Plan at $89 per month or an Expert-Guided Plan where ROI Spectrum's team selects high-impact activities. Third, the client reviews and activates a custom SEO proposal, with discounts available for 3, 6, or 12-month commitments. Fourth, a dedicated team of 3 to 4 SEO professionals (writers, analysts, strategists) is assigned to the account, with dashboard access to track rankings, approve content, and message the team. Fifth, clients receive real-time WhatsApp alerts for major campaign events like approvals and report drops.", metadata: { source: "howitworks", section: "Process Steps" } },
  { content: "ROI Spectrum offers two pricing structures: Pre-Configured Plans starting with the Starter Plan at $89 per month, and Customized Plans where clients select individual services and the team builds a personalized strategy and budget. Pricing is based on current performance versus opportunity size, competitive difficulty in the client's niche, the scope of work required (content, technical SEO, link building), and the client's business model. Every plan is designed to target positive ROI within 90 days, and discounts are available for 3, 6, or 12-month commitments.", metadata: { source: "pricing", section: "Pricing Structure" } },
  { content: "ROI Spectrum cites the following typical client outcomes: an average 187% increase in traffic, a 42% improvement in conversion rate, a 320% return on investment, and a 94% client retention rate. The company also states that businesses investing in SEO see acquisition costs drop by an average of 40%, can reduce ad spend by around 50%, and may see roughly a 10x return within 12 months.", metadata: { source: "company", section: "Results & Stats" } },
  { content: "ROI Spectrum has worked across industries including technology and SaaS, e-commerce and retail, healthcare and wellness, financial services, education and EdTech, and real estate, and states it has supported over 500 clients ranging from startups to Fortune 500 companies.", metadata: { source: "company", section: "Industries Served" } },
  { content: "ROI Spectrum is based in India and serves clients remotely worldwide. Prospective clients can book a free SEO consultation through the contact page on the website. ROI Spectrum maintains social media presences on LinkedIn, Instagram, X (formerly Twitter), and YouTube under the handle roispectrum.", metadata: { source: "contact", section: "Contact & Social" } },
  { content: "ROI Spectrum is a proprietary platform developed and owned by X-Strategy Services LLP, which also handles all billing and payments for the service securely.", metadata: { source: "about", section: "Legal Entity" } },
  { content: "ROI Spectrum publishes an SEO blog covering topics such as SEO pricing breakdowns, technical and local SEO glossary terms, and client case studies, intended to share expert insights and digital marketing strategy tips.", metadata: { source: "blog", section: "Blog Overview" } }
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 4. MAIN INGESTION LOOP
 */
async function run() {
  console.log("Starting ingestion...");

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];

    console.log(`Embedding chunk ${i + 1}/${chunks.length}`);

    const embedding = await embed(chunk.content);

    console.log(`Inserting chunk ${i + 1}`);

    await insertDocument(chunk.content, chunk.metadata, embedding);

    console.log(`Done chunk ${i + 1}`);

    await sleep(500); // small pause to stay well under free-tier rate limits
  }

  console.log("Ingestion complete \u2714");
}

run().catch(console.error);
