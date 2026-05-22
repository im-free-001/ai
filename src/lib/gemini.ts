import { GoogleGenAI, Modality, Type, HarmCategory, HarmBlockThreshold } from "@google/genai";

const SAFETY_SETTINGS = [];

function getAI(apiKey?: string) {
  const key = (apiKey && apiKey.trim()) || process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("Gemini API key is required. Please check your settings.");
  }
  return new GoogleGenAI({ apiKey: key });
}

export const SUPPORTED_LANGUAGES = [
  "Thai", "Burmese", "English", "Spanish", "French", "German", "Chinese", "Japanese", 
  "Korean", "Portuguese", "Russian", "Italian", "Arabic", "Hindi"
];

async function callWithRetry<T>(fn: () => Promise<T>, retries = 3, delay = 1000): Promise<T> {
  try {
    return await fn();
  } catch (error: any) {
    const errorMsg = error.message || "";
    // If it's a 403, it's usually terminal for this key/model combination
    if (errorMsg.includes('403') || errorMsg.includes('PERMISSION_DENIED')) {
      throw error;
    }
    
    if (retries > 0 && (errorMsg.includes('500') || errorMsg.includes('429') || error.status === 'INTERNAL' || error.status === 'RESOURCE_EXHAUSTED')) {
      await new Promise(resolve => setTimeout(resolve, delay));
      return callWithRetry(fn, retries - 1, delay * 2);
    }
    throw error;
  }
}

export async function transcribeAndTranslateVideo(
  videoBase64: string, 
  mimeType: string, 
  targetLanguages: string[],
  apiKey?: string,
  modelOverride?: string
) {
  const ai = getAI(apiKey);
  const model = modelOverride || "gemini-1.5-flash";
  
  const prompt = `Transcribe this video and provide the transcript translated into the following languages: ${targetLanguages.join(", ")}. 
  Additionally, for EACH language (including the original), generate:
  1. A viral Title
  2. A viral Description
  3. A viral Thumbnail text (short, catchy)
  
  Format your response as a JSON object where the keys are the languages and the values are objects containing:
  {
    "transcript": "...",
    "viralTitle": "...",
    "viralDescription": "...",
    "thumbnailTitle": "..."
  }
  Include "original" as a key for the original transcription and metadata.`;

  const videoPart = {
    inlineData: {
      data: videoBase64,
      mimeType: mimeType,
    },
  };

  const textPart = {
    text: prompt,
  };

  const response = await callWithRetry(() => ai.models.generateContent({
    model: model,
    contents: { parts: [videoPart, textPart] },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: targetLanguages.reduce((acc, lang) => {
          acc[lang] = { 
            type: Type.OBJECT,
            properties: {
              transcript: { type: Type.STRING },
              viralTitle: { type: Type.STRING },
              viralDescription: { type: Type.STRING },
              thumbnailTitle: { type: Type.STRING }
            },
            required: ["transcript", "viralTitle", "viralDescription", "thumbnailTitle"]
          };
          return acc;
        }, { 
          original: { 
            type: Type.OBJECT,
            properties: {
              transcript: { type: Type.STRING },
              viralTitle: { type: Type.STRING },
              viralDescription: { type: Type.STRING },
              thumbnailTitle: { type: Type.STRING }
            },
            required: ["transcript", "viralTitle", "viralDescription", "thumbnailTitle"]
          } 
        } as any),
        required: ["original", ...targetLanguages]
      }
    }
  }));

  return JSON.parse(response.text);
}

export async function generateSrt(
  videoBase64: string | null, 
  mimeType: string, 
  targetLanguage: string,
  apiKey?: string,
  modelOverride?: string
) {
  const ai = getAI(apiKey);
  const model = modelOverride || "gemini-1.5-flash";
  
  const prompt = videoBase64 
    ? `Transcribe this video and generate subtitles in SRT format in ${targetLanguage}.`
    : `Generate sample subtitles in SRT format in ${targetLanguage} for a video about translating content.`;
  
  const finalPrompt = `${prompt} Ensure each subtitle block has indices, timestamps in the format 00:00:00,000 --> 00:00:00,000, and the text. Respond ONLY with the raw SRT content text.`;

  const parts: any[] = [];
  
  if (videoBase64) {
    parts.push({
      inlineData: {
        data: videoBase64,
        mimeType: mimeType,
      },
    });
  }

  parts.push({
    text: finalPrompt,
  });

  const response = await callWithRetry(() => ai.models.generateContent({
    model: model,
    contents: { parts: parts },
  }));

  return response.text;
}

export async function generateAdScript(
  videoBase64: string,
  mimeType: string,
  targetLanguage: string,
  apiKey?: string,
  modelOverride?: string
) {
  const ai = getAI(apiKey);
  const model = modelOverride || "gemini-1.5-flash";

  const prompt = `You are a viral marketing expert. Analyze this video and generate a powerful, cohesive sales voice-over script in ${targetLanguage}.
  The script must follow these 5 viral criteria:
  1. The 3-Second Hook: Capture attention instantly.
  2. Conversational Tone: Speak naturally and enthusiastically.
  3. Pacing and Clarity: Concise and easy to digest.
  4. Emphasize Value: Focus on benefits over technical specs.
  5. Clear Call to Action (CTA): Specific instruction like "Tap the yellow basket to buy now!".

  Respond ONLY with the final voice-over script. Do not include section headers (like [HOOK] or [BODY]), do not include labels, and do not include any other conversational filler. The output must be ready to record immediately.
  
  Provide the result in ${targetLanguage}.`;

  const videoPart = {
    inlineData: {
      data: videoBase64,
      mimeType: mimeType,
    },
  };

  const textPart = {
    text: prompt,
  };

  const response = await callWithRetry(() => ai.models.generateContent({
    model: model,
    contents: { parts: [videoPart, textPart] },
  }));

  return response.text;
}

export async function translateText(text: string, targetLanguages: string[], apiKey?: string, modelOverride?: string) {
  const ai = getAI(apiKey);
  const model = modelOverride || "gemini-1.5-flash";
  
  const prompt = `Translate the following text into these languages: ${targetLanguages.join(", ")}. 
  Additionally, for EACH language (including the original), generate:
  1. A viral Title based on the text
  2. A viral Description based on the text
  3. A viral Thumbnail text (short, catchy) based on the text
  
  Format your response as a JSON object where the keys are the languages and the values are objects containing:
  {
    "transcript": "...", (this is the translated text)
    "viralTitle": "...",
    "viralDescription": "...",
    "thumbnailTitle": "..."
  }
  Include "original" as a key for the original text and its generated metadata.
  
  TEXT:
  ${text}`;

  const response = await callWithRetry(() => ai.models.generateContent({
    model: model,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: targetLanguages.reduce((acc, lang) => {
          acc[lang] = { 
            type: Type.OBJECT,
            properties: {
              transcript: { type: Type.STRING },
              viralTitle: { type: Type.STRING },
              viralDescription: { type: Type.STRING },
              thumbnailTitle: { type: Type.STRING }
            },
            required: ["transcript", "viralTitle", "viralDescription", "thumbnailTitle"]
          };
          return acc;
        }, { 
          original: { 
            type: Type.OBJECT,
            properties: {
              transcript: { type: Type.STRING },
              viralTitle: { type: Type.STRING },
              viralDescription: { type: Type.STRING },
              thumbnailTitle: { type: Type.STRING }
            },
            required: ["transcript", "viralTitle", "viralDescription", "thumbnailTitle"]
          } 
        } as any),
        required: ["original", ...targetLanguages]
      }
    }
  }));

  return JSON.parse(response.text);
}

export async function generateSpeech(
  text: string, 
  voiceName: 
    | 'Achernar' | 'Achird' | 'Algenib' | 'Algieba' | 'Alnilam' | 'Aoede' | 'Autonoe' 
    | 'Callirrhoe' | 'Charon' | 'Despina' | 'Enceladus' | 'Erinome' | 'Fenrir' 
    | 'Gacrux' | 'Iapetus' | 'Kore' | 'Laomedeia' | 'Leda' | 'Orus' | 'Puck' 
    | 'Pulcherrima' | 'Rasalgethi' | 'Sadachbia' | 'Sadaltager' | 'Schedar' 
    | 'Sulafat' | 'Umbriel' | 'Vindemiatrix' | 'Zephyr' | 'Zubenelgenubi' = 'Kore', 
  apiKey?: string,
  instructions?: string
) {
  const ai = getAI(apiKey);
  const prompt = instructions 
    ? `Instructions for the voice: ${instructions}\n\nActually say clearly: ${text}`
    : `Say clearly: ${text}`;

  const response = await callWithRetry(() => ai.models.generateContent({
    model: "gemini-3.1-flash-tts-preview",
    contents: [{ parts: [{ text: prompt }] }],
    config: {
      safetySettings: SAFETY_SETTINGS,
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: voiceName },
        },
      },
    },
  }));

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error("Failed to generate audio");
  }

  return base64Audio;
}

export function pcmToWav(pcmBase64: string, sampleRate: number = 24000): Blob {
  const binaryString = atob(pcmBase64);
  const pcmData = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    pcmData[i] = binaryString.charCodeAt(i);
  }

  const numChannels = 1;
  const bitsPerSample = 16;
  const header = new ArrayBuffer(44);
  const view = new DataView(header);

  // RIFF identifier
  writeString(view, 0, 'RIFF');
  // file length
  view.setUint32(4, 36 + pcmData.length, true);
  // RIFF type
  writeString(view, 8, 'WAVE');
  // format chunk identifier
  writeString(view, 12, 'fmt ');
  // format chunk length
  view.setUint32(16, 16, true);
  // sample format (raw)
  view.setUint16(20, 1, true);
  // channel count
  view.setUint16(22, numChannels, true);
  // sample rate
  view.setUint32(24, sampleRate, true);
  // byte rate (sample rate * block align)
  view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
  // block align (channel count * bytes per sample)
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  // bits per sample
  view.setUint16(34, bitsPerSample, true);
  // data chunk identifier
  writeString(view, 36, 'data');
  // data chunk length
  view.setUint32(40, pcmData.length, true);

  const wavData = new Uint8Array(header.byteLength + pcmData.length);
  wavData.set(new Uint8Array(header), 0);
  wavData.set(pcmData, header.byteLength);

  return new Blob([wavData], { type: 'audio/wav' });
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}
