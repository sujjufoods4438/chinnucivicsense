/**
 * Complete 7-language UI + conversational localization pack for CivicBot AI.
 * Supports: English (en), Telugu (te), Hindi (hi), Tamil (ta), Kannada (kn), Marathi (mr), Spanish (es).
 */

export const CHATBOT_UI_COPY = {
  en: {
    headerTitle: '🤖 CivicBot AI • Voice & Camera',
    liveVoiceSub: '🟢 Live Hands-Free Voice Conversation',
    geminiSub: '🟢 Gemini Live Voice & Chat',
    voicePhotoSub: '🎙️ Voice Chat • 📷 Real Photo AI',
    gpsReady: '📍 GPS Tracker Ready',
    gpsAcquiring: '🛰️ GPS: Acquiring live coordinates...',
    gpsNeedPerm: '⚠️ GPS: Location permission needed',
    gpsGet: '📍 Get GPS',
    gpsRefresh: '🔄 GPS',
    gpsTrack: '🛰️ Track',
    gpsLive: '🔴 Live',
    gpsMap: '🗺️ Map',
    gpsNotLocked: 'GPS not locked yet',
    cameraBtn: '📷 Camera',
    galleryBtn: '🖼️ Gallery',
    liveVoiceBtn: '📞 Live Voice',
    endVoiceBtn: '⏹️ End Voice',
    playVoice: '🔊 Play Voice',
    stopVoice: '⏹️ Stop',
    raiseTokenBtn: '🎫 Raise Civic Token Now (+25 pts)',
    tokenRaised: '✅ Token Raised',
    sendWhatsApp: '💬 Send Token to WhatsApp',
    thinking: 'CivicBot is thinking...',
    captureBtn: '📸 Capture Real-Time Photo',
    cancelBtn: 'Cancel',
    quickPrompts: [
      '📍 Track My GPS',
      'Hi, how are you today?',
      'Check my tokens & status',
      'Show IoT bin & drain alerts',
      'Tell me a joke 😄',
    ],
    gpsLockedTitle: '📍 Live GPS Locked!',
    gpsDeniedMsg:
      '⚠️ Could not read your device GPS yet. Please allow Location permission in your browser and tap 📍 Get GPS above.',
    langSwitched: (nativeName) =>
      `🌐 Language switched to ${nativeName}! You can now chat, speak, capture photos & track GPS in ${nativeName}.`,
    photoVerified: ({ source, icon, label, confidence, metricText, gpsText, hash }) =>
      `✅ Verified Real Civic Photo (${source})! Detected ${icon} ${label} (${confidence}% match)${metricText}${gpsText}. SHA-256: ${hash}… Tap below to raise your Token ID!`,
    tokenDone: ({ tokenId, label, address, lat, lon }) =>
      `🎫 Done! Token ${tokenId} raised for ${label} at 📍 ${address} (${lat}, ${lon}) (+25 Leaderboard points) and synced to your Dashboard & Community Feed!`,
    photoRejectedFake: (reason) =>
      `🚫 Rejected: ${reason}. Only real civic photos from 📷 Camera or 🖼️ Gallery are accepted.`,
    photoRejectedNonCivic: (reason) =>
      `🚫 Not a civic issue photo: ${reason} Please share a real photo of Garbage, Pothole, Water Leak, Streetlight, Open Drain, or Damaged Road!`,
  },
  te: {
    headerTitle: '🤖 సివిక్‌బాట్ AI • వాయిస్ & కెమెరా',
    liveVoiceSub: '🟢 లైవ్ వాయిస్ సంభాషణ',
    geminiSub: '🟢 జెమిని లైవ్ వాయిస్ & చాట్',
    voicePhotoSub: '🎙️ వాయిస్ చాట్ • 📷 నిజమైన ఫోటో AI',
    gpsReady: '📍 GPS ట్రాకర్ సిద్ధంగా ఉంది',
    gpsAcquiring: '🛰️ GPS: లైవ్ లోకేషన్ తీసుకుంటోంది...',
    gpsNeedPerm: '⚠️ GPS: లొకేషన్ అనుమతి అవసరం',
    gpsGet: '📍 GPS పొందండి',
    gpsRefresh: '🔄 GPS',
    gpsTrack: '🛰️ ట్రాక్',
    gpsLive: '🔴 లైవ్',
    gpsMap: '🗺️ మ్యాప్',
    gpsNotLocked: 'GPS ఇంకా లాక్ కాలేదు',
    cameraBtn: '📷 కెమెరా',
    galleryBtn: '🖼️ గ్యాలరీ',
    liveVoiceBtn: '📞 లైవ్ వాయిస్',
    endVoiceBtn: '⏹️ ఆపండి',
    playVoice: '🔊 వినండి',
    stopVoice: '⏹️ ఆపు',
    raiseTokenBtn: '🎫 సివిక్ టోకెన్ పొందండి (+25 పాయింట్లు)',
    tokenRaised: '✅ టోకెన్ జారీ చేయబడింది',
    sendWhatsApp: '💬 వాట్సాప్‌కి పంపండి',
    thinking: 'సివిక్‌బాట్ ఆలోచిస్తోంది...',
    captureBtn: '📸 లైవ్ ఫోటో తీయండి',
    cancelBtn: 'రద్దు',
    quickPrompts: [
      '📍 నా GPS లోకేషన్',
      'నమస్కారం, ఎలా ఉన్నారు?',
      'నా టోకెన్ల స్థితి చూడండి',
      'IoT బిన్ & డ్రెయిన్ అలర్ట్‌లు',
      'ఒక జోక్ చెప్పండి 😄',
    ],
    gpsLockedTitle: '📍 లైవ్ GPS లాక్ చేయబడింది!',
    gpsDeniedMsg:
      '⚠️ మీ డివైస్ GPS అందలేదు. దయచేసి బ్రౌజర్‌లో లొకేషన్ అనుమతి ఇచ్చి 📍 GPS బటన్ నొక్కండి.',
    langSwitched: (nativeName) =>
      `🌐 భాష ${nativeName}కి మార్చబడింది! ఇప్పుడు మీరు ${nativeName}లో చాట్ చేయవచ్చు, మాట్లాడవచ్చు & GPS ట్రాక్ చేయవచ్చు.`,
    photoVerified: ({ source, icon, label, confidence, metricText, gpsText, hash }) =>
      `✅ నిజమైన సివిక్ ఫోటో నిర్ధారించబడింది (${source})! గుర్తించినది: ${icon} ${label} (${confidence}%)${metricText}${gpsText}. SHA-256: ${hash}… టోకెన్ కోసం క్రింద నొక్కండి!`,
    tokenDone: ({ tokenId, label, address, lat, lon }) =>
      `🎫 పూర్తయింది! ${label} కోసం టోకెన్ ${tokenId} జారీ చేయబడింది — 📍 ${address} (${lat}, ${lon}) (+25 లీడర్‌బోర్డ్ పాయింట్లు)!`,
    photoRejectedFake: (reason) =>
      `🚫 తిరస్కరించబడింది: ${reason}. 📷 కెమెరా లేదా 🖼️ గ్యాలరీ నుండి నిజమైన సివిక్ ఫోటో మాత్రమే పంపండి.`,
    photoRejectedNonCivic: (reason) =>
      `🚫 ఇది సివిక్ సమస్య ఫోటో కాదు: ${reason} చెత్త, గుంతలు, నీటి లీకేజీ, వీధి దీపం లేదా డ్రైనేజీ ఫోటో పంపండి.`,
  },
  hi: {
    headerTitle: '🤖 सिविकबॉट AI • वॉइस और कैमरा',
    liveVoiceSub: '🟢 लाइव वॉइस बातचीत चालू',
    geminiSub: '🟢 जेमिनी लाइव वॉइस व चैट',
    voicePhotoSub: '🎙️ वॉइस चैट • 📷 असली फ़ोटो AI',
    gpsReady: '📍 GPS ट्रैकर तैयार',
    gpsAcquiring: '🛰️ GPS: लाइव लोकेशन ली जा रही है...',
    gpsNeedPerm: '⚠️ GPS: लोकेशन अनुमति आवश्यक',
    gpsGet: '📍 GPS लें',
    gpsRefresh: '🔄 GPS',
    gpsTrack: '🛰️ ट्रैक',
    gpsLive: '🔴 लाइव',
    gpsMap: '🗺️ मैप',
    gpsNotLocked: 'GPS अभी लॉक नहीं है',
    cameraBtn: '📷 कैमरा',
    galleryBtn: '🖼️ गैलरी',
    liveVoiceBtn: '📞 लाइव वॉइस',
    endVoiceBtn: '⏹️ वॉइस बंद',
    playVoice: '🔊 सुनें',
    stopVoice: '⏹️ रोकें',
    raiseTokenBtn: '🎫 अभी सिविक टोकन बनाएं (+25 अंक)',
    tokenRaised: '✅ टोकन जारी',
    sendWhatsApp: '💬 व्हाट्सएप पर भेजें',
    thinking: 'सिविकबॉट सोच रहा है...',
    captureBtn: '📸 लाइव फ़ोटो लें',
    cancelBtn: 'रद्द करें',
    quickPrompts: [
      '📍 मेरा GPS ट्रैक करें',
      'नमस्ते, आप कैसे हैं?',
      'मेरे टोकन व स्टेटस देखें',
      'IoT बिन व ड्रेन अलर्ट दिखाएं',
      'एक मज़ेदार चुटकुला सुनाओ 😄',
    ],
    gpsLockedTitle: '📍 लाइव GPS लॉक हो गया!',
    gpsDeniedMsg:
      '⚠️ डिवाइस GPS नहीं मिल सका। कृपया ब्राउज़र में लोकेशन अनुमति दें और ऊपर 📍 GPS बटन दबाएं।',
    langSwitched: (nativeName) =>
      `🌐 भाषा ${nativeName} में बदल गई है! अब आप ${nativeName} में चैट, वॉइस बात और GPS ट्रैक कर सकते हैं।`,
    photoVerified: ({ source, icon, label, confidence, metricText, gpsText, hash }) =>
      `✅ असली सिविक फ़ोटो सत्यापित (${source})! पहचाना गया: ${icon} ${label} (${confidence}%)${metricText}${gpsText}. SHA-256: ${hash}… टोकन के लिए नीचे दबाएं!`,
    tokenDone: ({ tokenId, label, address, lat, lon }) =>
      `🎫 हो गया! ${label} के लिए टोकन ${tokenId} जारी — 📍 ${address} (${lat}, ${lon}) (+25 लीडरबोर्ड अंक)!`,
    photoRejectedFake: (reason) =>
      `🚫 अस्वीकृत: ${reason}. कृपया 📷 कैमरा या 🖼️ गैलरी से केवल असली सिविक फ़ोटो भेजें।`,
    photoRejectedNonCivic: (reason) =>
      `🚫 यह सिविक समस्या की फ़ोटो नहीं है: ${reason} कृपया कचरा, गड्ढा, पानी रिसाव, स्ट्रीटलाइट या खुली नाली की फ़ोटो भेजें।`,
  },
  ta: {
    headerTitle: '🤖 சிவிக்பாட் AI • குரல் & கேமரா',
    liveVoiceSub: '🟢 நேரடி குரல் உரையாடல்',
    geminiSub: '🟢 ஜெமினி நேரடி குரல் & அரட்டை',
    voicePhotoSub: '🎙️ குரல் அரட்டை • 📷 உண்மை புகைப்பட AI',
    gpsReady: '📍 GPS டிராக்கர் தயார்',
    gpsAcquiring: '🛰️ GPS: நேரடி இருப்பிடம் பெறுகிறது...',
    gpsNeedPerm: '⚠️ GPS: இருப்பிட அனுமதி தேவை',
    gpsGet: '📍 GPS பெறு',
    gpsRefresh: '🔄 GPS',
    gpsTrack: '🛰️ டிராக்',
    gpsLive: '🔴 லைவ்',
    gpsMap: '🗺️ வரைபடம்',
    gpsNotLocked: 'GPS இன்னும் பூட்டப்படவில்லை',
    cameraBtn: '📷 கேமரா',
    galleryBtn: '🖼️ கேலரி',
    liveVoiceBtn: '📞 நேரடி குரல்',
    endVoiceBtn: '⏹️ நிறுத்து',
    playVoice: '🔊 கேள்',
    stopVoice: '⏹️ நிறுத்து',
    raiseTokenBtn: '🎫 உடனே டோக்கன் பெறவும் (+25 புள்ளிகள்)',
    tokenRaised: '✅ டோக்கன் வழங்கப்பட்டது',
    sendWhatsApp: '💬 வாட்ஸ்அப்பில் அனுப்பு',
    thinking: 'சிவிக்பாட் சிந்திக்கிறது...',
    captureBtn: '📸 நேரடி புகைப்படம் எடு',
    cancelBtn: 'ரத்து',
    quickPrompts: [
      '📍 என் GPS இருப்பிடம்',
      'வணக்கம், எப்படி இருக்கிறீர்கள்?',
      'என் டோக்கன் நிலை பார்',
      'IoT குப்பை & வடிகால் எச்சரிக்கை',
      'ஒரு நகைச்சுவை சொல்லுங்கள் 😄',
    ],
    gpsLockedTitle: '📍 நேரடி GPS உறுதி செய்யப்பட்டது!',
    gpsDeniedMsg:
      '⚠️ உங்கள் சாதன GPS கிடைக்கவில்லை. உலாவியில் இருப்பிட அனுமதியை வழங்கி 📍 GPS பொத்தானை அழுத்தவும்.',
    langSwitched: (nativeName) =>
      `🌐 மொழி ${nativeName}-க்கு மாற்றப்பட்டது! இப்போது ${nativeName}-இல் அரட்டை, குரல் & GPS பயன்படுத்தலாம்.`,
    photoVerified: ({ source, icon, label, confidence, metricText, gpsText, hash }) =>
      `✅ உண்மையான குடிமை புகைப்படம் உறுதி (${source})! கண்டறியப்பட்டது: ${icon} ${label} (${confidence}%)${metricText}${gpsText}. SHA-256: ${hash}… கீழே தட்டவும்!`,
    tokenDone: ({ tokenId, label, address, lat, lon }) =>
      `🎫 முடிந்தது! ${label}-க்காக டோக்கன் ${tokenId} உருவாக்கப்பட்டது — 📍 ${address} (${lat}, ${lon}) (+25 புள்ளிகள்)!`,
    photoRejectedFake: (reason) =>
      `🚫 நிராகரிக்கப்பட்டது: ${reason}. 📷 கேமரா அல்லது 🖼️ கேலரியில் இருந்து உண்மையான புகைப்படத்தை மட்டும் அனுப்பவும்.`,
    photoRejectedNonCivic: (reason) =>
      `🚫 இது குடிமை பிரச்சனை படம் அல்ல: ${reason} குப்பை, பள்ளம், நீர் கசிவு அல்லது தெருவிளக்கு படம் அனுப்பவும்.`,
  },
  kn: {
    headerTitle: '🤖 ಸಿವಿಕ್‌ಬಾಟ್ AI • ಧ್ವನಿ & ಕ್ಯಾಮೆರಾ',
    liveVoiceSub: '🟢 ಲೈವ್ ಧ್ವನಿ ಸಂಭಾಷಣೆ ಸಕ್ರಿಯ',
    geminiSub: '🟢 ಜೆಮಿನಿ ಲೈವ್ ಧ್ವನಿ & ಚಾಟ್',
    voicePhotoSub: '🎙️ ಧ್ವನಿ ಚಾಟ್ • 📷 ನೈಜ ಫೋಟೋ AI',
    gpsReady: '📍 GPS ಟ್ರ್ಯಾಕರ್ ಸಿದ್ಧ',
    gpsAcquiring: '🛰️ GPS: ಲೈವ್ ಸ್ಥಳ ಪಡೆಯುತ್ತಿದೆ...',
    gpsNeedPerm: '⚠️ GPS: ಸ್ಥಳ ಅನುಮತಿ ಅಗತ್ಯವಿದೆ',
    gpsGet: '📍 GPS ಪಡೆಯಿರಿ',
    gpsRefresh: '🔄 GPS',
    gpsTrack: '🛰️ ಟ್ರ್ಯಾಕ್',
    gpsLive: '🔴 ಲೈವ್',
    gpsMap: '🗺️ ನಕ್ಷೆ',
    gpsNotLocked: 'GPS ಇನ್ನೂ ಲಾಕ್ ಆಗಿಲ್ಲ',
    cameraBtn: '📷 ಕ್ಯಾಮೆರಾ',
    galleryBtn: '🖼️ ಗ್ಯಾಲರಿ',
    liveVoiceBtn: '📞 ಲೈವ್ ಧ್ವನಿ',
    endVoiceBtn: '⏹️ ನಿಲ್ಲಿಸಿ',
    playVoice: '🔊 ಕೇಳಿ',
    stopVoice: '⏹️ ನಿಲ್ಲಿಸಿ',
    raiseTokenBtn: '🎫 ಈಗಲೇ ಟೋಕನ್ ಪಡೆಯಿರಿ (+25 ಅಂಕ)',
    tokenRaised: '✅ ಟೋಕನ್ ರಚಿಸಲಾಗಿದೆ',
    sendWhatsApp: '💬 ವಾಟ್ಸಾಪ್‌ಗೆ ಕಳುಹಿಸಿ',
    thinking: 'ಸಿವಿಕ್‌ಬಾಟ್ ಯೋಚಿಸುತ್ತಿದೆ...',
    captureBtn: '📸 ಲೈವ್ ಫೋಟೋ ತೆಗೆಯಿರಿ',
    cancelBtn: 'ರದ್ದು',
    quickPrompts: [
      '📍 ನನ್ನ GPS ಟ್ರ್ಯಾಕ್ ಮಾಡಿ',
      'ನಮಸ್ಕಾರ, ಹೇಗಿದ್ದೀರಿ?',
      'ನನ್ನ ಟೋಕನ್ ಸ್ಥಿತಿ ನೋಡಿ',
      'IoT ಬಿನ್ & ಚರಂಡಿ ಎಚ್ಚರಿಕೆಗಳು',
      'ಒಂದು ಜೋಕ್ ಹೇಳಿ 😄',
    ],
    gpsLockedTitle: '📍 ಲೈವ್ GPS ಲಾಕ್ ಆಗಿದೆ!',
    gpsDeniedMsg:
      '⚠️ ನಿಮ್ಮ ಸಾಧನದ GPS ಪಡೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಸ್ಥಳ ಅನುಮತಿ ನೀಡಿ 📍 GPS ಒತ್ತಿರಿ.',
    langSwitched: (nativeName) =>
      `🌐 ಭಾಷೆಯನ್ನು ${nativeName} ಗೆ ಬದಲಾಯಿಸಲಾಗಿದೆ! ಈಗ ನೀವು ${nativeName} ನಲ್ಲಿ ಚಾಟ್, ಧ್ವನಿ ಮತ್ತು GPS ಬಳಸಬಹುದು.`,
    photoVerified: ({ source, icon, label, confidence, metricText, gpsText, hash }) =>
      `✅ ನೈಜ ನಾಗರಿಕ ಫೋಟೋ ದೃಢೀಕರಿಸಲಾಗಿದೆ (${source})! ಪತ್ತೆಯಾಗಿದೆ: ${icon} ${label} (${confidence}%)${metricText}${gpsText}. SHA-256: ${hash}… ಕೆಳಗೆ ಒತ್ತಿರಿ!`,
    tokenDone: ({ tokenId, label, address, lat, lon }) =>
      `🎫 ಪೂರ್ಣಗೊಂಡಿದೆ! ${label} ಗಾಗಿ ಟೋಕನ್ ${tokenId} ರಚಿಸಲಾಗಿದೆ — 📍 ${address} (${lat}, ${lon}) (+25 ಅಂಕಗಳು)!`,
    photoRejectedFake: (reason) =>
      `🚫 ತಿರಸ್ಕರಿಸಲಾಗಿದೆ: ${reason}. ದಯವಿಟ್ಟು 📷 ಕ್ಯಾಮೆರಾ ಅಥವಾ 🖼️ ಗ್ಯಾಲರಿಯಿಂದ ನೈಜ ಫೋಟೋ ಕಳುಹಿಸಿ.`,
    photoRejectedNonCivic: (reason) =>
      `🚫 ಇದು ನಾಗರಿಕ ಸಮಸ್ಯೆಯ ಫೋಟೋ ಅಲ್ಲ: ${reason} ಕಸ, ಗುಂಡಿ, ನೀರಿನ ಸೋರಿಕೆ ಅಥವಾ ಬೀದಿ ದೀಪದ ಫೋಟೋ ಕಳುಹಿಸಿ.`,
  },
  mr: {
    headerTitle: '🤖 सिविकबॉट AI • व्हॉइस आणि कॅमेरा',
    liveVoiceSub: '🟢 थेट व्हॉइस संभाषण सुरू',
    geminiSub: '🟢 जेमिनी थेट व्हॉइस व चॅट',
    voicePhotoSub: '🎙️ व्हॉइस चॅट • 📷 खरे फोटो AI',
    gpsReady: '📍 GPS ट्रॅकर तयार',
    gpsAcquiring: '🛰️ GPS: थेट लोकेशन घेत आहे...',
    gpsNeedPerm: '⚠️ GPS: लोकेशन परवानगी आवश्यक',
    gpsGet: '📍 GPS घ्या',
    gpsRefresh: '🔄 GPS',
    gpsTrack: '🛰️ ट्रॅक',
    gpsLive: '🔴 थेट',
    gpsMap: '🗺️ नकाशा',
    gpsNotLocked: 'GPS अद्याप लॉक नाही',
    cameraBtn: '📷 कॅमेरा',
    galleryBtn: '🖼️ गॅलरी',
    liveVoiceBtn: '📞 थेट व्हॉइस',
    endVoiceBtn: '⏹️ बंद करा',
    playVoice: '🔊 ऐका',
    stopVoice: '⏹️ थांबा',
    raiseTokenBtn: '🎫 आत्ताच टोकन मिळवा (+25 गुण)',
    tokenRaised: '✅ टोकन तयार',
    sendWhatsApp: '💬 व्हॉट्सअॅपवर पाठवा',
    thinking: 'सिविकबॉट विचार करत आहे...',
    captureBtn: '📸 थेट फोटो काढा',
    cancelBtn: 'रद्द करा',
    quickPrompts: [
      '📍 माझे GPS ट्रॅक करा',
      'नमस्कार, कसे आहात?',
      'माझ्या टोकनची स्थिती पहा',
      'IoT बिन व गटार अलर्ट दाखवा',
      'एक विनोद सांगा 😄',
    ],
    gpsLockedTitle: '📍 थेट GPS लॉक झाले!',
    gpsDeniedMsg:
      '⚠️ डिव्हाइस GPS मिळू शकले नाही. कृपया ब्राउझरमध्ये लोकेशन परवानगी द्या आणि 📍 GPS दाबा.',
    langSwitched: (nativeName) =>
      `🌐 भाषा ${nativeName} मध्ये बदलली आहे! आता तुम्ही ${nativeName} मध्ये चॅट, व्हॉइस आणि GPS वापरू शकता.`,
    photoVerified: ({ source, icon, label, confidence, metricText, gpsText, hash }) =>
      `✅ खरा नागरी फोटो तपासला (${source})! ओळख: ${icon} ${label} (${confidence}%)${metricText}${gpsText}. SHA-256: ${hash}… खाली टॅप करा!`,
    tokenDone: ({ tokenId, label, address, lat, lon }) =>
      `🎫 पूर्ण! ${label} साठी टोकन ${tokenId} तयार झाले — 📍 ${address} (${lat}, ${lon}) (+25 गुण)!`,
    photoRejectedFake: (reason) =>
      `🚫 नाकारले: ${reason}. कृपया 📷 कॅमेरा किंवा 🖼️ गॅलरीतून खरा फोटो पाठवा.`,
    photoRejectedNonCivic: (reason) =>
      `🚫 हा नागरी समस्येचा फोटो नाही: ${reason} कचरा, खड्डा, पाणी गळती किंवा पथदिव्याचा फोटो पाठवा.`,
  },
  es: {
    headerTitle: '🤖 CivicBot AI • Voz y Cámara',
    liveVoiceSub: '🟢 Conversación de Voz Activa',
    geminiSub: '🟢 Gemini Voz y Chat en Vivo',
    voicePhotoSub: '🎙️ Chat de Voz • 📷 Foto Real AI',
    gpsReady: '📍 Rastreador GPS Listo',
    gpsAcquiring: '🛰️ GPS: Obteniendo coordenadas...',
    gpsNeedPerm: '⚠️ GPS: Se requiere permiso de ubicación',
    gpsGet: '📍 Obtener GPS',
    gpsRefresh: '🔄 GPS',
    gpsTrack: '🛰️ Seguir',
    gpsLive: '🔴 En Vivo',
    gpsMap: '🗺️ Mapa',
    gpsNotLocked: 'GPS aún sin fijar',
    cameraBtn: '📷 Cámara',
    galleryBtn: '🖼️ Galería',
    liveVoiceBtn: '📞 Voz en Vivo',
    endVoiceBtn: '⏹️ Terminar',
    playVoice: '🔊 Escuchar',
    stopVoice: '⏹️ Detener',
    raiseTokenBtn: '🎫 Generar Token Cívico (+25 pts)',
    tokenRaised: '✅ Token Generado',
    sendWhatsApp: '💬 Enviar por WhatsApp',
    thinking: 'CivicBot está pensando...',
    captureBtn: '📸 Capturar Foto en Vivo',
    cancelBtn: 'Cancelar',
    quickPrompts: [
      '📍 Rastrear mi GPS',
      'Hola, ¿cómo estás?',
      'Ver mis tokens y estado',
      'Alertas de sensores IoT',
      'Cuéntame un chiste 😄',
    ],
    gpsLockedTitle: '📍 ¡GPS en Vivo Fijado!',
    gpsDeniedMsg:
      '⚠️ No se pudo leer el GPS. Permite el acceso a Ubicación en tu navegador y toca 📍 Obtener GPS arriba.',
    langSwitched: (nativeName) =>
      `🌐 ¡Idioma cambiado a ${nativeName}! Ahora puedes chatear, hablar, enviar fotos y usar GPS en ${nativeName}.`,
    photoVerified: ({ source, icon, label, confidence, metricText, gpsText, hash }) =>
      `✅ ¡Foto Cívica Real Verificada (${source})! Detectado: ${icon} ${label} (${confidence}%)${metricText}${gpsText}. SHA-256: ${hash}… ¡Toca abajo para generar tu Token!`,
    tokenDone: ({ tokenId, label, address, lat, lon }) =>
      `🎫 ¡Listo! Token ${tokenId} generado para ${label} en 📍 ${address} (${lat}, ${lon}) (+25 puntos)!`,
    photoRejectedFake: (reason) =>
      `🚫 Rechazada: ${reason}. Solo se aceptan fotos reales desde 📷 Cámara o 🖼️ Galería.`,
    photoRejectedNonCivic: (reason) =>
      `🚫 No es una foto cívica: ${reason} Envía una foto real de basura, bache, fuga de agua o farola.`,
  },
};

export function getChatbotCopy(langCode = 'en') {
  const short = String(langCode || 'en').split('-')[0].toLowerCase();
  return CHATBOT_UI_COPY[short] || CHATBOT_UI_COPY.en;
}
