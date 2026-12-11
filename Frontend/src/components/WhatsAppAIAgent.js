import React, { useState, useRef, useEffect } from 'react';
import {
  createInitialAgentState,
  buildWelcomeMenu,
  runClientWhatsAppAgent,
} from '../utils/whatsappAgentEngine';
import {
  getWhatsAppIntegrationLinks,
  buildWhatsAppWebUrl,
  buildIssueWhatsAppMessage,
  getWhatsAppConfig,
} from '../utils/whatsappConnect';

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
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, openListMsgId]);

  const sendTurn = ({ text = '', optionId = '', displayLabel = '' }) => {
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
  const waLinks = getWhatsAppIntegrationLinks(
    targetPhone,
    'HI'
  );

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
              Interactive WhatsApp Option Menu • Online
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

      {/* WhatsApp Chat Thread with Interactive Clickable Options */}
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

              {/* Interactive WhatsApp Clickable Option Buttons / List Menu */}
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
                      {msg.options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => sendTurn({ optionId: opt.id, displayLabel: opt.title })}
                          style={{
                            flex: '1 1 auto',
                            padding: '7px 11px',
                            borderRadius: '8px',
                            border: '1px solid rgba(83,189,235,0.4)',
                            background: '#182229',
                            color: '#53bdeb',
                            fontWeight: 800,
                            fontSize: '12px',
                            cursor: 'pointer',
                            textAlign: 'center',
                          }}
                        >
                          {opt.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        <div ref={chatEndRef} />
      </div>

      {/* WhatsApp Composer Bar */}
      <form
        onSubmit={handleSubmit}
        style={{
          background: '#202c33',
          padding: '8px 10px',
          display: 'flex',
          gap: '8px',
          alignItems: 'center',
          borderTop: '1px solid #2a3942',
        }}
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Tap an option above, or type 1–6, address, Token ID, or MENU..."
          style={{
            flex: 1,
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
          style={{
            padding: '8px 16px',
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
