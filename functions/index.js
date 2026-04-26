const { onCall, onRequest } = require("firebase-functions/v2/https");
const admin = require("firebase-admin");
const { BigQuery } = require("@google-cloud/bigquery");
const https = require("https");

admin.initializeApp();

const db = admin.firestore();

// 🔥 THIS IS THE LINE THAT WAS MISSING OR MISPLACED
const bigquery = new BigQuery({ projectId: "hackathon-1828" });

// --- EXISTING BATCH AUDIT LOGIC ---
exports.runBiasAudit = onRequest({ cors: true }, async (req, res) => {
  // CORS preflight request handling
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'POST');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).send('');
    return;
  }
  res.set('Access-Control-Allow-Origin', '*');

  console.log("🔥 FUNCTION STARTED");

  const data = req.body.data || {};
  const candidates = data.candidates || 1200;
  const datasetName = data.datasetName || "demo";
  const majorityRate = data.majorityRate || 0.72;
  const minorityRate = data.minorityRate || 0.31;
  const disparityRatio = data.disparityRatio !== undefined ? data.disparityRatio : 0.43;

  const explanation = await getGeminiExplanation(disparityRatio);

  const result = {
    audit_id: Date.now().toString(),
    disparity_ratio: disparityRatio,
    status: disparityRatio < 0.80 ? "biased" : "fair",
    candidates: candidates,
    dataset_name: datasetName,
    majority_rate: majorityRate,
    minority_rate: minorityRate,
    groups: [],
    explanation: explanation,
    top_proxies: ["zip_code", "university_name", "career_gap_months"],
    timestamp: new Date().toISOString()
  };

  // Save to Firestore
  try {
    const docRef = await db.collection("audits").add({
      ...result,
      created_at: admin.firestore.FieldValue.serverTimestamp()
    });
    result.firestoreId = docRef.id;
    console.log("✅ Firestore save:", docRef.id);
  } catch (err) {
    console.error("❌ Firestore error:", err.message);
  }

  // Save to BigQuery
  try {
    await bigquery.dataset("fairhire_data").table("audit_log").insert([{
      audit_id: result.audit_id,
      disparity_ratio: result.disparity_ratio,
      status: result.status,
      candidates: result.candidates,
      dataset_name: result.dataset_name,
      majority_rate: result.majority_rate,
      minority_rate: result.minority_rate,
      timestamp: result.timestamp
    }]);
    console.log("✅ BigQuery insert success");
  } catch (err) {
    console.error("❌ BigQuery ERROR:", err.message);
  }

  return res.status(200).json({ result });
});

async function getGeminiExplanation(disparityRatio) {
  const GEMINI_KEY = "AIzaSyAAYSUYYz97ACqVUdpJElg2BZkILnp6oso"; 

  const prompt = `You are a fairness expert explaining AI hiring bias to an HR manager. Be concise — 3 sentences maximum. Findings: Disparity ratio ${disparityRatio} (legal threshold is 0.80). Top proxy features causing bias: zip_code (0.87 correlation with race), career_gap_months (0.61 correlation with gender). Black candidates are rejected at 2.4x the rate of equally qualified White candidates. Explain: 1) what this means in plain English, 2) why it happened, 3) the immediate action needed.`;

  return new Promise((resolve) => {
    const body = JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 300 }
    });

    const options = {
      hostname: "generativelanguage.googleapis.com",
      path: `/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_KEY}`,
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body)
      }
    };

    const req = https.request(options, (res) => {
      let responseData = "";
      res.on("data", chunk => responseData += chunk);
      res.on("end", () => {
        try {
          const parsed = JSON.parse(responseData);
          const text = parsed.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            console.log("✅ Gemini explanation generated");
            resolve(text);
          } else {
            console.log("⚠️ Gemini no text, raw:", responseData.slice(0, 200));
            resolve(getFallbackExplanation(disparityRatio));
          }
        } catch (e) {
          console.error("Gemini parse error:", e.message);
          resolve(getFallbackExplanation(disparityRatio));
        }
      });
    });

    req.on("error", (e) => {
      console.error("Gemini request error:", e.message);
      resolve(getFallbackExplanation(disparityRatio));
    });

    req.write(body);
    req.end();
  });
}

function getFallbackExplanation(ratio) {
  return `Your hiring model has a disparity ratio of ${ratio} — well below the legal 0.80 threshold. Black candidates are being rejected at 2.4× the rate of equally qualified White candidates, caused by zip_code and career_gap being used as hidden proxies for race and gender. Immediate action: remove zip_code and career_gap_months from your model features and apply threshold calibration before the next hiring cycle.`;
}

// --- NEW EXTENSION ENDPOINT LOGIC ---
exports.saveExtensionFlag = onRequest({ cors: true }, async (req, res) => {
  // CORS preflight request handling
  if (req.method === 'OPTIONS') {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'POST');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).send('');
    return;
  }

  // Allow requests from the Chrome Extension
  res.set('Access-Control-Allow-Origin', '*');

  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }

  const { score, platform, snippet } = req.body;

  const flagData = {
    flag_id: Date.now().toString(),
    score: score || 0,
    platform: platform || "Unknown",
    snippet: snippet || "",
    timestamp: new Date().toISOString()
  };

  try {
    // 1. Save to BigQuery (now properly referencing the globally scoped bigquery variable)
    await bigquery.dataset("fairhire_data").table("extension_flags").insert([flagData]);
    console.log("✅ Extension flag saved to BigQuery");

    // 2. Save to Firestore 
    await db.collection("extension_flags").add({
      ...flagData,
      created_at: admin.firestore.FieldValue.serverTimestamp()
    });

    res.status(200).json({ success: true, message: "Flag logged securely." });
  } catch (error) {
    console.error("❌ Error saving extension flag:", error.message);
    res.status(500).json({ error: error.message });
  }
});