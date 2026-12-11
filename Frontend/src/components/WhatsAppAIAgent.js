import React, { useState, useRef, useEffect } from 'react';
import * as tf from '@tensorflow/tfjs';
import * as mobilenet from '@tensorflow-models/mobilenet';
import {
  createInitialAgentState,
  buildWelcomeMenu,
  runClientWhatsAppAgent,
  WA_AGENT_CATEGORIES,
} from '../utils/whatsappAgentEngine';
import {
  getWhatsAppIntegrationLinks,
  buildWhatsAppWebUrl,
  buildIssueWhatsAppMessage,
  getWhatsAppConfig,
} from '../utils/whatsappConnect';
import {
  detectAIImage,
  classifyCivicContent,
  estimateCivicMetrics,
  computeEvidenceSHA256,
  generateCivicReportContent,
} from '../utils/aiImageDetector';
import { getCategoryMeta } from '../utils/civicStore';

function nowClock() {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function WhatsAppAIAgent({ phone = '', onToast }) {
  const [agentState, setAgentState] = useState(createInitialAgentState);
  const [messages, setMessages] = useState(() => [
    {
      id: 'init-1',
      sender: 'agent',
      time: nowClock(),
      ...buildWelcomeMenu('en'),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [openListMsgId, setOpenListMsgId] = useState(null);
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);

  // Live Camera state inside WhatsApp AI Agent
  const [camOpen, setCamOpen] = useState(false);
  const [camError, setCamError] = useState('');
  const videoRef = useRef(null);
  const camStreamRef = useRef(null);
  const modelRef = useRef(null);
  const chatEndRef = useRef(null);

  // Preload MobileNet V2 for accurate civic vs non-civic verification
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await tf.ready();
        const loaded = await mobilenet.load({ version: 2, alpha: 1.0 });
        if (active) modelRef.current = loaded;
      } catch {
        // Fallback visual classifier still works
      }
    })();
    return () => {
      active = false;
      if (camStreamRef.current) {
        camStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (camOpen && videoRef.current && camStreamRef.current) {
      videoRef.current.srcObject = camStreamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [camOpen]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, openListMsgId, camOpen, analyzingPhoto]);

  const stopCamera = () => {
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((tr) => tr.stop());
      camStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamOpen(false);
  };

  const startCamera = async () => {
    setCamError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      document.getElementById('waAgentDirectCamInput')?.click();
      return;
    }
    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      camStreamRef.current = stream;
      setCamOpen(true);
    } catch {
      setCamError('Camera permission denied — opening device camera picker instead.');
      document.getElementById('waAgentDirectCamInput')?.click();
    }
  };

  // Verify real civic photo (rejects screenshots, AI-generated images, & non-civic images)
  const handleAnalyzePhoto = async (file, dataUrl, isLiveCamera) => {
    const stamp = nowClock();
    setMessages((prev) => [
      ...prev,
      {
        id: `u-img-${Date.now()}`,
        sender: 'user',
        text: isLiveCamera ? '📷 Live Camera Photo' : `🖼️ Gallery Photo (${file.name})`,
        image: dataUrl,
        time: stamp,
      },
    ]);
    setAnalyzingPhoto(true);

    const pushRejection = (reasonText) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-rej-${Date.now()}`,
          sender: 'agent',
          time: nowClock(),
          text: reasonText,
          interactiveType: 'photo_upload',
          options: [
            { id: 'action_camera', title: '📷 Retry Live Camera' },
            { id: 'action_gallery', title: '🖼️ Pick Real Gallery Photo' },
            { id: 'menu_home', title: '🏠 Main Menu' },
          ],
        },
      ]);
      if (onToast) onToast('🚫 Photo rejected — only real civic photos are accepted!');
    };

    try {
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = dataUrl;
      });

      if (!modelRef.current) {
        try {
          await tf.ready();
          modelRef.current = await mobilenet.load({ version: 2, alpha: 1.0 });
        } catch {
          // continue with visual fallback
        }
      }

      let predictions = [];
      if (modelRef.current) {
        try {
          predictions = await modelRef.current.classify(img, 5);
        } catch {
          predictions = [];
        }
      }

      // 1. Strict Screenshot & AI-Generated Check
      const detection = await detectAIImage(img, file, predictions, { isLiveCamera });
      if (detection.isScreenshot) {
        pushRejection(
          '🚫 Screenshot Rejected!\nScreenshots are not allowed. Please capture a real-time shot using 📷 Live Camera or upload an original real photo from 🖼️ Gallery.'
        );
        return;
      }
      if (!detection.isReal || detection.googleCheck?.isGoogleImage) {
        pushRejection(
          `🚫 AI-Generated / Non-Real Image Rejected!\nReason: ${detection.reason}\nPlease capture a genuine real civic photo with 📷 Live Camera or 🖼️ Gallery.`
        );
        return;
      }

      // 2. Strict Civic Content Check (rejects selfies, pets, documents, screens, non-civic photos)
      const content = detection.contentCheck || (await classifyCivicContent(predictions, file, img));
      if (!content.isCivic) {
        pushRejection(
          `🚫 Not a Civic Issue Photo!\n${content.reason}\nPlease upload a real photo of Garbage, Pothole, Water Leak, Streetlight, Open Drain, or Damaged Road.`
        );
        return;
      }

      // 3. Verified Real Civic Photo -> Auto-detect category & move straight to Step 2 (Location)!
      const meta = getCategoryMeta(content.civicType);
      const matchedCat =
        WA_AGENT_CATEGORIES.find((c) => c.key === meta.key) || {
          id: `cat_${meta.key}`,
          key: meta.key,
          icon: meta.icon,
          label: meta.label,
          dept: meta.department,
        };
      const metric = estimateCivicMetrics(meta.key, img);
      const sha256 = await computeEvidenceSHA256(file);
      const generated = generateCivicReportContent(meta.key, { confidence: content.civicScore });

      setAgentState((prev) => ({
        ...prev,
        step: 'REPORT_LOCATION',
        draft: {
          ...prev.draft,
          category: matchedCat,
          imagePreview: dataUrl.length < 1_400_000 ? dataUrl : null,
          evidenceHash: sha256,
          generatedTitle: generated.title,
          generatedDescription: generated.description,
          confidence: content.civicScore,
        },
      }));

      setMessages((prev) => [
        ...prev,
        {
          id: `a-ver-${Date.now()}`,
          sender: 'agent',
          time: nowClock(),
          text: [
            `✅ Verified Real ${isLiveCamera ? 'Camera' : 'Gallery'} Photo!`,
            `🏷️ AI-Detected Issue: ${matchedCat.icon} ${matchedCat.label} (${content.civicScore}% match)`,
            `🏢 Department: ${matchedCat.dept}`,
            metric ? `📏 AI Estimate: ${metric.label} — ${metric.value}` : '',
            `🔐 SHA-256 Proof: ${sha256.slice(0, 14)}…`,
            '',
            '📍 Step 2 of 3 — Select a Location Zone or Type Your Street Address:',
          ]
            .filter(Boolean)
            .join('\n'),
          interactiveType: 'button',
          options: [
            { id: 'loc_mg_road', title: '📍 MG Road / Benz Circle' },
            { id: 'loc_patamata', title: '📍 Patamata / Auto Nagar' },
            { id: 'loc_gandhi_nagar', title: '📍 Gandhi Nagar / Center' },
          ],
        },
      ]);

      if (onToast) {
        onToast(`✅ Real Civic Photo Verified: ${matchedCat.label} (${content.civicScore}% match)!`);
      }
    } catch {
      pushRejection(
        '⚠️ Could not verify this image. Please capture a clear real civic photo with 📷 Live Camera or 🖼️ Gallery.'
      );
    } finally {
      setAnalyzingPhoto(false);
    }
  };

  const captureLivePhoto = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const now = new Date();
    ctx.fillStyle = 'rgba(15,23,42,0.75)';
    ctx.fillRect(8, canvas.height - 28, Math.min(canvas.width - 16, 290), 22);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`WA AGENT LIVE • ${now.toLocaleTimeString('en-IN')}`, 14, canvas.height - 13);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
    const file = new File([blob], `wa_live_${now.getTime()}.jpg`, { type: 'image/jpeg' });
    stopCamera();
    await handleAnalyzePhoto(file, dataUrl, true);
  };

  const handleFilePick = (e, isLiveCam = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        handleAnalyzePhoto(file, reader.result, isLiveCam);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const sendTurn = ({ text = '', optionId = '', displayLabel = '' }) => {
    // Intercept interactive camera/gallery triggers directly
    if (optionId === 'action_camera') {
      startCamera();
      return;
    }
    if (optionId === 'action_gallery') {
      document.getElementById('waAgentGalleryInput')?.click();
      return;
    }

    const userLabel = displayLabel || text.trim();
    if (!userLabel && !optionId) return;

    setOpenListMsgId(null);

    const { state: nextState, reply } = runClientWhatsAppAgent(agentState, {
      text: text || displayLabel,
      optionId,
    });
    setAgentState(nextState);

    const stamp = nowClock();
    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        sender: 'user',
        text: userLabel,
        time: stamp,
      },
      {
        id: `a-${Date.now() + 1}`,
        sender: 'agent',
        time: stamp,
        ...reply,
      },
    ]);

    if (reply.raisedRecord && onToast) {
      onToast(`🎫 WhatsApp AI raised Token ${reply.raisedRecord.tokenId} (+25 Leaderboard pts)!`);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    setInputText('');
    sendTurn({ text: trimmed });
  };

  const handleReset = () => {
    stopCamera();
    const fresh = createInitialAgentState();
    setAgentState(fresh);
    setOpenListMsgId(null);
    setMessages([
      {
        id: `init-${Date.now()}`,
        sender: 'agent',
        time: nowClock(),
        ...buildWelcomeMenu('en', '🔄 Menu restarted!'),
      },
    ]);
  };

  const cfg = getWhatsAppConfig();
  const targetPhone = phone || cfg.citizenPhone || cfg.helplinePhone;
  const waLinks = getWhatsAppIntegrationLinks(targetPhone, 'HI');

  return (
    <div
      style={{
        borderRadius: '14px',
        overflow: 'hidden',
        border: '1px solid rgba(34,197,94,0.45)',
        background: '#0b141a',
        boxShadow: '0 10px 26px rgba(0,0,0,0.35)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Hidden Real Gallery & Direct Mobile Camera inputs */}
      <input
        id="waAgentGalleryInput"
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => handleFilePick(e, false)}
      />
      <input
        id="waAgentDirectCamInput"
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => handleFilePick(e, true)}
      />

      {/* Authentic WhatsApp Business Header */}
      <div
        style={{
          background: '#202c33',
          padding: '10px 14px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          borderBottom: '1px solid #2a3942',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #25d366, #128c7e)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '18px',
              fontWeight: 900,
              color: '#fff',
              flexShrink: 0,
            }}
          >
            🤖
          </div>
          <div>
            <div style={{ color: '#e9edef', fontWeight: 800, fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>CivicSense AI 2.0 Agent</span>
              <span style={{ fontSize: '10px', background: '#00a884', color: '#022c22', padding: '1px 6px', borderRadius: '999px', fontWeight: 900 }}>
                ✓ VERIFIED BOT
              </span>
            </div>
            <div style={{ color: '#8696a0', fontSize: '11px' }}>
              Real Photo AI Detection • Anti-Screenshot & Anti-AI Guard
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleReset}
            style={{
              padding: '5px 9px',
              borderRadius: '7px',
              border: '1px solid #374151',
              background: '#111b21',
              color: '#cbd5e1',
              fontSize: '11.5px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            🔄 Menu
          </button>
          <a
            href={waLinks.waWebLink}
            target="_blank"
            rel="noreferrer"
            style={{
              padding: '5px 10px',
              borderRadius: '7px',
              background: '#00a884',
              color: '#022c22',
              fontSize: '11.5px',
              fontWeight: 800,
              textDecoration: 'none',
            }}
          >
            🌐 Open WhatsApp Web
          </a>
        </div>
      </div>

      {/* Live Camera Viewfinder inside WhatsApp AI Agent */}
      {camOpen && (
        <div style={{ padding: '10px', background: '#020617', borderBottom: '1px solid #2a3942' }}>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ width: '100%', maxHeight: '210px', objectFit: 'cover', borderRadius: '10px', background: '#000', display: 'block' }}
          />
          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
            <button
              type="button"
              onClick={captureLivePhoto}
              style={{ flex: 1, padding: '8px 12px', borderRadius: '8px', border: 'none', background: '#00a884', color: '#022c22', fontWeight: 900, fontSize: '12.5px', cursor: 'pointer' }}
            >
              📸 Capture Real-Time Civic Photo
            </button>
            <button
              type="button"
              onClick={stopCamera}
              style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#334155', color: '#fff', fontWeight: 700, fontSize: '12.5px', cursor: 'pointer' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {camError && (
        <div style={{ padding: '6px 12px', background: '#7f1d1d', color: '#fecaca', fontSize: '11.5px' }}>
          {camError}
        </div>
      )}

      {/* WhatsApp Chat Thread with Interactive Clickable Options & Real Photo Verification */}
      <div
        style={{
          padding: '12px',
          height: '370px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          background:
            'radial-gradient(circle at 20% 20%, rgba(0,168,132,0.08), transparent 45%), #0b141a',
        }}
      >
        {messages.map((msg, idx) => {
          const isUser = msg.sender === 'user';
          const isLatestAgent = !isUser && idx === messages.length - 1;
          const isListOpen = openListMsgId === msg.id;

          return (
            <div
              key={msg.id}
              style={{
                alignSelf: isUser ? 'flex-end' : 'flex-start',
                maxWidth: '88%',
                display: 'flex',
                flexDirection: 'column',
                gap: '5px',
              }}
            >
              <div
                style={{
                  background: isUser ? '#005c4b' : '#202c33',
                  color: '#e9edef',
                  padding: '9px 12px',
                  borderRadius: isUser ? '12px 2px 12px 12px' : '2px 12px 12px 12px',
                  fontSize: '12.5px',
                  lineHeight: 1.48,
                  whiteSpace: 'pre-line',
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
              >
                {msg.image && (
                  <img
                    src={msg.image}
                    alt="Uploaded civic evidence"
                    style={{
                      width: '100%',
                      maxWidth: '240px',
                      maxHeight: '160px',
                      objectFit: 'cover',
                      borderRadius: '8px',
                      marginBottom: '6px',
                      display: 'block',
                    }}
                  />
                )}
                <div>{msg.text}</div>
                <div
                  style={{
                    marginTop: '4px',
                    fontSize: '10px',
                    color: isUser ? '#99d5c9' : '#8696a0',
                    textAlign: 'right',
                  }}
                >
                  {msg.time} {isUser ? '✓✓' : ''}
                </div>

                {/* If a real CivicSense Token was raised, allow 1-click forward to WhatsApp Web */}
                {msg.raisedRecord && (
                  <div style={{ marginTop: '8px', paddingTop: '7px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
                    <a
                      href={buildWhatsAppWebUrl(targetPhone, buildIssueWhatsAppMessage(msg.raisedRecord))}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'block',
                        textAlign: 'center',
                        padding: '6px 10px',
                        borderRadius: '7px',
                        background: '#25d366',
                        color: '#052e16',
                        fontWeight: 800,
                        fontSize: '11.5px',
                        textDecoration: 'none',
                      }}
                    >
                      🌐 Send Token Receipt to WhatsApp Web
                    </a>
                  </div>
                )}
              </div>

              {/* Interactive WhatsApp Clickable Option Buttons / List Menu / Real Photo Upload Actions */}
              {!isUser && msg.options && msg.options.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {msg.interactiveType === 'list' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setOpenListMsgId(isListOpen ? null : msg.id)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: '9px',
                          border: '1px solid rgba(0,168,132,0.55)',
                          background: '#182229',
                          color: '#00a884',
                          fontWeight: 800,
                          fontSize: '12.5px',
                          cursor: 'pointer',
                          textAlign: 'center',
                        }}
                      >
                        {isListOpen ? '✖ Close Options List' : msg.listButtonLabel || '☰ Select an Option'}
                      </button>

                      {(isListOpen || isLatestAgent) && (
                        <div
                          style={{
                            background: '#182229',
                            border: '1px solid #2a3942',
                            borderRadius: '10px',
                            overflow: 'hidden',
                            display: 'flex',
                            flexDirection: 'column',
                          }}
                        >
                          {msg.options.map((opt, optIdx) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                sendTurn({ optionId: opt.id, displayLabel: opt.title })
                              }
                              style={{
                                textAlign: 'left',
                                padding: '8px 11px',
                                background: 'transparent',
                                border: 'none',
                                borderTop: optIdx === 0 ? 'none' : '1px solid #233138',
                                color: '#e9edef',
                                cursor: 'pointer',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '8px',
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#53bdeb' }}>
                                  {opt.title}
                                </div>
                                {opt.description && (
                                  <div style={{ fontSize: '11px', color: '#8696a0' }}>
                                    {opt.description}
                                  </div>
                                )}
                              </div>
                              <span style={{ color: '#00a884', fontSize: '14px', fontWeight: 900 }}>›</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                      {msg.options.map((opt) => {
                        const isCamera = opt.id === 'action_camera';
                        const isGallery = opt.id === 'action_gallery';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => sendTurn({ optionId: opt.id, displayLabel: opt.title })}
                            style={{
                              flex: '1 1 auto',
                              padding: '8px 11px',
                              borderRadius: '8px',
                              border: isCamera
                                ? '1px solid #22c55e'
                                : isGallery
                                  ? '1px solid #38bdf8'
                                  : '1px solid rgba(83,189,235,0.4)',
                              background: isCamera
                                ? 'rgba(34,197,94,0.18)'
                                : isGallery
                                  ? 'rgba(56,189,248,0.16)'
                                  : '#182229',
                              color: isCamera ? '#4ade80' : isGallery ? '#7dd3fc' : '#53bdeb',
                              fontWeight: 800,
                              fontSize: '12px',
                              cursor: 'pointer',
                              textAlign: 'center',
                            }}
                          >
                            {opt.title}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {analyzingPhoto && (
          <div
            style={{
              alignSelf: 'flex-start',
              background: '#202c33',
              color: '#34d399',
              padding: '8px 12px',
              borderRadius: '10px',
              fontSize: '12px',
              fontWeight: 700,
            }}
          >
            🔍 AI scanning photo authenticity (blocking screenshots & AI-generated images) and detecting civic issue...
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* WhatsApp Composer Bar with Camera & Real Gallery Photo Buttons */}
      <form
        onSubmit={handleSubmit}
        style={{
          background: '#202c33',
          padding: '8px 10px',
          display: 'flex',
          gap: '6px',
          alignItems: 'center',
          borderTop: '1px solid #2a3942',
        }}
      >
        <button
          type="button"
          onClick={startCamera}
          disabled={analyzingPhoto}
          title="Capture Live Real-Time Civic Photo"
          style={{
            padding: '8px 10px',
            borderRadius: '50%',
            border: '1px solid #22c55e',
            background: 'rgba(34,197,94,0.16)',
            color: '#4ade80',
            fontSize: '14px',
            cursor: 'pointer',
          }}
        >
          📷
        </button>
        <button
          type="button"
          onClick={() => document.getElementById('waAgentGalleryInput')?.click()}
          disabled={analyzingPhoto}
          title="Upload Real Civic Photo from Gallery (AI & Screenshots Rejected)"
          style={{
            padding: '8px 10px',
            borderRadius: '50%',
            border: '1px solid #38bdf8',
            background: 'rgba(56,189,248,0.16)',
            color: '#7dd3fc',
            fontSize: '14px',
            cursor: 'pointer',
          }}
        >
          🖼️
        </button>
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={
            agentState.step === 'REPORT_PHOTO'
              ? 'Tap 📷 Camera or 🖼️ Gallery to upload a real civic photo...'
              : 'Tap an option above, or type 1–6, address, Token ID, or MENU...'
          }
          style={{
            flex: 1,
            minWidth: 0,
            padding: '9px 12px',
            borderRadius: '20px',
            border: '1px solid #2a3942',
            background: '#2a3942',
            color: '#e9edef',
            fontSize: '12.5px',
            outline: 'none',
          }}
        />
        <button
          type="submit"
          disabled={analyzingPhoto}
          style={{
            padding: '8px 15px',
            borderRadius: '20px',
            border: 'none',
            background: '#00a884',
            color: '#022c22',
            fontWeight: 900,
            fontSize: '12.5px',
            cursor: 'pointer',
          }}
        >
          Send ➤
        </button>
      </form>
    </div>
  );
}

export default WhatsAppAIAgent;
