const express = require('express');
const router = express.Router();
const {
  processWhatsAppAgentMessage,
  buildMetaCloudApiPayload,
  getAgentStats,
} = require('../utils/whatsappAgentEngine');

/**
 * CivicSense AI 2.0 — WhatsApp Integration Routes
 * Supports Meta WhatsApp Business Cloud API webhook & outbound alerts
 * (and gracefully returns a wa.me deep-link when Cloud API env vars aren't configured).
 */

// 0. Generate WhatsApp API Connect Link (GET /api/whatsapp/link?phone=...&text=...)
router.get('/link', (req, res) => {
  const rawPhone = String(req.query.phone || process.env.WHATSAPP_HELPLINE_PHONE || '919999999999');
  let digits = rawPhone.replace(/[^\d]/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  const text = String(
    req.query.text || 'Hi CivicSense AI 2.0! I want to report or track a civic issue.'
  );
  const encoded = encodeURIComponent(text);
  const waApiLink = `https://api.whatsapp.com/send?phone=${digits}&text=${encoded}`;
  const waWebLink = `https://web.whatsapp.com/send?phone=${digits}&text=${encoded}`;
  const waMeLink = `https://wa.me/${digits}?text=${encoded}`;

  if (req.query.redirect === 'web') {
    return res.redirect(waWebLink);
  }
  if (req.query.redirect === '1' || req.query.redirect === 'true') {
    return res.redirect(waApiLink);
  }

  return res.status(200).json({
    success: true,
    phone: digits,
    waWebLink,
    waApiLink,
    waMeLink,
    webhookUrl: `${req.protocol}://${req.get('host')}/api/whatsapp/webhook`,
    sendApiUrl: `${req.protocol}://${req.get('host')}/api/whatsapp/send`,
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN || 'civicsense_2_verify',
  });
});

// 1. Meta WhatsApp Webhook Verification (GET /api/whatsapp/webhook)
router.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || 'civicsense_2_verify';

  if (mode === 'subscribe' && token === verifyToken) {
    return res.status(200).send(challenge);
  }
  return res.status(403).json({ success: false, message: 'Webhook verification failed' });
});

// 2. Incoming WhatsApp Messages Webhook (POST /api/whatsapp/webhook)
// Parses text, interactive button replies, and interactive list selections -> runs CivicSense AI Option Agent
router.post('/webhook', async (req, res) => {
  try {
    const entry = req.body?.entry?.[0];
    const change = entry?.changes?.[0]?.value;
    const message = change?.messages?.[0];

    if (message) {
      const from = message.from;
      const buttonReply = message.interactive?.button_reply;
      const listReply = message.interactive?.list_reply;
      let optionId = buttonReply?.id || listReply?.id || '';
      const caption = String(message.image?.caption || '').toLowerCase();
      if (message.type === 'image' && !optionId) {
        if (caption.includes('pothole')) optionId = 'verified_photo_pothole';
        else if (caption.includes('water') || caption.includes('leak')) optionId = 'verified_photo_water_leak';
        else if (caption.includes('light') || caption.includes('lamp')) optionId = 'verified_photo_streetlight';
        else if (caption.includes('drain') || caption.includes('flood')) optionId = 'verified_photo_drainage';
        else if (caption.includes('road')) optionId = 'verified_photo_road_damage';
        else optionId = 'verified_photo_garbage';
      }
      const text =
        buttonReply?.title ||
        listReply?.title ||
        message.text?.body ||
        message.image?.caption ||
        (message.type === 'image' ? '📷 Real Civic Photo' : 'MENU');

      console.log(`[WhatsApp AI Agent] From ${from}: text="${text}" optionId="${optionId}"`);

      const agentReply = processWhatsAppAgentMessage({ phone: from, text, optionId });

      if (req.io) {
        req.io.emit('whatsapp_report', {
          from,
          text,
          optionId,
          reply: agentReply.text,
          raisedTicket: agentReply.raisedTicket || null,
          receivedAt: new Date().toISOString(),
        });
      }

      // Automatically send native WhatsApp Interactive Buttons / List Menu reply if Cloud API credentials exist
      const waToken = process.env.WHATSAPP_ACCESS_TOKEN;
      const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
      if (waToken && waPhoneId && from) {
        const cloudPayload = buildMetaCloudApiPayload(from, agentReply);
        try {
          await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${waToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(cloudPayload),
          });
        } catch (sendErr) {
          console.warn('WhatsApp AI Agent auto-reply failed:', sendErr.message);
        }
      }
    }
    res.sendStatus(200);
  } catch (err) {
    console.error('WhatsApp webhook error:', err.message);
    res.sendStatus(200);
  }
});

// 2b. Interactive WhatsApp AI Agent Simulator API (POST /api/whatsapp/agent/message)
router.post('/agent/message', (req, res) => {
  const { phone = '919999999999', text = '', optionId = '' } = req.body || {};
  const reply = processWhatsAppAgentMessage({ phone, text, optionId });
  const cloudApiPayload = buildMetaCloudApiPayload(String(phone).replace(/[^\d]/g, '') || '919999999999', reply);
  return res.status(200).json({
    success: true,
    reply,
    cloudApiPayload,
  });
});

// 2c. WhatsApp AI Agent Live Stats (GET /api/whatsapp/agent/stats)
router.get('/agent/stats', (req, res) => {
  return res.status(200).json({ success: true, ...getAgentStats() });
});

// 3. Outbound WhatsApp Sender (POST /api/whatsapp/send)
router.post('/send', async (req, res) => {
  const { to, message } = req.body || {};
  const digits = String(to || '').replace(/[^\d]/g, '');
  if (!digits || !message) {
    return res.status(400).json({ success: false, message: 'Recipient phone and message are required' });
  }

  const waUrl = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  const waToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;

  if (waToken && waPhoneId) {
    try {
      const apiRes = await fetch(`https://graph.facebook.com/v20.0/${waPhoneId}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: digits,
          type: 'text',
          text: { body: message },
        }),
      });
      const data = await apiRes.json();
      if (apiRes.ok) {
        return res.status(200).json({ success: true, deliveredViaCloudApi: true, data, waUrl });
      }
    } catch (err) {
      console.warn('Meta WhatsApp Cloud API fallback to wa.me:', err.message);
    }
  }

  return res.status(200).json({
    success: true,
    deliveredViaCloudApi: false,
    waUrl,
    message: 'Direct WhatsApp link generated (set WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID for automated server push)',
  });
});

module.exports = router;
