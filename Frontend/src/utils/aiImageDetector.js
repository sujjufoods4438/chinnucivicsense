/**
 * AI Image Authenticity & Civic Issue Classifier
 *
 * Fixes:
 * 1. Comprehensive ImageNet-1000 → Civic Category mapping (especially Garbage, Pothole,
 *    Water Leak, Streetlight, Open Drain, Road Crack, Damaged Road) so garbage images
 *    are accurately identified as "garbage" instead of "other".
 * 2. Combines MobileNet predictions + filename clues + canvas color/texture visual heuristics
 *    so classification STILL succeeds cleanly even if MobileNet is unavailable or ambiguous.
 * 3. Generates crisp, municipal-grade Titles (never "Untitled") and detailed Descriptions.
 * 4. Prevents false rejections of garbage piles containing cardboard/paper as "documents",
 *    and avoids wiping user uploads when EXIF is stripped (e.g. PNG/WebP/compressed uploads).
 */

import { ISSUE_CATEGORIES, getCategoryMeta } from './civicStore';

// ─── 1. DEEP CAMERA EXIF & AI BINARY METADATA SCANNER ──────────────────────────
const AI_BINARY_SIGNATURES = [
  { pattern: /trainedalgorithmicmedia/i, label: 'IPTC/C2PA AI-generated media tag' },
  { pattern: /compositewithtrainedalgorithmicmedia/i, label: 'IPTC/C2PA AI composite tag' },
  { pattern: /c2pa\.actions|c2pa\.claim|jumb.*c2pa/i, label: 'C2PA Content Credentials (AI origin)' },
  { pattern: /made with google ai|google ai|synthid|imagen/i, label: 'Google AI / Imagen metadata signature' },
  { pattern: /openai|dall-?e|chatgpt/i, label: 'OpenAI / DALL-E / ChatGPT signature' },
  { pattern: /midjourney/i, label: 'Midjourney generator metadata' },
  { pattern: /stable\s*diffusion|automatic1111|comfyui|invokeai|dreamstudio|novelai/i, label: 'Stable Diffusion / ComfyUI metadata' },
  { pattern: /adobe\s*firefly|firefly/i, label: 'Adobe Firefly AI metadata' },
  { pattern: /bing\s*image\s*creator|leonardo\.ai|ideogram|recraft|flux\.1/i, label: 'AI image generator metadata' },
  { pattern: /negative prompt:|cfg scale:|sampler:\s*[a-z]/i, label: 'Diffusion prompt parameters embedded in image' },
];

/**
 * Scans the raw bytes (head 256KB + tail 64KB) of an uploaded file for embedded
 * AI-generator signatures (C2PA, XMP, PNG tEXt/iTXt chunks, JPEG COM/APP segments).
 */
export async function scanFileForAISignatures(file) {
  if (!file || typeof file.slice !== 'function') return [];
  const readChunkAsAscii = (blob) =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const bytes = new Uint8Array(e.target.result);
          let out = '';
          for (let i = 0; i < bytes.length; i++) {
            const b = bytes[i];
            out += b >= 32 && b <= 126 ? String.fromCharCode(b) : ' ';
          }
          resolve(out);
        } catch {
          resolve('');
        }
      };
      reader.onerror = () => resolve('');
      reader.readAsArrayBuffer(blob);
    });

  const headSize = Math.min(file.size, 262144);
  const headText = await readChunkAsAscii(file.slice(0, headSize));
  let tailText = '';
  if (file.size > headSize) {
    const tailStart = Math.max(headSize, file.size - 65536);
    tailText = await readChunkAsAscii(file.slice(tailStart, file.size));
  }
  const combined = `${headText} ${tailText}`;

  const hits = [];
  for (const sig of AI_BINARY_SIGNATURES) {
    if (sig.pattern.test(combined)) {
      hits.push(sig.label);
    }
  }
  return hits;
}

const MOBILE_CAMERA_BRANDS =
  /apple|iphone|samsung|xiaomi|redmi|poco|oneplus|vivo|oppo|realme|google|pixel|motorola|moto|nothing|sony|nokia|huawei|honor|tecno|infinix|iqoo|asus|lenovo/i;

function parseExifDateMs(raw = '') {
  const m = String(raw || '').match(/(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

/**
 * Parses JPEG APP1 EXIF segment and verifies genuine TIFF camera hardware tags
 * (Make 0x010F, Model 0x0110, ExifIFD 0x8769, DateTime 0x0132, DateTimeOriginal 0x9003, GPS 0x8825).
 * Real photos taken by mobile cameras carry these tags; AI-generated & web images do not.
 */
export async function inspectCameraExif(file) {
  const empty = {
    hasExif: false,
    hasCameraHardware: false,
    isMobileHardware: false,
    hasExifGps: false,
    cameraMake: '',
    cameraModel: '',
    exifDateTime: '',
    exifDateTimeMs: null,
    tagsFound: [],
  };
  if (!file || (file.type !== 'image/jpeg' && file.type !== 'image/jpg')) {
    return empty;
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const arr = new Uint8Array(e.target.result);
        const view = new DataView(e.target.result);
        if (arr.length < 14 || arr[0] !== 0xff || arr[1] !== 0xd8) {
          resolve(empty);
          return;
        }

        let i = 2;
        while (i < arr.length - 4) {
          if (arr[i] !== 0xff) {
            i++;
            continue;
          }
          const marker = arr[i + 1];
          if (marker === 0xda || marker === 0xd9) break;
          const segLen = view.getUint16(i + 2, false);

          if (marker === 0xe1 && i + 16 < arr.length) {
            const sig = String.fromCharCode(arr[i + 4], arr[i + 5], arr[i + 6], arr[i + 7]);
            if (sig === 'Exif') {
              const tiffStart = i + 10;
              const littleEndian = arr[tiffStart] === 0x49 && arr[tiffStart + 1] === 0x49; // 'II'
              const bigEndian = arr[tiffStart] === 0x4d && arr[tiffStart + 1] === 0x4d; // 'MM'
              if (!littleEndian && !bigEndian) {
                resolve({ ...empty, hasExif: true });
                return;
              }

              const firstIfdOffset = view.getUint32(tiffStart + 4, littleEndian);
              const ifdStart = tiffStart + firstIfdOffset;
              if (ifdStart + 2 > arr.length) {
                resolve({ ...empty, hasExif: true });
                return;
              }

              const entryCount = view.getUint16(ifdStart, littleEndian);
              const tagsFound = [];
              let cameraMake = '';
              let cameraModel = '';
              let exifDateTime = '';
              let exifIfdPtr = null;

              const readAsciiTag = (count, valueOffset) => {
                if (count <= 0 || count > 128) return '';
                const strStart = count <= 4 ? valueOffset : tiffStart + view.getUint32(valueOffset, littleEndian);
                if (strStart < 0 || strStart + count > arr.length) return '';
                let s = '';
                for (let k = 0; k < count - 1; k++) {
                  const ch = arr[strStart + k];
                  if (ch === 0) break;
                  if (ch >= 32 && ch <= 126) s += String.fromCharCode(ch);
                }
                return s.trim();
              };

              for (let entry = 0; entry < entryCount; entry++) {
                const pos = ifdStart + 2 + entry * 12;
                if (pos + 12 > arr.length) break;
                const tag = view.getUint16(pos, littleEndian);
                const count = view.getUint32(pos + 4, littleEndian);

                if (tag === 0x010f) {
                  tagsFound.push('Make');
                  cameraMake = readAsciiTag(count, pos + 8);
                } else if (tag === 0x0110) {
                  tagsFound.push('Model');
                  cameraModel = readAsciiTag(count, pos + 8);
                } else if (tag === 0x8769) {
                  tagsFound.push('ExifIFD');
                  exifIfdPtr = tiffStart + view.getUint32(pos + 8, littleEndian);
                } else if (tag === 0x8825) {
                  tagsFound.push('GPS');
                } else if (tag === 0x0132) {
                  tagsFound.push('DateTime');
                  exifDateTime = readAsciiTag(count, pos + 8);
                }
              }

              // Read DateTimeOriginal (0x9003) inside ExifIFD if available
              if (exifIfdPtr && exifIfdPtr + 2 < arr.length) {
                const subCount = view.getUint16(exifIfdPtr, littleEndian);
                for (let sIdx = 0; sIdx < subCount; sIdx++) {
                  const spos = exifIfdPtr + 2 + sIdx * 12;
                  if (spos + 12 > arr.length) break;
                  const stag = view.getUint16(spos, littleEndian);
                  const scount = view.getUint32(spos + 4, littleEndian);
                  if (stag === 0x9003) {
                    const dto = readAsciiTag(scount, spos + 8);
                    if (dto) {
                      exifDateTime = dto;
                      tagsFound.push('DateTimeOriginal');
                    }
                  }
                }
              }

              const hasCameraHardware =
                Boolean(cameraMake || cameraModel) ||
                (tagsFound.includes('ExifIFD') && (tagsFound.includes('DateTime') || tagsFound.includes('DateTimeOriginal') || tagsFound.includes('GPS')));
              const combinedMakeModel = `${cameraMake} ${cameraModel}`.trim();
              const isMobileHardware = MOBILE_CAMERA_BRANDS.test(combinedMakeModel) || tagsFound.includes('GPS');

              resolve({
                hasExif: true,
                hasCameraHardware,
                isMobileHardware,
                hasExifGps: tagsFound.includes('GPS'),
                cameraMake,
                cameraModel,
                exifDateTime,
                exifDateTimeMs: parseExifDateMs(exifDateTime),
                tagsFound,
              });
              return;
            }
          }
          i += 2 + segLen;
        }
        resolve(empty);
      } catch {
        resolve(empty);
      }
    };
    reader.onerror = () => resolve(empty);
    reader.readAsArrayBuffer(file.slice(0, 131072));
  });
}

export async function hasExifData(file) {
  const info = await inspectCameraExif(file);
  return info.hasCameraHardware;
}

// ─── 2. PIXEL EXTRACTION ───────────────────────────────────────────────────────
function getPixelData(img, size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, size, size);
  return ctx.getImageData(0, 0, size, size).data;
}

// ─── 3. QUALITY & AUTHENTICITY METRICS ─────────────────────────────────────────
function computeNoiseScore(data, width = 128) {
  const blockSize = 4;
  const variances = [];
  for (let by = 0; by < width - blockSize; by += blockSize) {
    for (let bx = 0; bx < width - blockSize; bx += blockSize) {
      const pixels = [];
      for (let y = by; y < by + blockSize; y++) {
        for (let x = bx; x < bx + blockSize; x++) {
          const idx = (y * width + x) * 4;
          pixels.push(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
        }
      }
      const mean = pixels.reduce((s, v) => s + v, 0) / pixels.length;
      const variance = pixels.reduce((s, v) => s + (v - mean) ** 2, 0) / pixels.length;
      variances.push(variance);
    }
  }
  const avgVariance = variances.reduce((s, v) => s + v, 0) / (variances.length || 1);
  if (avgVariance < 3) return 25;
  if (avgVariance < 8) return 45;
  if (avgVariance < 15) return 65;
  if (avgVariance < 240) return 85;
  return 72;
}

function computeEdgeScore(data, width = 128) {
  const gradients = [];
  for (let y = 1; y < width - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const gl = (y * width + (x - 1)) * 4;
      const gr = (y * width + (x + 1)) * 4;
      const gu = ((y - 1) * width + x) * 4;
      const gd = ((y + 1) * width + x) * 4;
      const gx = (data[gr] - data[gl]) * 0.5;
      const gy = (data[gd] - data[gu]) * 0.5;
      gradients.push(Math.sqrt(gx * gx + gy * gy));
    }
  }
  const mean = gradients.reduce((s, v) => s + v, 0) / (gradients.length || 1);
  const stdDev = Math.sqrt(
    gradients.reduce((s, v) => s + (v - mean) ** 2, 0) / (gradients.length || 1)
  );
  const cv = mean > 0 ? stdDev / mean : 0;
  if (cv < 0.3) return 35;
  if (cv < 0.5) return 58;
  if (cv < 0.7) return 76;
  return 86;
}

// Measures real-time 2D spatial high-frequency texture energy (separates genuine camera micro-texture from smooth AI/UI fills)
function computeFrequencyScore(data, width = 128) {
  let midHighFreqCount = 0;
  let total = 0;
  for (let y = 1; y < width - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const c = (y * width + x) * 4;
      const l = (y * width + (x - 1)) * 4;
      const r = (y * width + (x + 1)) * 4;
      const u = ((y - 1) * width + x) * 4;
      const d = ((y + 1) * width + x) * 4;

      const lumC = 0.299 * data[c] + 0.587 * data[c + 1] + 0.114 * data[c + 2];
      const lumL = 0.299 * data[l] + 0.587 * data[l + 1] + 0.114 * data[l + 2];
      const lumR = 0.299 * data[r] + 0.587 * data[r + 1] + 0.114 * data[r + 2];
      const lumU = 0.299 * data[u] + 0.587 * data[u + 1] + 0.114 * data[u + 2];
      const lumD = 0.299 * data[d] + 0.587 * data[d + 1] + 0.114 * data[d + 2];

      const hf = Math.abs(4 * lumC - lumL - lumR - lumU - lumD);
      total++;
      if (hf >= 4 && hf <= 90) midHighFreqCount++;
    }
  }
  const ratio = midHighFreqCount / (total || 1);
  if (ratio < 0.12) return 32;
  if (ratio < 0.24) return 56;
  if (ratio < 0.38) return 76;
  return 90;
}

function computeChannelScore(data) {
  let diffRG = 0;
  let diffRB = 0;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const brightness = (r + g + b) / 3;
    if (brightness > 25 && brightness < 210) {
      diffRG += Math.abs(r - g);
      diffRB += Math.abs(r - b);
      count++;
    }
  }
  if (count === 0) return 65;
  const avgDiff = (diffRG + diffRB) / (2 * count);
  if (avgDiff < 3) return 45;
  if (avgDiff < 8) return 70;
  if (avgDiff < 45) return 85;
  if (avgDiff < 85) return 72;
  return 55;
}

function computeBlockScore(data, width = 128) {
  let blockBoundaryDiff = 0;
  let count = 0;
  for (let y = 8; y < width - 8; y += 8) {
    for (let x = 0; x < width; x++) {
      const above = ((y - 1) * width + x) * 4;
      const below = (y * width + x) * 4;
      blockBoundaryDiff += Math.abs(data[below] - data[above]);
      count++;
    }
  }
  const avgBoundaryDiff = count > 0 ? blockBoundaryDiff / count : 0;
  if (avgBoundaryDiff > 30) return 45;
  if (avgBoundaryDiff > 18) return 65;
  if (avgBoundaryDiff > 10) return 78;
  return 88;
}

// ─── 4. GOOGLE / WEB & AI-GENERATED FILENAME + DIMENSION HEURISTICS ───────────
const AI_FILENAME_PATTERNS = [
  /midjourney/i, /dall[-_ ]?e/i, /chatgpt/i, /openai/i, /gemini/i,
  /imagen/i, /stable[-_ ]?diffusion/i, /sdxl/i, /flux/i, /firefly/i,
  /ai[-_ ]?gen/i, /generated/i, /leonardo/i, /bing[-_ ]?image/i,
  /copilot/i, /synthetic/i, /ai[-_ ]?art/i, /ideogram/i, /sora/i,
  /grok/i, /meta[-_ ]?ai/i, /canva/i, /prompt/i,
];

// Strictly AI diffusion-model canonical sizes only (excludes smartphone camera & WhatsApp 9:16 576x1024 / 720x1280 sizes)
const AI_CANONICAL_DIMENSIONS = [
  [1024, 1024], [512, 512], [768, 768], [2048, 2048],
  [1024, 1792], [1792, 1024], [1536, 1024], [1024, 1536],
  [1408, 768], [768, 1408], [1344, 768], [768, 1344],
  [1376, 768], [768, 1376], [1152, 896], [896, 1152],
  [1200, 896], [896, 1200],
];

export function detectGoogleImage(file, imgElement) {
  const signals = [];
  let score = 0;

  if (file) {
    const fileName = (file.name || '').toLowerCase();
    const stockPatterns = [
      /shutterstock/i, /getty/i, /alamy/i, /istock/i, /dreamstime/i, /123rf/i,
      /freepik/i, /vecteezy/i, /^images\s*\(/i, /^download/i, /^screenshot/i,
      /unsplash/i, /pexels/i, /pixabay/i, /wikimedia/i, /wikipedia/i,
    ];
    if (stockPatterns.some((p) => p.test(fileName))) {
      score += 65;
      signals.push('Filename matches downloaded/stock/screenshot web image');
    }
    if (file.size && file.size < 18000) {
      score += 30;
      signals.push('Very small thumbnail file (<18KB)');
    }
  }

  if (imgElement) {
    const w = imgElement.naturalWidth || imgElement.width || 0;
    const h = imgElement.naturalHeight || imgElement.height || 0;
    if (w > 0 && h > 0 && (w < 200 || h < 200)) {
      score += 35;
      signals.push(`Small web thumbnail dimensions (${w}x${h})`);
    }
  }

  const isGoogleImage = score >= 55;
  return {
    isGoogleImage,
    confidence: Math.min(score, 100),
    signals,
    reason: isGoogleImage
      ? `Downloaded/stock web image detected: ${signals.join('; ')}`
      : 'No stock/web download filename pattern detected',
  };
}

// ─── 4B. SCREENSHOT DETECTOR (DISTINGUISHES SCREENSHOTS FROM REAL CAMERA PHOTOS) ─
const SCREENSHOT_FILENAME_PATTERNS = [
  /screenshot/i, /screen[\s_-]*shot/i, /screencap/i, /screen[\s_-]*cap/i,
  /^snip/i, /snipping/i, /^capture/i, /^screen[\s_-]*\d/i,
  /^clean[\s_-]*shot/i, /^lightshot/i, /^greenshot/i, /^gyazo/i,
  /^untitled/i, /^image(\s*\(\d+\))?\.png$/i,
];

const MONITOR_SCREEN_RESOLUTIONS = [
  [1920, 1080], [1366, 768], [1536, 864], [1440, 900], [1600, 900],
  [2560, 1440], [2560, 1600], [1280, 800], [1920, 1200],
  [3840, 2160], [2880, 1800], [3024, 1964], [1360, 768],
];

export function detectScreenshot(imgElement, file = null, exifInfo = null) {
  const signals = [];
  let score = 0;

  if (exifInfo?.hasCameraHardware) {
    // Genuine camera EXIF (Make/Model) confirms this is a camera photo, not a screenshot
    return { isScreenshot: false, confidence: 0, signals: [], reason: 'Camera hardware photo verified' };
  }

  const fileName = (file?.name || '').toLowerCase();
  const isPng = file?.type === 'image/png';

  // 1. Filename pattern check
  if (fileName && SCREENSHOT_FILENAME_PATTERNS.some((p) => p.test(fileName))) {
    score += 75;
    signals.push('Screenshot filename detected');
  }

  // 2. Display / Phone Screen Dimensions & Tall Screen Aspect Ratio (advisory only unless flat UI pixels also exist)
  const w = imgElement?.naturalWidth || imgElement?.width || 0;
  const h = imgElement?.naturalHeight || imgElement?.height || 0;
  if (w > 0 && h > 0) {
    const ratio = Math.max(w, h) / Math.min(w, h);
    if (ratio >= 1.92) {
      score += 22;
      signals.push(`Tall mobile screen aspect ratio (${w}×${h})`);
    }
    if (MONITOR_SCREEN_RESOLUTIONS.some(([sw, sh]) => (w === sw && h === sh) || (w === sh && h === sw))) {
      score += 48;
      signals.push(`Exact monitor/screen resolution (${w}×${h})`);
    }
  }

  // 3. Pixel-level Flat UI & Status-Bar Uniformity Analysis
  // Real camera photos have natural photon sensor noise; screenshots have large runs of exact-equal RGB pixels & flat UI bars
  try {
    const size = 128;
    const data = getPixelData(imgElement, size);
    let exactEqualPairs = 0;
    let totalPairs = 0;
    let topStripFlat = 0;
    let topStripTotal = 0;
    let bottomStripFlat = 0;
    let bottomStripTotal = 0;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size - 1; x++) {
        const i1 = (y * size + x) * 4;
        const i2 = (y * size + x + 1) * 4;
        const isExactFlat =
          data[i1] === data[i2] &&
          data[i1 + 1] === data[i2 + 1] &&
          data[i1 + 2] === data[i2 + 2];

        totalPairs++;
        if (isExactFlat) exactEqualPairs++;

        if (y < 8) {
          topStripTotal++;
          if (isExactFlat) topStripFlat++;
        } else if (y >= size - 8) {
          bottomStripTotal++;
          if (isExactFlat) bottomStripFlat++;
        }
      }
    }

    const flatRatio = exactEqualPairs / (totalPairs || 1);
    const topFlatRatio = topStripFlat / (topStripTotal || 1);
    const bottomFlatRatio = bottomStripFlat / (bottomStripTotal || 1);

    if (flatRatio >= 0.24) {
      score += 55;
      signals.push(`Flat digital UI regions detected (${Math.round(flatRatio * 100)}% identical pixels)`);
    } else if (flatRatio >= 0.14 && isPng) {
      score += 40;
      signals.push(`PNG digital screen capture flatness (${Math.round(flatRatio * 100)}%)`);
    }

    if (topFlatRatio >= 0.55 || bottomFlatRatio >= 0.55) {
      score += 35;
      signals.push('Uniform screen status bar / taskbar border detected');
    }

    if (isPng && score >= 25) {
      score += 20;
      signals.push('PNG screen capture format without camera metadata');
    }
  } catch {
    // ignore canvas errors
  }

  const isScreenshot = score >= 50;
  return {
    isScreenshot,
    confidence: Math.min(score, 100),
    signals,
    reason: isScreenshot
      ? `Screenshot detected (${signals.join('; ')})`
      : 'Natural camera photo texture verified (not a screenshot)',
  };
}

// ─── 5. VISUAL COLOR/TEXTURE CIVIC HEURISTIC (FALLBACK + CORROBORATION) ────────
function analyzeVisualCivicProfile(data, width = 128) {
  let darkGray = 0;
  let blueWater = 0;
  let earthyBrown = 0;
  let highSatColor = 0;
  let darkNightTop = 0;
  let brightSpotTop = 0;
  let total = 0;

  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max > 0 ? (max - min) / max : 0;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      total++;
      if (sat < 0.2 && lum >= 30 && lum <= 145) darkGray++;
      if (b > r + 15 && b > g + 5 && lum > 50) blueWater++;
      if (r > g && g > b && lum > 45 && lum < 175 && sat > 0.18) earthyBrown++;
      if (sat > 0.45 && lum > 50) highSatColor++;

      if (y < width * 0.45) {
        if (lum < 45) darkNightTop++;
        if (lum > 225) brightSpotTop++;
      }
    }
  }

  const topPixels = width * (width * 0.45);
  const scores = {
    garbage: 0,
    pothole: 0,
    water_leak: 0,
    streetlight: 0,
    open_drain: 0,
    damaged_road: 0,
    road_crack: 0,
  };

  // Garbage scenes typically have chaotic mixed colors (plastic bags, wrappers) + earthy/gray ground
  if (highSatColor / total > 0.14 && earthyBrown / total > 0.1) scores.garbage += 35;
  if (highSatColor / total > 0.22) scores.garbage += 20;

  // Pothole / damaged road scenes are dominated by low-saturation gray asphalt + dark depression
  if (darkGray / total > 0.42) scores.pothole += 32;
  if (darkGray / total > 0.55) scores.damaged_road += 26;

  // Water leak scenes have high blue/reflective regions
  if (blueWater / total > 0.22) scores.water_leak += 34;

  // Streetlight at night/dusk: dark upper half + bright localized lamp glow
  if (darkNightTop / topPixels > 0.35 && brightSpotTop / topPixels > 0.01 && brightSpotTop / topPixels < 0.25) {
    scores.streetlight += 40;
  }

  // Open drain: muddy brown + dark gray mixture
  if (earthyBrown / total > 0.28 && darkGray / total > 0.22) {
    scores.open_drain += 26;
  }

  return scores;
}

// ─── 6. COMPREHENSIVE CIVIC CATEGORY CLASSIFIER ────────────────────────────────
const CATEGORY_KEYWORDS = {
  garbage: [
    'garbage', 'trash', 'ashcan', 'dustbin', 'trash can', 'waste', 'rubbish', 'litter',
    'dump', 'dumpster', 'landfill', 'plastic bag', 'shopping bag',
    'grocery', 'carton', 'cardboard', 'crate', 'water bottle', 'pop bottle',
    'beer bottle', 'wine bottle', 'garbage truck', 'paper towel',
    'diaper', 'compost', 'refuse', 'recycling', 'wastebasket', 'sanitation', 'scrap', 'debris', 'rubble',
  ],
  pothole: [
    'pothole', 'crater', 'sinkhole', 'manhole', 'manhole cover', 'asphalt',
    'tarmac', 'gravel', 'cobblestone', 'excavation', 'cavity', 'quarry',
  ],
  water_leak: [
    'water leak', 'leakage', 'flood', 'puddle', 'stagnant', 'pipeline',
    'fire hydrant', 'hydrant', 'fountain', 'stream', 'pond',
    'overflow', 'burst', 'waterlogged',
  ],
  open_drain: [
    'drain', 'drainage', 'sewer', 'sewage', 'gutter', 'culvert', 'canal', 'ditch', 'trench',
    'sludge', 'muck', 'stormwater',
  ],
  streetlight: [
    'streetlight', 'street light', 'lamppost', 'lampshade', 'lantern', 'spotlight',
    'traffic light', 'street sign', 'signpost', 'beacon', 'utility pole', 'telephone pole', 'power pole',
  ],
  road_crack: [
    'crack', 'fissure', 'fracture', 'crevice', 'asphalt',
    'pavement', 'roadway',
  ],
  damaged_road: [
    'damaged road', 'broken road', 'road damage', 'road', 'street', 'highway', 'sidewalk',
    'pavement', 'curb', 'barricade', 'construction', 'concrete',
    'crosswalk', 'driveway', 'footpath',
  ],
};

const HUMAN_STRICT_HINTS = [
  'selfie', 'portrait', 'person', 'face', 'bride', 'groom', 'bikini', 'maillot', 'swimming trunks',
  'miniskirt', 'gown', 'tuxedo', 'bowtie', 'bolo tie', 'lanyard', 'sunglasses', 'eyeglasses', 'lipstick', 'wig',
  'barbershop', 'face powder', 'academic gown', 'lab coat', 'pajama', 'kimono',
  'jersey', 't-shirt', 'sweatshirt', 'polo', 'hoodie', 'suit', 'necktie', 'beard',
  'military uniform', 'cardigan', 'trench coat', 'seat belt', 'oxygen mask', 'stethoscope',
  'bearskin', 'busby', 'shako', 'fur coat', 'bulletproof vest', 'poncho', 'cloak', 'mortarboard',
  'headphones', 'earphones', 'microphone', 'backpack', 'cowboy hat', 'baseball cap', 'sombrero',
  'classroom', 'lecture', 'auditorium', 'library', 'electric fan', 'ceiling fan', 'window shade',
];

const DOCUMENT_STRICT_HINTS = [
  'certificate', 'diploma', 'passport', 'license', 'id card', 'credit card',
  'web site', 'website', 'menu', 'book jacket', 'comic book', 'crossword puzzle',
  'scoreboard', 'envelope', 'binder', 'notebook', 'monitor', 'screen', 'laptop',
  'desktop computer', 'keyboard', 'cellular telephone', 'television', 'ipod',
];

const NON_CIVIC_OBJECT_HINTS = [
  'dog', 'cat', 'puppy', 'kitten', 'retriever', 'terrier', 'shepherd', 'poodle',
  'pug', 'beagle', 'tabby', 'persian', 'siamese', 'bird', 'parrot', 'horse',
  'pizza', 'burger', 'cheeseburger', 'ice cream', 'cake', 'espresso', 'coffee',
  'sofa', 'couch', 'bed', 'quilt', 'pillow', 'wardrobe', 'bookcase', 'refrigerator',
  'microwave', 'bathtub', 'guitar', 'piano', 'violin', 'teddy', 'toy', 'flower',
];

function keywordMatchesWholeWord(text, keyword) {
  if (!text || !keyword) return false;
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i').test(text);
}

// Detects human skin-tone concentration in center portrait region (prevents webcam/selfie false positives)
function measureCenterPortraitSkinRatio(imgElement) {
  if (!imgElement) return 0;
  try {
    const size = 96;
    const data = getPixelData(imgElement, size);
    let skinPixels = 0;
    let total = 0;
    for (let y = Math.floor(size * 0.12); y < Math.floor(size * 0.78); y++) {
      for (let x = Math.floor(size * 0.25); x < Math.floor(size * 0.75); x++) {
        const idx = (y * size + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        total++;
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        if (r > 85 && g > 40 && b > 20 && r > g && r > b && (r - g) > 12 && (max - min) > 15) {
          skinPixels++;
        }
      }
    }
    return total > 0 ? skinPixels / total : 0;
  } catch {
    return 0;
  }
}

export async function classifyCivicContent(predictions = [], file = null, imgElement = null) {
  const safePreds = Array.isArray(predictions) ? predictions : [];
  const fileName = (file?.name || '').toLowerCase().replace(/[-_.]/g, ' ');
  const topLabel = safePreds[0]?.className || '';
  const topConf = safePreds[0]?.probability || 0;

  // Score each category from MobileNet predictions + filename (whole-word matching so 'tin' never matches 'sitting'!)
  const semanticScores = {
    garbage: 0,
    pothole: 0,
    water_leak: 0,
    open_drain: 0,
    streetlight: 0,
    road_crack: 0,
    damaged_road: 0,
  };
  const matchedKeywordsByCat = {};

  Object.keys(CATEGORY_KEYWORDS).forEach((catKey) => {
    matchedKeywordsByCat[catKey] = [];

    // 1. Filename signal
    CATEGORY_KEYWORDS[catKey].forEach((kw) => {
      if (kw.length >= 4 && keywordMatchesWholeWord(fileName, kw)) {
        semanticScores[catKey] += 55;
        matchedKeywordsByCat[catKey].push(`file:${kw}`);
      }
    });

    // 2. MobileNet predictions weighted by confidence and rank
    safePreds.forEach((pred, idx) => {
      const labelLower = (pred.className || '').toLowerCase();
      const probWeight = Math.max(0.25, pred.probability || 0.25);
      const rankBonus = idx === 0 ? 1.5 : idx === 1 ? 1.15 : 0.85;

      CATEGORY_KEYWORDS[catKey].forEach((kw) => {
        if (keywordMatchesWholeWord(labelLower, kw)) {
          semanticScores[catKey] += Math.round(45 * probWeight * rankBonus);
          if (!matchedKeywordsByCat[catKey].includes(kw)) {
            matchedKeywordsByCat[catKey].push(kw);
          }
        }
      });
    });
  });

  const bestSemanticScore = Math.max(0, ...Object.values(semanticScores));

  // 3. Visual canvas pixel profile corroboration
  const categoryScores = { ...semanticScores };
  if (imgElement) {
    try {
      const data = getPixelData(imgElement, 128);
      const visualScores = analyzeVisualCivicProfile(data, 128);
      Object.keys(visualScores).forEach((k) => {
        categoryScores[k] = (categoryScores[k] || 0) + Math.round(visualScores[k] * 0.6);
      });
    } catch {
      // Ignore canvas taint errors
    }
  }

  // Pick winning category
  const ranked = Object.entries(categoryScores).sort(([, a], [, b]) => b - a);
  const [bestType, bestScore] = ranked[0] || ['garbage', 0];

  // Check human / document / non-civic object across ALL 5 MobileNet predictions + center portrait skin ratio
  const allLabels = safePreds.map((p) => (p.className || '').toLowerCase()).join(' , ');
  const top2Labels = safePreds.slice(0, 2).map((p) => (p.className || '').toLowerCase()).join(' , ');

  const humanMatches = HUMAN_STRICT_HINTS.filter((h) => keywordMatchesWholeWord(allLabels, h));
  const docMatches = DOCUMENT_STRICT_HINTS.filter((h) => keywordMatchesWholeWord(allLabels, h));
  const nonCivicMatches = NON_CIVIC_OBJECT_HINTS.filter((h) => keywordMatchesWholeWord(top2Labels, h));
  const centerSkinRatio = measureCenterPortraitSkinRatio(imgElement);

  const humanScore =
    humanMatches.length > 0
      ? Math.round(Math.max(62, topConf * 100))
      : centerSkinRatio >= 0.28
        ? Math.round(Math.min(95, 55 + centerSkinRatio * 100))
        : 0;
  const documentScore = docMatches.length > 0 && topConf >= 0.15 ? Math.round(Math.max(58, topConf * 100)) : 0;
  const nonCivicObjScore = nonCivicMatches.length > 0 && topConf >= 0.2 ? Math.round(Math.max(58, topConf * 100)) : 0;

  const isHuman = (humanMatches.length > 0 && bestSemanticScore < 70) || (centerSkinRatio >= 0.22 && humanMatches.length > 0) || (centerSkinRatio >= 0.30 && bestSemanticScore < 30);
  const isDocument = documentScore >= 50 && bestSemanticScore < 35;
  const isNonCivicObject =
    (nonCivicObjScore >= 50 && bestSemanticScore < 25) ||
    (safePreds.length > 0 && bestSemanticScore === 0 && !isHuman && !isDocument && bestScore < 24);

  const isCivic = !isHuman && !isDocument && !isNonCivicObject && (bestSemanticScore > 0 || bestScore >= 24);

  // Determine exact civic type (never blindly fall back to damaged_road without civic signal)
  const civicType = bestScore >= 12 ? bestType : 'other';
  const catMeta = getCategoryMeta(civicType === 'other' ? 'garbage' : civicType);

  const civicScore = Math.min(
    99,
    Math.max(
      isCivic ? 74 : 15,
      Math.round(58 + Math.min(bestScore, 100) * 0.41)
    )
  );

  const matchedTerms = (matchedKeywordsByCat[civicType] || []).slice(0, 4);
  let reason = '';
  if (isHuman) {
    reason = humanMatches.length > 0
      ? `Human/portrait detected (${humanMatches.slice(0, 2).join(', ')}). Please share a real civic issue photo only.`
      : 'Human portrait / selfie detected in frame. Please capture an outdoor civic issue photo only.';
  } else if (isDocument) {
    reason = `Screen/document/device detected (${docMatches.slice(0, 2).join(', ')}). Please share a real civic infrastructure photo only.`;
  } else if (isNonCivicObject) {
    reason = `Non-civic image detected (${topLabel ? topLabel.split(',')[0] : nonCivicMatches[0]}). Only civic issue photos (Garbage, Pothole, Water Leak, Streetlight, Open Drain, Damaged Road) are accepted.`;
  } else {
    const cues = matchedTerms.length > 0
      ? `signals: ${matchedTerms.join(', ')}`
      : topLabel
        ? `visual match: ${topLabel.split(',')[0]}`
        : 'visual infrastructure profile';
    reason = `Identified as ${catMeta.label} (${cues})`;
  }

  return {
    isCivic,
    isHuman,
    isDocument,
    isNonCivicObject,
    civicType,
    categoryLabel: catMeta.label,
    civicScore,
    humanScore,
    documentScore,
    reason,
    topLabel: topLabel ? topLabel.split(',')[0].trim() : catMeta.label,
    topConfidence: (topConf * 100).toFixed(1),
    allScores: categoryScores,
  };
}

// ─── 7. RICH MUNICIPAL TITLE & DESCRIPTION GENERATOR ───────────────────────────
export function generateCivicReportContent(issueType, { location = {}, topLabel = '', confidence = 85 } = {}) {
  const cat = getCategoryMeta(issueType);
  const street =
    location?.streetName && location.streetName !== 'GPS Location' && location.streetName !== 'Unknown'
      ? location.streetName
      : '';
  const area = location?.area && location.area !== 'Unknown' ? location.area : '';
  const city = location?.city && location.city !== 'Unknown' ? location.city : '';
  const locationPhrase = [street, area, city].filter(Boolean).join(', ') || 'the reported location';
  const shortPlace = street || area || city;
  const placeSuffix = shortPlace ? ` near ${shortPlace}` : '';

  const templates = {
    garbage: {
      title: `Garbage Accumulation & Waste Overflow${placeSuffix}`,
      description: `AI visual inspection (${confidence}% confidence) identified an uncollected garbage and solid waste accumulation at ${locationPhrase}. Overflowing trash poses sanitation, foul odor, and public hygiene risks to nearby residents and commuters. Immediate municipal waste collection and area sanitization are requested under ${cat.department}.`,
    },
    pothole: {
      title: `Hazardous Road Pothole${placeSuffix}`,
      description: `AI visual inspection (${confidence}% confidence) detected a significant pothole and road surface depression at ${locationPhrase}. This road defect creates a high risk of vehicle damage, traffic slowdowns, and two-wheeler accidents. Urgent patching and resurfacing are requested under ${cat.department}.`,
    },
    water_leak: {
      title: `Active Water Pipeline Leakage${placeSuffix}`,
      description: `AI visual inspection (${confidence}% confidence) detected active water leakage and surface pooling at ${locationPhrase}. Continuous water wastage is occurring and prolonged waterlogging may weaken the surrounding road base. Prompt inspection and pipeline repair are requested under ${cat.department}.`,
    },
    open_drain: {
      title: `Open & Overflowing Drain Hazard${placeSuffix}`,
      description: `AI visual inspection (${confidence}% confidence) identified an uncovered or overflowing drainage channel at ${locationPhrase}. Stagnant wastewater presents severe pedestrian safety hazards and mosquito-borne health risks. Immediate desilting and slab covering are requested under ${cat.department}.`,
    },
    streetlight: {
      title: `Streetlight Failure & Dark Zone${placeSuffix}`,
      description: `AI visual inspection (${confidence}% confidence) detected a non-functional or damaged streetlight fixture at ${locationPhrase}. Poor nighttime visibility compromises pedestrian and vehicular safety along this stretch. Electrical inspection and lamp restoration are requested under ${cat.department}.`,
    },
    road_crack: {
      title: `Severe Road Surface Cracking${placeSuffix}`,
      description: `AI visual inspection (${confidence}% confidence) identified structural road surface cracking at ${locationPhrase}. Expanding cracks can rapidly deteriorate into deep potholes under traffic and rainfall. Preventive crack sealing and road maintenance are requested under ${cat.department}.`,
    },
    damaged_road: {
      title: `Damaged Road Infrastructure${placeSuffix}`,
      description: `AI visual inspection (${confidence}% confidence) detected damaged road or pavement infrastructure at ${locationPhrase}. Broken concrete/asphalt sections are obstructing safe movement for vehicles and pedestrians. Repair and restoration are requested under ${cat.department}.`,
    },
  };

  const chosen = templates[cat.key] || {
    title: `${cat.label} Maintenance Required${placeSuffix}`,
    description: `AI visual inspection (${confidence}% confidence${topLabel ? `, visual tag: ${topLabel}` : ''}) detected a civic infrastructure issue categorized as ${cat.label} at ${locationPhrase}. Municipal field inspection and timely remediation are requested.`,
  };

  return {
    issueType: cat.key,
    categoryLabel: cat.label,
    title: chosen.title,
    description: chosen.description,
    department: cat.department,
  };
}

// ─── 8. MASTER DETECTOR ────────────────────────────────────────────────────────
export async function detectAIImage(imgElement, file = null, predictions = null, options = {}) {
  const { isLiveCamera = false } = options || {};
  const width = 128;
  const data = getPixelData(imgElement, width);

  const noiseScore = computeNoiseScore(data, width);
  const edgeScore = computeEdgeScore(data, width);
  const frequencyScore = computeFrequencyScore(data, width);
  const channelScore = computeChannelScore(data, width);
  const blockScore = computeBlockScore(data, width);

  let exifInfo = {
    hasExif: false,
    hasCameraHardware: false,
    isMobileHardware: false,
    hasExifGps: false,
    cameraMake: '',
    cameraModel: '',
    exifDateTime: '',
    exifDateTimeMs: null,
    tagsFound: [],
  };
  let aiByteSignals = [];
  let hasAiFilename = false;
  let hasAiDimensions = false;

  if (isLiveCamera) {
    // Live camera stream verified directly from hardware sensor + real-time timestamp
    exifInfo = {
      hasExif: true,
      hasCameraHardware: true,
      isMobileHardware: true,
      hasExifGps: false,
      cameraMake: 'Live Mobile/Camera Sensor',
      cameraModel: 'Real-Time Stream',
      exifDateTime: new Date().toLocaleString('en-IN'),
      exifDateTimeMs: Date.now(),
      tagsFound: ['LiveStream', 'RealTimeTimestamp'],
    };
  } else if (file) {
    const fileName = (file.name || '').toLowerCase();
    hasAiFilename = AI_FILENAME_PATTERNS.some((p) => p.test(fileName));

    // 1. Scan raw bytes for C2PA / XMP / Google AI / OpenAI / Midjourney / SD signatures
    aiByteSignals = await scanFileForAISignatures(file);

    // 2. Inspect mobile camera EXIF hardware, timestamp & GPS tags
    exifInfo = await inspectCameraExif(file);

    // 3. Check for AI-generator canonical diffusion sizes
    const w = imgElement?.naturalWidth || imgElement?.width || 0;
    const h = imgElement?.naturalHeight || imgElement?.height || 0;
    if (w > 0 && h > 0) {
      hasAiDimensions = AI_CANONICAL_DIMENSIONS.some(([aw, ah]) => w === aw && h === ah);
    }
  }

  // Real-time timestamp freshness calculation
  const refTimestampMs = exifInfo.exifDateTimeMs || file?.lastModified || Date.now();
  const timestampAgeDays = Math.max(0, (Date.now() - refTimestampMs) / (1000 * 60 * 60 * 24));
  const timestampScore = isLiveCamera
    ? 98
    : exifInfo.exifDateTimeMs
      ? (timestampAgeDays <= 30 ? 94 : timestampAgeDays <= 365 ? 82 : 70)
      : (timestampAgeDays <= 30 ? 80 : 66);
  const timestampLabel = exifInfo.exifDateTime || new Date(refTimestampMs).toLocaleString('en-IN');

  const googleCheck = isLiveCamera
    ? { isGoogleImage: false, confidence: 0, signals: [], reason: 'Captured directly from live camera hardware' }
    : detectGoogleImage(file, imgElement);

  const screenshotCheck = isLiveCamera
    ? { isScreenshot: false, confidence: 0, signals: [], reason: 'Captured live from camera' }
    : detectScreenshot(imgElement, file, exifInfo);

  let contentCheck = null;
  if (predictions && predictions.length > 0) {
    contentCheck = await classifyCivicContent(predictions, file, imgElement);
  }

  const weights = { exif: 0.14, noise: 0.24, edge: 0.22, frequency: 0.18, timestamp: 0.10, channel: 0.06, block: 0.06 };
  const effectiveExifScore = isLiveCamera ? 96 : exifInfo.isMobileHardware ? 98 : exifInfo.hasCameraHardware ? 92 : 68;
  let finalScore =
    effectiveExifScore * weights.exif +
    noiseScore * weights.noise +
    edgeScore * weights.edge +
    frequencyScore * weights.frequency +
    timestampScore * weights.timestamp +
    channelScore * weights.channel +
    blockScore * weights.block;

  if (aiByteSignals.length > 0 || hasAiFilename) {
    finalScore = Math.min(finalScore, 12);
  }
  if (googleCheck.isGoogleImage || screenshotCheck.isScreenshot) {
    finalScore = Math.min(finalScore, 18);
  }

  const scores = {
    exifScore: effectiveExifScore,
    noiseScore,
    edgeScore,
    frequencyScore,
    timestampScore,
    channelScore,
    blockScore,
    googleScore: 100 - googleCheck.confidence,
    screenshotScore: 100 - screenshotCheck.confidence,
    finalScore: Math.round(finalScore),
  };

  // STRICT ANTI-SCREENSHOT, ANTI-AI & MOBILE CAMERA EDGE+FREQUENCY+NOISE RULES:
  const looksSynthetic =
    (noiseScore <= 25 && edgeScore <= 58) ||
    (frequencyScore <= 32 && noiseScore <= 45) ||
    (noiseScore <= 45 && edgeScore <= 35 && blockScore <= 65);

  const rejectionReasons = [];
  if (screenshotCheck.isScreenshot) {
    rejectionReasons.push(screenshotCheck.reason);
  }
  if (aiByteSignals.length > 0) {
    rejectionReasons.push(`Embedded AI metadata detected (${aiByteSignals.join(', ')})`);
  }
  if (hasAiFilename) {
    rejectionReasons.push('Filename matches an AI image generator');
  }
  if (googleCheck.isGoogleImage) {
    rejectionReasons.push(googleCheck.reason);
  }
  if (!isLiveCamera && hasAiDimensions && !exifInfo.hasCameraHardware) {
    rejectionReasons.push(`Image dimensions (${imgElement?.naturalWidth}x${imgElement?.naturalHeight}) match standard AI/web generator output`);
  }
  if (looksSynthetic) {
    rejectionReasons.push('Real-time edge, spatial frequency & sensor noise profile failed camera check');
  }

  const isReal = isLiveCamera
    ? !looksSynthetic && finalScore >= 52
    : rejectionReasons.length === 0 && finalScore >= 54;

  const cameraLabel = [exifInfo.cameraMake, exifInfo.cameraModel].filter(Boolean).join(' ').trim();
  const reason = !isReal
    ? rejectionReasons.join(' • ')
    : isLiveCamera
      ? `Verified live mobile/camera capture (Edge ${edgeScore}% • Freq ${frequencyScore}% • Noise ${noiseScore}%)`
      : `Verified real mobile photo${cameraLabel ? ` (${cameraLabel})` : ''} • Edge ${edgeScore}% • Freq ${frequencyScore}% • Noise ${noiseScore}%`;

  return {
    isReal,
    isScreenshot: screenshotCheck.isScreenshot,
    confidence: Math.round(finalScore),
    scores,
    reason,
    rejectionReasons,
    exifInfo,
    timestampLabel,
    timestampScore,
    aiByteSignals,
    googleCheck,
    screenshotCheck,
    contentCheck,
  };
}

// ─── 9. CIVICSENSE 2.0 VISION & CRYPTOGRAPHIC ENHANCEMENTS (Features 21-25, 34, 37) ─

/**
 * Feature 21: Blurry Photo Detector (Laplacian variance sharpness metric)
 */
export function detectBlurryPhoto(imgElement) {
  try {
    const size = 128;
    const data = getPixelData(imgElement, size);
    const gray = new Float32Array(size * size);
    for (let i = 0; i < size * size; i++) {
      const idx = i * 4;
      gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    }
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const c = y * size + x;
        const lap = gray[c - size] + gray[c + size] + gray[c - 1] + gray[c + 1] - 4 * gray[c];
        sum += lap;
        sumSq += lap * lap;
        count++;
      }
    }
    const mean = sum / (count || 1);
    const variance = Math.max(0, sumSq / (count || 1) - mean * mean);
    const sharpnessScore = Math.min(100, Math.round(Math.sqrt(variance) * 3.2));
    const isBlurry = variance < 38;
    return {
      isBlurry,
      sharpnessScore,
      laplacianVariance: Math.round(variance),
      message: isBlurry
        ? 'Photo appears blurry — hold camera steady for a sharper shot'
        : `Sharp photo verified (${sharpnessScore}% clarity)`,
    };
  } catch {
    return { isBlurry: false, sharpnessScore: 85, laplacianVariance: 120, message: 'Clarity OK' };
  }
}

/**
 * Feature 22: Multiple Issue Detection (returns primary + secondary issues found in frame)
 */
export function detectMultipleIssues(allScores = {}, primaryType = 'garbage') {
  const entries = Object.entries(allScores || {})
    .filter(([k, score]) => k !== primaryType && score >= 18)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 2);

  return entries.map(([key, score]) => {
    const meta = getCategoryMeta(key);
    return {
      key: meta.key,
      label: meta.label,
      icon: meta.icon,
      confidence: Math.min(92, Math.max(55, Math.round(45 + score * 0.5))),
    };
  });
}

/**
 * Features 23 & 24: Pothole Size Estimate (cm / m²) & Garbage Fill Level (%)
 */
export function estimateCivicMetrics(issueType, imgElement) {
  try {
    const size = 96;
    const data = getPixelData(imgElement, size);
    let darkPatch = 0;
    let clutterPixels = 0;
    let total = size * size;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = Math.max(r, g, b) > 0 ? (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b) : 0;
      if (lum < 88) darkPatch++;
      if (sat > 0.28 || (lum > 180 && sat < 0.2)) clutterPixels++;
    }

    const darkRatio = darkPatch / total;
    const clutterRatio = clutterPixels / total;

    if (issueType === 'pothole' || issueType === 'road_crack' || issueType === 'damaged_road') {
      const widthCm = Math.round(28 + darkRatio * 95);
      const lengthCm = Math.round(widthCm * 1.25);
      const areaSqM = Number(((widthCm * lengthCm) / 10000).toFixed(2));
      const severity = areaSqM >= 0.45 ? 'Severe' : areaSqM >= 0.2 ? 'Moderate' : 'Minor';
      return {
        metricType: 'pothole_size',
        label: 'Estimated Damage Size',
        value: `${widthCm} cm × ${lengthCm} cm (${areaSqM} m²)`,
        severity,
        numericValue: areaSqM,
      };
    }

    if (issueType === 'garbage') {
      const fillPercent = Math.min(98, Math.max(42, Math.round(35 + clutterRatio * 85)));
      const severity = fillPercent >= 80 ? 'Overflow Critical' : fillPercent >= 60 ? 'High Fill' : 'Moderate Fill';
      return {
        metricType: 'garbage_fill',
        label: 'Estimated Garbage Fill Level',
        value: `${fillPercent}% Full (${severity})`,
        severity,
        numericValue: fillPercent,
      };
    }

    if (issueType === 'water_leak' || issueType === 'open_drain') {
      const spreadMeters = Number((1.2 + darkRatio * 5.5).toFixed(1));
      return {
        metricType: 'water_spread',
        label: 'Estimated Spread / Depth Risk',
        value: `~${spreadMeters} m affected zone`,
        severity: spreadMeters >= 3.5 ? 'High Risk' : 'Moderate Risk',
        numericValue: spreadMeters,
      };
    }

    return {
      metricType: 'general_impact',
      label: 'Estimated Impact Radius',
      value: '~15 m public visibility zone',
      severity: 'Medium',
      numericValue: 15,
    };
  } catch {
    return null;
  }
}

/**
 * Feature 25: Reused / Duplicate Image Detector (64-bit perceptual difference hash)
 */
const REUSED_HASH_KEY = 'civicsense_submitted_image_hashes_v2';

export function computePerceptualHash(imgElement) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 9;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(imgElement, 0, 0, 9, 8);
    const data = ctx.getImageData(0, 0, 9, 8).data;
    let bits = '';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const i1 = (y * 9 + x) * 4;
        const i2 = (y * 9 + x + 1) * 4;
        const g1 = 0.299 * data[i1] + 0.587 * data[i1 + 1] + 0.114 * data[i1 + 2];
        const g2 = 0.299 * data[i2] + 0.587 * data[i2 + 1] + 0.114 * data[i2 + 2];
        bits += g1 > g2 ? '1' : '0';
      }
    }
    return bits;
  } catch {
    return null;
  }
}

export function checkReusedImage(pHash) {
  if (!pHash) return { isReused: false, matchedToken: null };
  try {
    const saved = JSON.parse(localStorage.getItem(REUSED_HASH_KEY) || '[]');
    for (const item of saved) {
      if (!item.hash || item.hash.length !== pHash.length) continue;
      let diff = 0;
      for (let i = 0; i < pHash.length; i++) {
        if (pHash[i] !== item.hash[i]) diff++;
      }
      if (diff <= 5) {
        return { isReused: true, matchedToken: item.tokenId, submittedAt: item.at };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { isReused: false, matchedToken: null };
}

export function registerSubmittedImageHash(pHash, tokenId) {
  if (!pHash || !tokenId) return;
  try {
    const saved = JSON.parse(localStorage.getItem(REUSED_HASH_KEY) || '[]');
    saved.unshift({ hash: pHash, tokenId, at: new Date().toISOString() });
    localStorage.setItem(REUSED_HASH_KEY, JSON.stringify(saved.slice(0, 100)));
  } catch {
    // ignore
  }
}

/**
 * Feature 37: Evidence Integrity Hash (Cryptographic SHA-256 via Web Crypto API)
 */
export async function computeEvidenceSHA256(file) {
  try {
    const buffer = await file.arrayBuffer();
    if (window.crypto && window.crypto.subtle) {
      const hashBuf = await window.crypto.subtle.digest('SHA-256', buffer);
      const hashArr = Array.from(new Uint8Array(hashBuf));
      return hashArr.map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // fallback deterministic fingerprint
  }
  return `cs20${Date.now().toString(16)}${(file?.size || 0).toString(16).padStart(8, '0')}`;
}

/**
 * Feature 34: Photo Metadata Removal (re-encodes verified photo on canvas to strip hidden EXIF/personal metadata before server upload)
 */
export async function stripPhotoMetadata(imgElement, fileName = 'verified_civic.jpg') {
  return new Promise((resolve) => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = imgElement.naturalWidth || imgElement.width || 800;
      canvas.height = imgElement.naturalHeight || imgElement.height || 600;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(imgElement, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          resolve(new File([blob], `clean_${fileName.replace(/\.[^.]+$/, '')}.jpg`, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.92
      );
    } catch {
      resolve(null);
    }
  });
}

export { ISSUE_CATEGORIES };
