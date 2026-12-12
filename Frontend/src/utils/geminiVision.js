import { GoogleGenerativeAI } from '@google/generative-ai';

export const GEMINI_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
];

const PLACEHOLDER_KEYS = new Set(['YOUR_API_KEY', 'your_gemini_api_key_here']);

/**
 * Returns the active Gemini API key from build-time .env or runtime localStorage.
 */
export function getConfiguredGeminiKey(explicitKey = '') {
  const candidates = [
    explicitKey,
    process.env.REACT_APP_GEMINI_API_KEY,
    typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem('civicsense_gemini_api_key')
      : '',
  ];
  for (const raw of candidates) {
    const trimmed = String(raw || '').trim().replace(/^["']|["']$/g, '');
    if (trimmed && !PLACEHOLDER_KEYS.has(trimmed)) {
      return trimmed;
    }
  }
  return '';
}

function readBlobAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const FORENSIC_CIVIC_PROMPT = `You are a strict forensic municipal civic-issue image inspector. Examine this photo carefully and return ONLY valid raw JSON (no markdown, no code fences):
{
  "isRealPhoto": true or false (false if AI-generated, synthetic, app/browser/phone screenshot, monitor photo, cartoon, illustration, poster, or heavily edited fake; NOTE: a small dark "CIVICSENSE LIVE" corner timestamp badge stamped onto a real outdoor camera photo is allowed and still a real photo),
  "isAIOrFake": true or false (true if AI-generated, CGI, screenshot of a phone/PC UI, photo of a monitor/screen, poster/infographic, or web-downloaded fake),
  "isHumanOrSelfie": true or false (true if the main subject is a person/selfie/face/portrait or an indoor room/office/classroom),
  "isCivic": true or false (true ONLY if it clearly shows an outdoor municipal civic issue: garbage, pothole, road_crack, streetlight, water_leak, open_drain, or damaged_road),
  "fakeReason": "short clear reason if rejected, else empty string",
  "issueType": "one of [garbage, pothole, road_crack, streetlight, water_leak, open_drain, damaged_road] or other",
  "title": "concise municipal title naming the civic issue",
  "description": "2-3 sentence report describing exact issue, severity, and public impact"
}`;

/**
 * Inspects a civic issue image with Gemini Vision using the configured API key.
 * Returns { analyzed: true, model, analysis } on success, or { analyzed: false } if unavailable.
 */
export async function inspectCivicPhotoWithGemini({ file = null, dataUrl = '', explicitKey = '' }) {
  const apiKey = getConfiguredGeminiKey(explicitKey);
  if (!apiKey) return { analyzed: false, reason: 'no_api_key' };

  const base64Data = dataUrl && dataUrl.includes(',')
    ? dataUrl.split(',')[1]
    : file
    ? await readBlobAsBase64(file)
    : '';
  if (!base64Data) return { analyzed: false, reason: 'no_image_data' };

  const mimeType = (file && file.type) || 'image/jpeg';
  const genAI = new GoogleGenerativeAI(apiKey);

  for (const modelName of GEMINI_MODELS) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent([
        FORENSIC_CIVIC_PROMPT,
        { inlineData: { data: base64Data, mimeType } },
      ]);
      const text = result.response.text();
      const jsonMatch = text.replace(/```json/gi, '').replace(/```/g, '').match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return {
          analyzed: true,
          model: modelName,
          analysis: JSON.parse(jsonMatch[0]),
        };
      }
    } catch {
      // Try next Gemini model on 404/503/quota
    }
  }

  return { analyzed: false, reason: 'gemini_unavailable' };
}
