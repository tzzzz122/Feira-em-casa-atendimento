import express from "express";

const app = express();
app.use(express.json({ limit: "1mb" }));

const PORT = process.env.PORT || 3000;
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "";
const ZAPI_SEND_URL = process.env.ZAPI_SEND_URL || "";
const ZAPI_TOKEN = process.env.ZAPI_TOKEN || "";
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";

// Simple in-memory handoff state. For production with multiple instances,
// replace this Map with Redis or a persistent database.
const humanQueue = new Map();

function getPhone(payload) {
  return payload.phone || payload.from || payload.sender?.phone ||
    payload.chat?.phone || payload.data?.phone || payload.data?.from || "";
}
function getMessage(payload) {
  return payload.text?.message || payload.message?.text ||
    payload.body || payload.text || payload.data?.message || "";
}
function isHumanRequest(text) {
  return /(atendente|humano|pessoa|manu|falar com alguém|falar com alguem)/i.test(text);
}

async function sendWhatsApp(phone, message) {
  if (!ZAPI_SEND_URL || !ZAPI_TOKEN) {
    console.warn("Envie ZAPI_SEND_URL e ZAPI_TOKEN para habilitar respostas.");
    return false;
  }
  // Adapt this request body/header to the exact endpoint shown in your
  // Z-API Omni account/API documentation before enabling live sending.
  const response = await fetch(ZAPI_SEND_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${ZAPI_TOKEN}`
    },
    body: JSON.stringify({ phone, message })
  });
  if (!response.ok) {
    console.error("Falha ao enviar mensagem:", response.status, await response.text());
    return false;
  }
  return true;
}

async function askAssistant(userMessage) {
  if (!OPENAI_API_KEY) return
    "Olá! Sou a assistente virtual da A Feira em Sua Casa. Como posso ajudar?";
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      instructions:
        "Você é a assistente virtual da A Feira em Sua Casa. " +
        "Responda em português brasileiro, com cordialidade e objetividade. " +
        "Não invente preços, estoque, prazos ou políticas. Se não souber, " +
        "ofereça encaminhar para a atendente humana Manu.",
      input: userMessage
    })
  });
  if (!response.ok) throw new Error(`OpenAI API respondeu ${response.status}`);
  const data = await response.json();
  return data.output_text || "Vou encaminhar sua dúvida para a Manu.";
}

app.get("/health", (_req, res) => res.json({ ok: true, service: "feira-atendimento" }));

app.post("/zapi/webhook", async (req, res) => {
  if (WEBHOOK_SECRET && req.get("x-webhook-secret") !== WEBHOOK_SECRET) {
    return res.status(401).json({ error: "unauthorized" });
  }

  // Acknowledge quickly; processing follows.
  res.status(200).json({ received: true });

  try {
    const payload = req.body || {};
    console.log("Webhook recebido:", JSON.stringify(payload).slice(0, 4000));

    const phone = getPhone(payload);
    const message = String(getMessage(payload) || "").trim();
    if (!phone || !message) return;

    if (isHumanRequest(message)) {
      humanQueue.set(phone, { assignedTo: "Manu", since: new Date().toISOString() });
      await sendWhatsApp(phone,
        "Vou encaminhar você para a Manu, nossa atendente. 😊 " +
        "Ela continuará seu atendimento em instantes. Obrigado por aguardar!");
      return;
    }

    if (humanQueue.has(phone)) {
      console.log(`Atendimento de ${phone} está com Manu; bot pausado.`);
      return;
    }

    const answer = await askAssistant(message);
    await sendWhatsApp(phone, answer);
  } catch (error) {
    console.error("Erro ao processar webhook:", error);
  }
});

// Manu ou um operador pode pausar o bot para um número.
app.post("/handoff/pause", (req, res) => {
  const { phone } = req.body || {};
  if (!phone) return res.status(400).json({ error: "phone obrigatório" });
  humanQueue.set(phone, { assignedTo: "Manu", since: new Date().toISOString() });
  res.json({ ok: true, phone, assignedTo: "Manu", botPaused: true });
});

// Retoma o atendimento automático para um número.
app.post("/handoff/resume", (req, res) => {
  const { phone } = req.body || {};
  if (!phone) return res.status(400).json({ error: "phone obrigatório" });
  humanQueue.delete(phone);
  res.json({ ok: true, phone, botPaused: false });
});

app.get("/handoff/status", (req, res) => {
  const phone = String(req.query.phone || "");
  res.json({ phone, withHuman: humanQueue.has(phone), assignedTo: humanQueue.get(phone)?.assignedTo || null });
});

app.listen(PORT, () => console.log(`Atendimento ativo na porta ${PORT}`));
