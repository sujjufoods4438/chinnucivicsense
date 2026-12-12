import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  createInitialAgentState,
  buildLanguagePrompt,
  runClientWhatsAppAgent,
} from '../utils/whatsappAgentEngine';
import {
  getWhatsAppIntegrationLinks,
  getWhatsAppConfig,
  saveWhatsAppConfig,
  sanitizePhone,
} from '../utils/whatsappConnect';
import { detectAIImage } from '../utils/aiImageDetector';

export const WA_HANDOFF_PHOTO_KEY = 'cs20_wa_handoff_photo';

function nowClock() {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function WhatsAppAIAgent({ phone = '', onToast }) {
  const navigate = useNavigate();
  const { i18n } = useTranslation();

  const initialPhone = (() => {
    const cfg = getWhatsAppConfig();
    return sanitizePhone(phone || cfg.citizenPhone || cfg.helplinePhone || '918885856060');
  })();

  const [waLoggedInPhone, setWaLoggedInPhone] = useState(initialPhone);
  const [phoneInput, setPhoneInput] = useState(initialPhone);
  const [loginError, setLoginError] = useState('');

  const [agentState, setAgentState] = useState(() => createInitialAgentState(i18n.language || 'en'));
  const [messages, setMessages] = useState(() => [
    {
      id: 'init-1',
      sender: 'agent',
      time: nowClock(),
      ...buildLanguagePrompt(initialPhone),
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [openListMsgId, setOpenListMsgId] = useState(null);
  const [verifyingPhoto, setVerifyingPhoto] = useState(false);

  const [camOpen, setCamOpen] = useState(false);
  const [camError, setCamError] = useState('');
  const videoRef = useRef(null);
  const camStreamRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    return () => {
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
  }, [messages, openListMsgId, camOpen, verifyingPhoto]);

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

  const handleWhatsAppLogin = (e) => {
    e.preventDefault();
    const cleaned = sanitizePhone(phoneInput);
    if (!cleaned || cleaned.length < 10) {
      setLoginError('Please enter a valid 10-digit WhatsApp mobile number.');
      return;
    }
    setLoginError('');
    saveWhatsAppConfig({ citizenPhone: cleaned });
    setWaLoggedInPhone(cleaned);
    setAgentState(createInitialAgentState(i18n.language || 'en'));
    setMessages([
      {
        id: `init-${Date.now()}`,
        sender: 'agent',
        time: nowClock(),
        ...buildLanguagePrompt(cleaned),
      },
    ]);
    if (onToast) onToast(`🟢 Logged in to WhatsApp Services (+${cleaned})!`);
  };

  const openReportPageWithAutoGps = (langCode) => {
    const targetLang = langCode || agentState.lang || i18n.language || 'en';
    i18n.changeLanguage(targetLang);
    localStorage.setItem('preferredLanguage', targetLang);
    navigate(
      `/report-issue?from=whatsapp&autoGpsSubmit=1&lang=${encodeURIComponent(targetLang)}&wa_phone=${encodeURIComponent(waLoggedInPhone || '')}`
    );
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
      setCamError('Camera unavailable — opening gallery/device picker instead.');
      document.getElementById('waAgentDirectCamInput')?.click();
    }
  };

  const handlePhotoSelected = async (file, dataUrl, isLiveCamera) => {
    const stamp = nowClock();
    setMessages((prev) => [
      ...prev,
      {
        id: `u-img-${Date.now()}`,
        sender: 'user',
        text: isLiveCamera ? '📷 Live Camera Image' : `🖼️ Gallery Image (${file.name})`,
        image: dataUrl,
        time: stamp,
      },
    ]);
    setVerifyingPhoto(true);

    try {
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = dataUrl;
      });

      const detection = await detectAIImage(img, file, null, { isLiveCamera });
      if (detection.isScreenshot || !detection.isReal || detection.googleCheck?.isGoogleImage) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-rej-${Date.now()}`,
            sender: 'agent',
            time: nowClock(),
            text: `🚫 Image Rejected (${detection.reason}). Please upload a genuine real civic issue image via Camera or Gallery!`,
            interactiveType: 'photo_upload',
            options: [
              { id: 'action_camera', title: '📷 Retry Camera' },
              { id: 'action_gallery', title: '🖼️ Retry Gallery' },
              { id: 'action_open_report', title: '🚀 Open Report Issue Page' },
            ],
          },
        ]);
        return;
      }

      // Hand off verified photo to Report Issue -> Auto-GPS -> Auto-DB Submit!
      try {
        sessionStorage.setItem(
          WA_HANDOFF_PHOTO_KEY,
          JSON.stringify({
            dataUrl,
            name: file.name || 'whatsapp_civic_photo.jpg',
            type: file.type || 'image/jpeg',
            source: isLiveCamera ? 'live_camera' : 'gallery',
            lang: agentState.lang || 'en',
            waPhone: waLoggedInPhone || '',
          })
        );
      } catch {
        // Ignore sessionStorage quota issues
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-go-${Date.now()}`,
          sender: 'agent',
          time: nowClock(),
          text: '✅ Real civic issue photo verified! Opening Report Issue page — capturing your live GPS coordinates & submitting automatically to the database...',
          interactiveType: 'button',
          options: [{ id: 'action_open_report', title: '🚀 Open Report Issue Now' }],
        },
      ]);

      setTimeout(() => {
        openReportPageWithAutoGps(agentState.lang);
      }, 750);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-err-${Date.now()}`,
          sender: 'agent',
          time: nowClock(),
          text: '⚠️ Could not inspect this file. Opening Report Issue page so you can upload and auto-submit directly!',
          interactiveType: 'button',
          options: [{ id: 'action_open_report', title: '🚀 Open Report Issue Page' }],
        },
      ]);
    } finally {
      setVerifyingPhoto(false);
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

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
    const file = new File([blob], `wa_camera_${Date.now()}.jpg`, { type: 'image/jpeg' });
    stopCamera();
    await handlePhotoSelected(file, dataUrl, true);
  };

  const handleFilePick = (e, isLiveCam = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        handlePhotoSelected(file, reader.result, isLiveCam);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const sendTurn = ({ text = '', optionId = '', displayLabel = '' }) => {
    if (optionId === 'action_camera') {
      startCamera();
      return;
    }
    if (optionId === 'action_gallery') {
      document.getElementById('waAgentGalleryInput')?.click();
      return;
    }
    if (optionId === 'action_open_report') {
      openReportPageWithAutoGps(agentState.lang);
      return;
    }

    const userLabel = displayLabel || text.trim();
    if (!userLabel && !optionId) return;

    setOpenListMsgId(null);

    const { state: nextState, reply, langChanged } = runClientWhatsAppAgent(agentState, {
      text: text || displayLabel,
      optionId,
    });
    setAgentState(nextState);

    if (langChanged) {
      i18n.changeLanguage(langChanged);
      localStorage.setItem('preferredLanguage', langChanged);
    }

    const stamp = nowClock();
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', text: userLabel, time: stamp },
      { id: `a-${Date.now() + 1}`, sender: 'agent', time: stamp, ...reply },
    ]);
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
    const fresh = createInitialAgentState(i18n.language || 'en');
    setAgentState(fresh);
    setOpenListMsgId(null);
    setMessages([
      {
        id: `init-${Date.now()}`,
        sender: 'agent',
        time: nowClock(),
        ...buildLanguagePrompt(waLoggedInPhone),
      },
    ]);
  };

  const cfg = getWhatsAppConfig();
  const targetPhone = phone || cfg.citizenPhone || cfg.helplinePhone;
  const waLinks = getWhatsAppIntegrationLinks(targetPhone, 'HI');

  // STEP 0: WhatsApp Login Screen before starting Citizen Chat (AP Services Pattern)
  if (!waLoggedInPhone) {
    return (
      <div
        style={{
          borderRadius: '14px',
          overflow: 'hidden',
          border: '1px solid rgba(34,197,94,0.45)',
          background: '#0b141a',
          padding: '24px 20px',
          color: '#e9edef',
        }}
      >
        <div style={{ maxWidth: '420px', margin: '0 auto', textAlign: 'center' }}>
          <div style={{ fontSize: '36px', marginBottom: '8px' }}>💬</div>
          <h4 style={{ margin: '0 0 6px', fontSize: '18px', fontWeight: 900, color: '#4ade80' }}>
            CivicSense AI — WhatsApp Services Login
          </h4>
          <p style={{ margin: '0 0 16px', fontSize: '12.5px', color: '#94a3b8', lineHeight: 1.5 }}>
            Enter your WhatsApp mobile number to sign in, choose your language, explore CivicSense Services, and upload civic issue photos with automatic GPS & database submission.
          </p>
          <form onSubmit={handleWhatsAppLogin} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <input
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="Enter 10-digit WhatsApp Number (e.g. 9876543210)"
              style={{
                padding: '11px 14px',
                borderRadius: '10px',
                border: '1px solid #2a3942',
                background: '#202c33',
                color: '#fff',
                fontSize: '14px',
                textAlign: 'center',
                fontWeight: 700,
              }}
              required
            />
            {loginError && <div style={{ color: '#fca5a5', fontSize: '12px' }}>{loginError}</div>}
            <button
              type="submit"
              style={{
                padding: '11px 16px',
                borderRadius: '10px',
                border: 'none',
                background: 'linear-gradient(135deg, #00a884, #22c55e)',
                color: '#022c22',
                fontWeight: 900,
                fontSize: '13.5px',
                cursor: 'pointer',
              }}
            >
              🔓 Login to WhatsApp Services & Start Chat
            </button>
          </form>
        </div>
      </div>
    );
  }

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

      {/* Header */}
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
              color: '#fff',
              flexShrink: 0,
            }}
          >
            🏛️
          </div>
          <div>
            <div style={{ color: '#e9edef', fontWeight: 800, fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span>CivicSense AI • WhatsApp Services</span>
              <span style={{ fontSize: '10px', background: '#00a884', color: '#022c22', padding: '1px 6px', borderRadius: '999px', fontWeight: 900 }}>
                ✓ VERIFIED
              </span>
            </div>
            <div style={{ color: '#8696a0', fontSize: '11px' }}>
              Live Agent: +91 88858 56060 • Step: {agentState.step.replace('_', ' ')}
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
            🔄 Restart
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

      {/* Live Camera Viewfinder */}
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
              📸 Capture & Auto-Submit with GPS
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

      {/* Chat Thread */}
      <div
        style={{
          padding: '12px',
          height: '370px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          background: 'radial-gradient(circle at 20% 20%, rgba(0,168,132,0.08), transparent 45%), #0b141a',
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
                  lineHeight: 1.5,
                  whiteSpace: 'pre-line',
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
              >
                {msg.image && (
                  <img
                    src={msg.image}
                    alt="Uploaded civic issue"
                    style={{ width: '100%', maxWidth: '240px', maxHeight: '160px', objectFit: 'cover', borderRadius: '8px', marginBottom: '6px', display: 'block' }}
                  />
                )}
                <div>{msg.text}</div>
                <div style={{ marginTop: '4px', fontSize: '10px', color: isUser ? '#99d5c9' : '#8696a0', textAlign: 'right' }}>
                  {msg.time} {isUser ? '✓✓' : ''}
                </div>
              </div>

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
                        {isListOpen ? '✖ Close Language List' : msg.listButtonLabel || '☰ Select Language'}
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
                              onClick={() => sendTurn({ optionId: opt.id, displayLabel: opt.title })}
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
                                  <div style={{ fontSize: '11px', color: '#8696a0' }}>{opt.description}</div>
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
                        const isHighlight = opt.id === 'svc_upload_photo' || opt.id === 'action_open_report' || opt.id === 'action_camera' || opt.id === 'action_gallery';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => sendTurn({ optionId: opt.id, displayLabel: opt.title })}
                            style={{
                              flex: '1 1 auto',
                              padding: '8px 11px',
                              borderRadius: '8px',
                              border: isHighlight ? '1px solid #22c55e' : '1px solid rgba(83,189,235,0.4)',
                              background: isHighlight ? 'rgba(34,197,94,0.18)' : '#182229',
                              color: isHighlight ? '#4ade80' : '#53bdeb',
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

        {verifyingPhoto && (
          <div style={{ alignSelf: 'flex-start', background: '#202c33', color: '#34d399', padding: '8px 12px', borderRadius: '10px', fontSize: '12px', fontWeight: 700 }}>
            🔍 Verifying real photo & preparing Auto-GPS Report Issue submission...
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Composer */}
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
          disabled={verifyingPhoto}
          title="Capture Live Civic Image -> Auto GPS & Submit"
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
          disabled={verifyingPhoto}
          title="Upload Real Gallery Image -> Auto GPS & Submit"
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
          placeholder="Select options above or type 1–6, Token ID, or HI..."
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
          disabled={verifyingPhoto}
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
