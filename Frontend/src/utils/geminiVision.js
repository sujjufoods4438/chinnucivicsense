import { GoogleGenerativeAI } from '@google/generative-ai';

export const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
  'gemini-flash-lite-latest',
  'gemini-flash-latest',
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

function buildForensicPrompt(isLiveCamera = false, langName = 'English') {
  const langClause =
    langName && langName !== 'English'
      ? `\nLANGUAGE: Write "fakeReason", "title", and "description" in natural ${langName} (keep JSON keys and "issueType"/"spoofType" enum values in English).`
      : '';
  const liveCamSection = isLiveCamera
    ? `\nLIVE CAMERA SPOOF CHECK (CRITICAL):
This image was captured via a live camera/webcam. Someone may be attempting a presentation attack by holding a smartphone, laptop, tablet, monitor, TV, or printed paper displaying a fake, web-downloaded, or AI-generated garbage/pothole/civic image in front of the camera!
Look very closely for ANY screen or print spoof cues:
- Phone/tablet/laptop/monitor bezels, edges, corners, keyboard, desk, fingers/hands holding a device, or indoor background framing an image.
- Glowing rectangular screen, unnatural LCD/OLED backlight bloom, glass reflections/glare, pixel sub-grid, moire wave lines, refresh-rate flicker bands, or UI elements/chrome.
- Paper edges, glossy print glare, flat 2D perspective, or AI-generated/CGI synthetic garbage appearance even when re-photographed through a webcam.
- Note: ONLY ignore the small dark "CIVICSENSE LIVE • <timestamp>" overlay bar at the bottom-left corner (added by our own app); everything else in the scene MUST be a genuine physical outdoor location directly in front of the camera, NOT a photo of another screen/image.`
    : '';

  return `You are an ultra-strict forensic municipal civic-issue image & anti-spoofing inspector. Examine this image carefully and return ONLY valid raw JSON (no markdown, no code fences):
{
  "isRealPhoto": true or false (false if AI-generated, CGI, synthetic, screenshot, photo of a phone/laptop/monitor/TV screen, printed photo held up to camera, cartoon, poster, illustration, stock image, or edited fake),
  "isAIOrFake": true or false (true if AI-generated, diffusion art, CGI, screenshot, photo-of-a-screen spoof, printed-photo spoof, poster, or web/stock fake),
  "spoofType": "one of [none, ai_generated, phone_or_monitor_spoof, screenshot, printed_photo, stock_or_web_fake, selfie_or_indoor, non_civic]",
  "isHumanOrSelfie": true or false (true if the main subject is a person/selfie/face/portrait or indoor room/office/classroom),
  "isCivic": true or false (true ONLY if it is an authentic direct outdoor real-world photograph of a physical civic issue: garbage, pothole, road_crack, streetlight, water_leak, open_drain, or damaged_road),
  "fakeReason": "specific clear forensic reason why rejected (e.g. 'Photo of a phone/monitor screen showing an image instead of a real outdoor scene' or 'AI-generated synthetic garbage image'), else empty string",
  "issueType": "one of [garbage, pothole, road_crack, streetlight, water_leak, open_drain, damaged_road] or other",
  "title": "concise municipal title naming the civic issue",
  "description": "2-3 sentence report describing exact issue, severity, and public impact"
}
Reject ANY AI-generated civic scene (unusually smooth/cinematic lighting, hyper-clean symmetrical textures, impossible reflections/shapes, diffusion artifacts) AND ANY photo of a screen/printout showing civic issues.${langClause}${liveCamSection}`;
}

/**
 * Inspects a civic issue image with Gemini Vision using the configured API key.
 * Returns { analyzed: true, model, analysis } on success, or { analyzed: false, error } if unavailable.
 */
export async function inspectCivicPhotoWithGemini({
  file = null,
  dataUrl = '',
  explicitKey = '',
  isLiveCamera = false,
  langName = 'English',
}) {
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
  const prompt = buildForensicPrompt(isLiveCamera, langName);
  let lastError = '';

  for (const modelName of GEMINI_MODELS) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: { temperature: 0.1 },
      });
      const result = await model.generateContent([
        prompt,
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
    } catch (err) {
      lastError = err?.message || String(err);
      // Try next Gemini model on 404/503/quota
    }
  }

  return { analyzed: false, reason: 'gemini_unavailable', error: lastError };
}
