/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, ChangeEvent, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Video, 
  Type, 
  Volume2, 
  Copy, 
  Check, 
  Upload, 
  Link as LinkIcon, 
  Languages, 
  Play, 
  Pause,
  ArrowRight,
  Download,
  Loader2,
  Trash2,
  FileText,
  Megaphone,
  Sparkles,
  Settings,
  Lock,
  Key
} from 'lucide-react';
import { 
  transcribeAndTranslateVideo, 
  generateSpeech, 
  SUPPORTED_LANGUAGES,
  translateText,
  pcmToWav,
  generateSrt,
  generateAdScript
} from './lib/gemini';

type Feature = 'transcribe' | 'tts' | 'srt' | 'ads';

export default function App() {
  const [activeFeature, setActiveFeature] = useState<Feature>('transcribe');
  
  // API Settings State
  const [apiConfig, setApiConfig] = useState({
    type: 'default' as 'default' | 'custom',
    password: '',
    customKey: '',
    isAuthorized: false,
    activeKey: '',
    rememberMe: false,
    selectedModel: 'gemini-1.5-flash'
  });
  const [showSettings, setShowSettings] = useState(false);

  // Persistence Logic: Load on mount
  useEffect(() => {
    const savedConfig = localStorage.getItem('api_config');
    if (savedConfig) {
      try {
        const parsed = JSON.parse(savedConfig);
        if (parsed.rememberMe) {
          setApiConfig({
            type: parsed.type || 'default',
            password: parsed.password || '',
            customKey: parsed.customKey || '',
            isAuthorized: parsed.isAuthorized || false,
            activeKey: '',
            rememberMe: true,
            selectedModel: parsed.selectedModel || 'gemini-1.5-flash'
          });
        }
      } catch (e) {
        console.error("Failed to load saved API config", e);
      }
    }
  }, []);

  // Persistence Logic: Save on change
  useEffect(() => {
    if (apiConfig.rememberMe && (apiConfig.password || apiConfig.customKey)) {
      const configToSave = {
        type: apiConfig.type,
        password: apiConfig.password,
        customKey: apiConfig.customKey,
        isAuthorized: apiConfig.isAuthorized,
        rememberMe: true,
        selectedModel: apiConfig.selectedModel
      };
      localStorage.setItem('api_config', JSON.stringify(configToSave));
    } else if (!apiConfig.rememberMe) {
      localStorage.removeItem('api_config');
    }
  }, [apiConfig.type, apiConfig.password, apiConfig.customKey, apiConfig.isAuthorized, apiConfig.rememberMe]);

  const clearSavedConfig = () => {
    localStorage.removeItem('api_config');
    setApiConfig({
      type: 'default',
      password: '',
      customKey: '',
      isAuthorized: false,
      activeKey: '',
      rememberMe: false,
      selectedModel: 'gemini-1.5-flash'
    });
    alert("Saved API configuration cleared.");
  };

  // Transcribe State
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [directText, setDirectText] = useState('');
  const [selectedLangs, setSelectedLangs] = useState<string[]>(['Spanish', 'French']);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcripts, setTranscripts] = useState<Record<string, any> | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [processingStatus, setProcessingStatus] = useState({ title: 'Synthesizing Data...', sub: 'Extracting neural transcription' });
  const [youtubeFallback, setYoutubeFallback] = useState<boolean>(false);

  // TTS State
  const [ttsText, setTtsText] = useState('');
  const [voiceInstructions, setVoiceInstructions] = useState('');
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPreviewingVoice, setIsPreviewingVoice] = useState<string | null>(null);
  const [voice, setVoice] = useState<
    | 'Achernar' | 'Achird' | 'Algenib' | 'Algieba' | 'Alnilam' | 'Aoede' | 'Autonoe' 
    | 'Callirrhoe' | 'Charon' | 'Despina' | 'Enceladus' | 'Erinome' | 'Fenrir' 
    | 'Gacrux' | 'Iapetus' | 'Kore' | 'Laomedeia' | 'Leda' | 'Orus' | 'Puck' 
    | 'Pulcherrima' | 'Rasalgethi' | 'Sadachbia' | 'Sadaltager' | 'Schedar' 
    | 'Sulafat' | 'Umbriel' | 'Vindemiatrix' | 'Zephyr' | 'Zubenelgenubi'
  >('Kore');

  // SRT State
  const [srtVideoFile, setSrtVideoFile] = useState<File | null>(null);
  const [srtVideoUrl, setSrtVideoUrl] = useState<string | null>(null);
  const [srtLang, setSrtLang] = useState('English');
  const [isProcessingSrt, setIsProcessingSrt] = useState(false);
  const [srtResult, setSrtResult] = useState<string | null>(null);

  // Ads State
  const [adVideoFile, setAdVideoFile] = useState<File | null>(null);
  const [adVideoUrl, setAdVideoUrl] = useState<string | null>(null);
  const [adLang, setAdLang] = useState('English');
  const [isProcessingAd, setIsProcessingAd] = useState(false);
  const [adScript, setAdScript] = useState<string | null>(null);

  const videoInputRef = useRef<HTMLInputElement>(null);
  const srtInputRef = useRef<HTMLInputElement>(null);
  const adInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 200 * 1024 * 1024) {
        alert("File is too large. Please upload a video smaller than 200MB for optimal performance.");
        return;
      }
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      setTranscripts(null);
    }
  };

  const handleApiError = (err: any, fallbackMessage: string) => {
    console.error(err);
    const errorString = JSON.stringify(err) + String(err);
    
    if (errorString.includes("429") || errorString.toLowerCase().includes("quota")) {
      alert("AI Quota Exceeded. The shared API key has reached its limit. Please try again in a few minutes or use a Custom API key in settings.");
    } else if (errorString.includes("403") || errorString.toLowerCase().includes("permission")) {
      alert("AI Permission Denied (403). Your API key may not have access to the Gemini 1.5 Flash model, or it's unavailable in your region. Check your API settings.");
    } else if (errorString.toLowerCase().includes("blocked") || errorString.includes("safety")) {
      alert("The content was blocked by AI safety filters. Please try with different text or video content.");
    } else {
      alert(fallbackMessage + " (" + (err?.message || "Check console") + ")");
    }
    setIsProcessing(false);
    setIsGeneratingAudio(false);
    setIsProcessingSrt(false);
  };

  const handleSrtFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 200 * 1024 * 1024) {
        alert("File is too large. Please upload a video smaller than 200MB.");
        return;
      }
      setSrtVideoFile(file);
      setSrtVideoUrl(URL.createObjectURL(file));
      setSrtResult(null);
    }
  };

  const handleAdFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 200 * 1024 * 1024) {
        alert("File is too large. Please upload a video smaller than 200MB.");
        return;
      }
      setAdVideoFile(file);
      setAdVideoUrl(URL.createObjectURL(file));
      setAdScript(null);
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const base64 = (reader.result as string).split(',')[1];
        resolve(base64);
      };
      reader.onerror = error => reject(error);
    });
  };

  const onProcessVideo = async () => {
    if ((apiConfig.type === 'default' && !apiConfig.isAuthorized) || (apiConfig.type === 'custom' && !apiConfig.customKey)) {
      alert("Please configure your API access in settings first.");
      setShowSettings(true);
      return;
    }
    if (!videoFile && !directText.trim()) return;
    setIsProcessing(true);
    setTranscripts(null);
    setYoutubeFallback(false);
    setProcessingStatus({ title: 'Synthesizing Data...', sub: 'Initializing pipeline' });
    try {
      const apiKey = apiConfig.type === 'custom' ? apiConfig.customKey : undefined;
      const model = apiConfig.selectedModel;
      if (videoFile) {
        setProcessingStatus({ title: 'Uploading & Analyzing...', sub: 'Processing video stream' });
        const base64 = await fileToBase64(videoFile);
        const result = await transcribeAndTranslateVideo(base64, videoFile.type, selectedLangs, apiKey, model);
        setTranscripts(result);
      } else if (directText.trim()) {
        setProcessingStatus({ title: 'Translating Content...', sub: 'Generating viral text metadata' });
        const result = await translateText(directText, selectedLangs, apiKey, model);
        setTranscripts(result);
      }
    } catch (err) {
      handleApiError(err, "Error processing. Please make sure the video is valid and has captions available.");
    } finally {
      setIsProcessing(false);
    }
  };

  const onGenerateTTS = async () => {
    if ((apiConfig.type === 'default' && !apiConfig.isAuthorized) || (apiConfig.type === 'custom' && !apiConfig.customKey)) {
      alert("Please configure your API access in settings first.");
      setShowSettings(true);
      return;
    }
    if (!ttsText.trim()) return;
    setIsGeneratingAudio(true);
    setAudioUrl(null);
    try {
      const apiKey = apiConfig.type === 'custom' ? apiConfig.customKey : undefined;
      const base64 = await generateSpeech(ttsText, voice, apiKey, voiceInstructions);
      const audioBlob = pcmToWav(base64);
      setAudioUrl(URL.createObjectURL(audioBlob));
    } catch (err) {
      handleApiError(err, "Error generating speech.");
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const onPreviewVoice = async (voiceName: any) => {
    if ((apiConfig.type === 'default' && !apiConfig.isAuthorized) || (apiConfig.type === 'custom' && !apiConfig.customKey)) {
      alert("Please configure your API access in settings first.");
      setShowSettings(true);
      return;
    }
    setIsPreviewingVoice(voiceName);
    try {
      const apiKey = apiConfig.type === 'custom' ? apiConfig.customKey : undefined;
      const previewText = `Hello! I am ${voiceName}, your neural assistant. How can I help you today?`;
      const base64 = await generateSpeech(previewText, voiceName, apiKey);
      const audioBlob = pcmToWav(base64);
      const url = URL.createObjectURL(audioBlob);
      const audio = new Audio(url);
      audio.play();
    } catch (err) {
      handleApiError(err, "Error previewing voice.");
    } finally {
      setIsPreviewingVoice(null);
    }
  };

  const onGenerateSrt = async () => {
    if ((apiConfig.type === 'default' && !apiConfig.isAuthorized) || (apiConfig.type === 'custom' && !apiConfig.customKey)) {
      alert("Please configure your API access in settings first.");
      setShowSettings(true);
      return;
    }
    if (!srtVideoFile) return;
    setIsProcessingSrt(true);
    setSrtResult(null);
    try {
      const apiKey = apiConfig.type === 'custom' ? apiConfig.customKey : undefined;
      const model = apiConfig.selectedModel;
      if (srtVideoFile) {
        const base64 = await fileToBase64(srtVideoFile);
        const result = await generateSrt(base64, srtVideoFile.type, srtLang, apiKey, model);
        setSrtResult(result);
      }
    } catch (err) {
      handleApiError(err, "Error generating SRT.");
    } finally {
      setIsProcessingSrt(false);
    }
  };

  const onGenerateAdScript = async () => {
    if ((apiConfig.type === 'default' && !apiConfig.isAuthorized) || (apiConfig.type === 'custom' && !apiConfig.customKey)) {
      alert("Please configure your API access in settings first.");
      setShowSettings(true);
      return;
    }
    if (!adVideoFile) return;
    setIsProcessingAd(true);
    setAdScript(null);
    try {
      const apiKey = apiConfig.type === 'custom' ? apiConfig.customKey : undefined;
      const model = apiConfig.selectedModel;
      const base64 = await fileToBase64(adVideoFile);
      const result = await generateAdScript(base64, adVideoFile.type, adLang, apiKey, model);
      setAdScript(result);
    } catch (err) {
      handleApiError(err, "Error generating ad script.");
    } finally {
      setIsProcessingAd(false);
    }
  };

  const downloadSrt = () => {
    if (!srtResult) return;
    const blob = new Blob([srtResult], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `subtitle_${srtLang}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const toggleLang = (lang: string) => {
    setSelectedLangs(prev => 
      prev.includes(lang) ? prev.filter(l => l !== lang) : [...prev, lang]
    );
  };

  const handleAuthorize = (pwd: string) => {
    if (pwd === '133720') {
      setApiConfig(prev => ({ ...prev, isAuthorized: true, password: pwd }));
    } else {
      setApiConfig(prev => ({ ...prev, isAuthorized: false, password: pwd }));
    }
  };

  return (
    <div className="min-h-screen bg-bg-base text-text-main font-sans selection:bg-primary/20 pb-20 sm:pb-0">
      {/* Sidebar / Navigation (Responsive: Bottom bar on mobile, Sidebar on desktop) */}
      <nav className="fixed bottom-0 sm:top-0 left-0 w-full sm:w-20 h-16 sm:h-full border-t sm:border-t-0 sm:border-r border-border-base bg-sidebar-base flex flex-row sm:flex-col items-center justify-around sm:justify-start py-0 sm:py-8 z-50 shadow-[0_-1px_3px_rgba(0,0,0,0.05)] sm:shadow-sm">
        <div className="hidden sm:block mb-12">
          <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shadow-lg shadow-primary/20">
            <Languages size={24} className="text-white" />
          </div>
        </div>
        
        <div className="flex flex-row sm:flex-col gap-2 sm:gap-6 w-full sm:w-auto justify-around sm:justify-start px-4 sm:px-0">
          <button 
            onClick={() => setActiveFeature('transcribe')}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1 p-3 rounded-xl transition-all flex-1 sm:flex-none ${activeFeature === 'transcribe' ? 'bg-blue-50 text-primary' : 'text-text-sub hover:text-text-main'}`}
          >
            <Video size={24} />
            <span className="text-[10px] font-bold uppercase tracking-tighter sm:hidden">Studio</span>
          </button>
          <button 
            onClick={() => setActiveFeature('tts')}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1 p-3 rounded-xl transition-all flex-1 sm:flex-none ${activeFeature === 'tts' ? 'bg-blue-50 text-primary' : 'text-text-sub hover:text-text-main'}`}
          >
            <Volume2 size={24} />
            <span className="text-[10px] font-bold uppercase tracking-tighter sm:hidden">Voice</span>
          </button>
          <button 
            onClick={() => setActiveFeature('srt')}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1 p-3 rounded-xl transition-all flex-1 sm:flex-none ${activeFeature === 'srt' ? 'bg-blue-50 text-primary' : 'text-text-sub hover:text-text-main'}`}
          >
            <FileText size={24} />
            <span className="text-[10px] font-bold uppercase tracking-tighter sm:hidden">SRT</span>
          </button>
          <button 
            onClick={() => setActiveFeature('ads')}
            className={`flex flex-col sm:flex-row items-center justify-center gap-1 p-3 rounded-xl transition-all flex-1 sm:flex-none ${activeFeature === 'ads' ? 'bg-blue-50 text-primary' : 'text-text-sub hover:text-text-main'}`}
          >
            <Megaphone size={24} />
            <span className="text-[10px] font-bold uppercase tracking-tighter sm:hidden">Ads</span>
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="sm:pl-20 min-h-screen">
        <header className="px-6 sm:px-12 py-6 sm:py-8 border-b border-border-base bg-white flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-text-main">
              {activeFeature === 'transcribe' ? 'Workplace Studio' : activeFeature === 'tts' ? 'Voice Synthesis' : activeFeature === 'srt' ? 'SRT Creator' : 'Viral Ads Generator'}
            </h1>
            <p className="text-text-sub text-xs sm:text-sm mt-1 font-medium">
              {activeFeature === 'transcribe' 
                ? 'Universal translator and neural speech synthesizer' 
                : activeFeature === 'tts' 
                  ? 'Convert your text into high-quality human voices'
                  : activeFeature === 'srt'
                    ? 'Generate time-coded subtitles for your videos'
                    : 'AI-powered script generation for viral marketing'}
            </p>
          </div>
          <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end">
            <button 
              onClick={() => setShowSettings(!showSettings)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-[10px] font-bold tracking-widest uppercase transition-all shadow-sm ${apiConfig.isAuthorized || apiConfig.customKey ? 'bg-green-50 text-green-600 border border-green-200' : 'bg-blue-50 text-primary border border-blue-200'}`}
            >
              <Settings size={14} />
              {apiConfig.type === 'default' ? (apiConfig.isAuthorized ? 'API: Ready' : 'API: Setup Required') : (apiConfig.customKey ? 'API: Custom' : 'API: Setup Required')}
            </button>
          </div>
        </header>

        <AnimatePresence>
          {showSettings && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="bg-slate-50 border-b border-border-base overflow-hidden"
            >
              <div className="px-6 sm:px-12 py-8 grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-4">
                  <h3 className="text-xs font-bold uppercase tracking-widest text-text-sub flex items-center gap-2">
                    <Key size={14} /> API Configuration
                  </h3>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => setApiConfig(prev => ({ ...prev, type: 'default' }))}
                      className={`px-4 py-2 rounded-lg text-xs font-bold border transition-all ${apiConfig.type === 'default' ? 'bg-primary text-white border-primary shadow-md' : 'bg-white text-text-sub border-border-base hover:border-primary'}`}
                    >
                      Default API
                    </button>
                    <button 
                      onClick={() => setApiConfig(prev => ({ ...prev, type: 'custom' }))}
                      className={`px-4 py-2 rounded-lg text-xs font-bold border transition-all ${apiConfig.type === 'custom' ? 'bg-primary text-white border-primary shadow-md' : 'bg-white text-text-sub border-border-base hover:border-primary'}`}
                    >
                      Custom API
                    </button>
                  </div>

                  <div className="pt-4">
                    <h3 className="text-[10px] font-bold uppercase tracking-widest text-text-sub flex items-center gap-2 mb-3">
                      <Sparkles size={12} /> Gemini Model Version
                    </h3>
                    <select 
                      value={apiConfig.selectedModel}
                      onChange={(e) => setApiConfig(prev => ({ ...prev, selectedModel: e.target.value }))}
                      className="w-full bg-white border border-border-base rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary transition-all appearance-none cursor-pointer"
                    >
                      <option value="gemini-1.5-flash">Gemini 1.5 Flash (Fastest)</option>
                      <option value="gemini-1.5-pro">Gemini 1.5 Pro (Most Intelligent)</option>
                      <option value="gemini-2.0-flash-exp">Gemini 2.0 Flash (Next-Gen Exp)</option>
                      <option value="gemini-flash-latest">Gemini Flash Latest (Stable)</option>
                      <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro (Preview)</option>
                    </select>
                    <p className="text-[9px] text-text-sub font-medium italic mt-2">Switch to 1.5 Flash if you get Permission Denied.</p>
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <label className="flex items-center gap-2 cursor-pointer group">
                      <div 
                        onClick={() => setApiConfig(prev => ({ ...prev, rememberMe: !prev.rememberMe }))}
                        className={`w-5 h-5 rounded border transition-all flex items-center justify-center ${apiConfig.rememberMe ? 'bg-primary border-primary shadow-sm shadow-primary/20' : 'bg-white border-border-base group-hover:border-primary/50'}`}
                      >
                        {apiConfig.rememberMe && <Check size={14} className="text-white" />}
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-text-sub">Remember for next time</span>
                    </label>
                  </div>
                  <button 
                    onClick={clearSavedConfig}
                    className="text-[9px] font-bold text-red-500 uppercase tracking-widest hover:underline block pt-2"
                  >
                    Clear Saved Credentials
                  </button>
                </div>

                <div className="space-y-4">
                  {apiConfig.type === 'default' ? (
                    <>
                      <h3 className="text-xs font-bold uppercase tracking-widest text-text-sub flex items-center gap-2">
                        <Lock size={14} /> Enter Password
                      </h3>
                      <div className="relative group">
                        <input 
                          type="password" 
                          placeholder="Passcode required"
                          value={apiConfig.password}
                          onChange={(e) => handleAuthorize(e.target.value)}
                          className={`w-full bg-white border rounded-xl px-4 py-3 text-sm focus:outline-none transition-all ${apiConfig.isAuthorized ? 'border-green-400 focus:border-green-500' : 'border-border-base focus:border-primary'}`}
                        />
                        {apiConfig.isAuthorized && <Check className="absolute right-4 top-1/2 -translate-y-1/2 text-green-500" size={16} />}
                      </div>
                      <p className="text-[10px] text-text-sub font-medium italic">Hint: Enter the correct passcode to unlock the built-in AI key.</p>
                    </>
                  ) : (
                    <>
                      <h3 className="text-xs font-bold uppercase tracking-widest text-text-sub flex items-center gap-2">
                        <Key size={14} /> Your Gemini API Key
                      </h3>
                      <div className="relative group">
                        <input 
                          type="password" 
                          placeholder="Paste your Gemini AI key here"
                          value={apiConfig.customKey}
                          onChange={(e) => setApiConfig(prev => ({ ...prev, customKey: e.target.value }))}
                          className="w-full bg-white border border-border-base rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-primary transition-all"
                        />
                      </div>
                      <p className="text-[10px] text-text-sub font-medium italic">No data is sent to our servers except strictly for the AI generation request via Gemini SDK.</p>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="p-6 sm:p-12">
          <AnimatePresence mode="wait">
            {activeFeature === 'transcribe' ? (
              <motion.div 
                key="transcribe"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="grid grid-cols-1 lg:grid-cols-2 gap-8"
              >
                {/* Left Panel: Inputs */}
                <div className="bg-white border border-border-base rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 sm:space-y-8">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub mb-4">Input Source</label>
                    <div className="space-y-4">
                      <div 
                        onClick={() => {
                          videoInputRef.current?.click();
                          setDirectText('');
                        }}
                        className={`border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-all ${videoFile ? 'border-primary/50 bg-primary/5' : 'border-border-base hover:border-slate-300 bg-slate-50/50'}`}
                      >
                        <Upload className={`mb-3 ${videoFile ? 'text-primary' : 'text-slate-400'}`} />
                        <span className="text-sm font-semibold text-center">{videoFile ? videoFile.name : 'Upload File'}</span>
                        <input 
                          type="file" 
                          ref={videoInputRef}
                          onChange={handleFileUpload}
                          className="hidden" 
                          accept="video/*"
                        />
                      </div>
                      
                      <div className="border border-border-base bg-slate-50/50 rounded-xl p-4 group focus-within:border-primary/30 transition-all">
                        <div className="flex items-center gap-2 mb-2 px-1">
                          <Type size={14} className="text-slate-400 group-focus-within:text-primary transition-colors" />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-text-sub">Direct Text</span>
                        </div>
                        <textarea 
                          placeholder="Type or paste text to translate..."
                          value={directText}
                          onChange={(e) => {
                            setDirectText(e.target.value);
                            setVideoFile(null);
                            setVideoUrl(null);
                          }}
                          className="w-full bg-transparent text-sm h-32 outline-none resize-none placeholder:text-slate-400 font-medium p-1"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub mb-4">Target Languages</label>
                    <div className="flex flex-wrap gap-2">
                      {SUPPORTED_LANGUAGES.map(lang => (
                        <button
                          key={lang}
                          onClick={() => toggleLang(lang)}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${selectedLangs.includes(lang) ? 'bg-primary text-white shadow-md shadow-primary/20' : 'bg-slate-100 text-text-sub hover:bg-slate-200'}`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button 
                    onClick={onProcessVideo}
                    disabled={(!videoFile && !directText.trim()) || isProcessing}
                    className="w-full py-3.5 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-lg transition-all flex items-center justify-center gap-3 shadow-lg shadow-primary/20"
                  >
                    {isProcessing ? <Loader2 className="animate-spin" /> : <Play size={18} />}
                    {isProcessing ? 'Processing...' : (directText.trim() ? 'Translate Text' : 'Process & Translate')}
                  </button>

                  {videoUrl && (
                    <div className="mt-8">
                       <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub mb-4">Preview</label>
                      <video 
                        src={videoUrl} 
                        controls 
                        className="w-full rounded-xl border border-border-base shadow-lg bg-black"
                      />
                    </div>
                  )}
                </div>

                {/* Right Panel: Output */}
                <div className="bg-white border border-border-base rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col min-h-[400px] lg:min-h-[580px]">
                  <div className="flex items-center justify-between mb-8">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-text-sub">Transcripts & Translations</label>
                    {transcripts && (
                      <button 
                        onClick={() => {
                          setTranscripts(null);
                          setVideoFile(null);
                          setVideoUrl(null);
                          setDirectText('');
                        }}
                        className="text-text-sub hover:text-red-500 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest"
                      >
                        <Trash2 size={12} /> Clear Results
                      </button>
                    )}
                  </div>

                  {!transcripts && !isProcessing && (
                    <div className="flex-1 flex flex-col items-center justify-center opacity-20">
                      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4">
                        <Type size={32} className="text-slate-400" />
                      </div>
                      <p className="text-sm font-medium text-slate-500">Output will appear here</p>
                    </div>
                  )}

                  {isProcessing && (
                    <div className="flex-1 flex flex-col items-center justify-center gap-6">
                      <div className="relative">
                        <div className="w-12 h-12 border-[3px] border-primary/10 border-t-primary rounded-full animate-spin"></div>
                      </div>
                      <div className="text-center">
                        <p className="text-base font-bold text-text-main mb-1">{processingStatus.title}</p>
                        <p className="text-text-sub text-xs">{processingStatus.sub}</p>
                      </div>
                    </div>
                  )}

                  {transcripts && (
                    <div className="flex-1 space-y-6 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-200">
                      {youtubeFallback && (
                        <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-xl flex items-start gap-3 shadow-sm">
                          <Sparkles className="text-amber-600 shrink-0 mt-0.5 animate-pulse" size={18} />
                          <div>
                            <p className="text-xs font-bold text-amber-900 mb-1">
                              Subtitle Captions Disabled on YouTube / ဗီဒီယိုတွင် စာတန်းထိုး ပိတ်ထားပါသည်
                            </p>
                            <p className="text-[11px] text-amber-800 leading-relaxed font-semibold">
                              This video has subtitle captions disabled by the owner. AI automatically synthesized a transcript/outline based on the video title & details to perform translations and metadata generation!
                            </p>
                            <p className="text-[11px] text-amber-700/90 leading-relaxed mt-1 font-medium">
                              ဤဗီဒီယိုတွင် စာတန်းထိုးများ ပိတ်ထားသဖြင့် ဗီဒီယိုခေါင်းစဉ်နှင့် အသေးစိတ်အချက်အလက်များကို အခြေခံ၍ AI က သင့်အတွက် အချက်အလက်နှင့် အနှစ်ချုပ်ကို ရေးသားပေးထားပါသည်။
                            </p>
                          </div>
                        </div>
                      )}
                      {Object.entries(transcripts).map(([lang, data]: [string, any]) => (
                        <div key={lang} className="p-6 bg-slate-50 border border-border-base rounded-2xl transition-all hover:bg-slate-100/80 group relative shadow-sm">
                          <div className="flex items-center justify-between mb-4 pb-3 border-b border-border-base/50">
                            <div className="flex items-center gap-2">
                              <Languages size={14} className="text-primary" />
                              <span className="text-[10px] font-black uppercase tracking-widest text-primary">{lang === 'original' ? 'Source Content' : `${lang} Translation`}</span>
                            </div>
                            <div className="flex gap-2">
                              <button 
                                onClick={() => {
                                  const fullText = `Title: ${data.viralTitle}\n\nThumbnail: ${data.thumbnailTitle}\n\nDescription: ${data.viralDescription}\n\nTranscript: ${data.transcript}`;
                                  copyToClipboard(fullText, `${lang}-all`);
                                }}
                                title="Copy all metadata & transcript"
                                className="text-text-sub hover:text-primary transition-colors p-2 bg-white rounded-lg border border-border-base shadow-sm flex items-center gap-1.5"
                              >
                                {copiedKey === `${lang}-all` ? <Check size={14} className="text-green-500" /> : <Copy size={14} />}
                                <span className="text-[9px] font-bold uppercase">All</span>
                              </button>
                            </div>
                          </div>

                          <div className="space-y-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div className="p-4 bg-white rounded-xl border border-border-base shadow-sm space-y-2 relative group-item">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2 text-primary">
                                    <Sparkles size={14} />
                                    <span className="text-[10px] font-bold uppercase tracking-widest">Viral Title</span>
                                  </div>
                                  <button 
                                    onClick={() => copyToClipboard(data.viralTitle, `${lang}-title`)}
                                    className="p-1.5 hover:bg-slate-50 rounded-md transition-colors text-slate-400 hover:text-primary border border-transparent hover:border-border-base"
                                    title="Copy Title"
                                  >
                                    {copiedKey === `${lang}-title` ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
                                  </button>
                                </div>
                                <p className="text-sm font-bold text-text-main group-hover:text-primary transition-colors">{data.viralTitle}</p>
                              </div>
                              <div className="p-4 bg-white rounded-xl border border-border-base shadow-sm space-y-2 relative group-item">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-2 text-orange-500">
                                    <Video size={14} />
                                    <span className="text-[10px] font-bold uppercase tracking-widest text-orange-600">Thumbnail Text</span>
                                  </div>
                                  <button 
                                    onClick={() => copyToClipboard(data.thumbnailTitle, `${lang}-thumb`)}
                                    className="p-1.5 hover:bg-slate-50 rounded-md transition-colors text-slate-400 hover:text-orange-500 border border-transparent hover:border-border-base"
                                    title="Copy Thumbnail Text"
                                  >
                                    {copiedKey === `${lang}-thumb` ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
                                  </button>
                                </div>
                                <p className="text-sm font-bold text-text-main italic">"{data.thumbnailTitle}"</p>
                              </div>
                            </div>

                            <div className="space-y-2 relative group-item">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold uppercase tracking-widest text-text-sub flex items-center gap-2">
                                  <FileText size={12} /> Viral Description
                                </span>
                                <button 
                                  onClick={() => copyToClipboard(data.viralDescription, `${lang}-desc`)}
                                  className="p-1.5 hover:bg-slate-50 rounded-md transition-colors text-slate-400 hover:text-primary border border-transparent hover:border-border-base"
                                  title="Copy Description"
                                >
                                  {copiedKey === `${lang}-desc` ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
                                </button>
                              </div>
                              <div className="p-4 bg-white/50 border border-border-base rounded-xl">
                                <p className="text-xs text-text-sub leading-relaxed italic">{data.viralDescription}</p>
                              </div>
                            </div>

                            <div className="space-y-2 relative group-item">
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] font-bold uppercase tracking-widest text-text-sub flex items-center gap-2">
                                    <Type size={12} /> Transcript
                                  </span>
                                  <button 
                                    onClick={() => copyToClipboard(data.transcript, `${lang}-trans`)}
                                    className="p-1.5 hover:bg-slate-50 rounded-md transition-colors text-slate-400 hover:text-primary border border-transparent hover:border-border-base"
                                    title="Copy Transcript"
                                  >
                                    {copiedKey === `${lang}-trans` ? <Check size={12} className="text-green-500" /> : <Copy size={12} />}
                                  </button>
                                </div>
                                <div className="p-4 bg-white/80 border border-border-base rounded-xl">
                                  <p className="text-sm leading-relaxed text-text-main font-medium opacity-90 whitespace-pre-wrap">
                                    {data.transcript}
                                  </p>
                                </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            ) : activeFeature === 'tts' ? (
              <motion.div 
                key="tts"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="max-w-4xl mx-auto"
              >
                <div className="bg-white border border-border-base rounded-2xl p-6 sm:p-10 shadow-sm">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 sm:gap-10 mb-8 sm:mb-10">
                    <div className="space-y-4 flex flex-col h-[300px] sm:h-[400px]">
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub">Input Text</label>
                      <textarea 
                        value={ttsText}
                        onChange={(e) => setTtsText(e.target.value)}
                        placeholder="Paste text here to convert..."
                        className="flex-1 bg-slate-50 border border-border-base rounded-xl p-4 sm:p-5 outline-none focus:border-primary/50 transition-all text-sm font-medium resize-none shadow-inner"
                      />
                    </div>
                    <div className="space-y-6 sm:space-y-8">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub mb-4">Voice Engine</label>
                        <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-slate-200">
                          {[
                            { id: 'Achernar', label: 'Achernar', gender: 'Female', style: 'Neural' },
                            { id: 'Achird', label: 'Achird', gender: 'Male', style: 'Neural' },
                            { id: 'Algenib', label: 'Algenib', gender: 'Male', style: 'Neural' },
                            { id: 'Algieba', label: 'Algieba', gender: 'Male', style: 'Neural' },
                            { id: 'Alnilam', label: 'Alnilam', gender: 'Male', style: 'Neural' },
                            { id: 'Aoede', label: 'Aoede', gender: 'Female', style: 'Narration' },
                            { id: 'Autonoe', label: 'Autonoe', gender: 'Female', style: 'Neural' },
                            { id: 'Callirrhoe', label: 'Callirrhoe', gender: 'Female', style: 'Neural' },
                            { id: 'Charon', label: 'Charon', gender: 'Male', style: 'News' },
                            { id: 'Despina', label: 'Despina', gender: 'Female', style: 'Neural' },
                            { id: 'Enceladus', label: 'Enceladus', gender: 'Male', style: 'Authoritative' },
                            { id: 'Erinome', label: 'Erinome', gender: 'Female', style: 'Neural' },
                            { id: 'Fenrir', label: 'Fenrir', gender: 'Male', style: 'Dynamic' },
                            { id: 'Gacrux', label: 'Gacrux', gender: 'Female', style: 'Neural' },
                            { id: 'Iapetus', label: 'Iapetus', gender: 'Male', style: 'Neural' },
                            { id: 'Kore', label: 'Kore', gender: 'Female', style: 'Professional' },
                            { id: 'Laomedeia', label: 'Laomedeia', gender: 'Female', style: 'Neural' },
                            { id: 'Leda', label: 'Leda', gender: 'Female', style: 'Neural' },
                            { id: 'Orus', label: 'Orus', gender: 'Male', style: 'Neural' },
                            { id: 'Puck', label: 'Puck', gender: 'Male', style: 'Upbeat' },
                            { id: 'Pulcherrima', label: 'Pulcherrima', gender: 'Female', style: 'Neural' },
                            { id: 'Rasalgethi', label: 'Rasalgethi', gender: 'Male', style: 'Neural' },
                            { id: 'Sadachbia', label: 'Sadachbia', gender: 'Male', style: 'Neural' },
                            { id: 'Sadaltager', label: 'Sadaltager', gender: 'Male', style: 'Neural' },
                            { id: 'Schedar', label: 'Schedar', gender: 'Male', style: 'Neural' },
                            { id: 'Sulafat', label: 'Sulafat', gender: 'Female', style: 'Neural' },
                            { id: 'Umbriel', label: 'Umbriel', gender: 'Male', style: 'Neural' },
                            { id: 'Vindemiatrix', label: 'Vindemiatrix', gender: 'Female', style: 'Expressive' },
                            { id: 'Zephyr', label: 'Zephyr', gender: 'Female', style: 'Bright' },
                            { id: 'Zubenelgenubi', label: 'Zubenelgenubi', gender: 'Male', style: 'Neural' }
                          ].map(v => (
                            <div key={v.id} className="flex gap-2">
                              <button
                                onClick={() => setVoice(v.id as any)}
                                className={`flex-1 px-4 py-3 rounded-lg border text-sm font-bold transition-all flex items-center justify-between ${voice === v.id ? 'border-primary bg-primary/5 text-primary' : 'border-border-base text-text-sub hover:border-slate-300 bg-slate-50'}`}
                              >
                                <div className="flex items-center gap-3">
                                  <div className={`w-2 h-2 rounded-full ${voice === v.id ? 'bg-primary shadow-[0_0_8px_rgba(37,99,235,0.5)]' : 'bg-slate-300'}`} />
                                  <div className="text-left">
                                    <div className="text-xs">{v.label}</div>
                                    <div className="text-[9px] font-medium opacity-60 uppercase tracking-tighter">{v.gender} • {v.style}</div>
                                  </div>
                                </div>
                                <span className="text-[10px] opacity-50 uppercase tracking-tighter">{voice === v.id ? 'Selected' : 'Neural'}</span>
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onPreviewVoice(v.id);
                                }}
                                disabled={isPreviewingVoice === v.id}
                                className={`w-12 flex items-center justify-center rounded-lg border transition-all ${voice === v.id ? 'border-primary/30 bg-primary/5 text-primary' : 'border-border-base bg-white text-text-sub hover:text-primary hover:border-primary/30'}`}
                                title="Play Sample"
                              >
                                {isPreviewingVoice === v.id ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-4">
                        <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub">Manual Instructions (Optional)</label>
                        <textarea 
                          value={voiceInstructions}
                          onChange={(e) => setVoiceInstructions(e.target.value)}
                          placeholder="e.g. Say it with excitement, keep it calm, use a robotic tone..."
                          className="w-full bg-slate-50 border border-border-base rounded-xl p-3 outline-none focus:border-primary/50 transition-all text-sm font-medium resize-none shadow-inner h-20"
                        />
                      </div>

                      <div className="pt-6 border-t border-border-base">
                        <button 
                          onClick={onGenerateTTS}
                          disabled={!ttsText.trim() || isGeneratingAudio}
                          className="w-full py-3.5 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-lg transition-all flex items-center justify-center gap-3 shadow-lg shadow-primary/20"
                        >
                          {isGeneratingAudio ? <Loader2 className="animate-spin" /> : <Volume2 size={18} />}
                          {isGeneratingAudio ? 'Synthesizing...' : 'Generate Audio'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <AnimatePresence>
                    {audioUrl && (
                      <motion.div 
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="pt-8 border-t border-border-base flex flex-col md:flex-row items-center justify-between gap-6 overflow-hidden"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center text-white shadow-lg shadow-green-500/20">
                            <Check size={20} strokeWidth={3} />
                          </div>
                          <div>
                            <p className="font-bold text-text-main text-sm">Synthesis Complete</p>
                            <p className="text-[10px] text-text-sub font-bold uppercase tracking-widest">Format: WAV / HD</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 w-full md:w-auto">
                          <audio src={audioUrl} controls autoPlay className="h-10 w-full md:w-56" />
                          <a 
                            href={audioUrl} 
                            download="neural-synthesis.wav"
                            className="p-2.5 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors text-text-sub border border-border-base shadow-sm"
                          >
                            <Download size={18} />
                          </a>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {isGeneratingAudio && (
                    <div className="pt-8 flex items-center justify-center">
                      <div className="flex gap-1.5 items-center">
                        {[0, 1, 2, 3, 4].map(i => (
                          <motion.div 
                            key={i}
                            animate={{ height: [8, 32, 8] }} 
                            transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.1 }}
                            className="w-1 bg-primary rounded-full"
                          />
                        ))}
                        <span className="ml-4 text-[10px] font-bold uppercase tracking-widest text-text-sub">Rendering waveform...</span>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            ) : activeFeature === 'srt' ? (
              <motion.div 
                key="srt"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="grid grid-cols-1 lg:grid-cols-2 gap-8"
              >
                {/* ... existing SRT UI ... */}
                {/* I will keep it simple and target the block precisely */}
                <div className="bg-white border border-border-base rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 sm:space-y-8">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub mb-4">Video Source</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div 
                        onClick={() => srtInputRef.current?.click()}
                        className={`border-2 border-dashed rounded-xl p-6 sm:p-8 flex flex-col items-center justify-center cursor-pointer transition-all ${srtVideoFile ? 'border-primary/50 bg-primary/5' : 'border-border-base hover:border-slate-300 bg-slate-50/50'}`}
                      >
                        <Upload className={`mb-3 ${srtVideoFile ? 'text-primary' : 'text-slate-400'}`} />
                        <span className="text-sm font-semibold text-center">{srtVideoFile ? srtVideoFile.name : 'Choose Video'}</span>
                        <input 
                          type="file" 
                          ref={srtInputRef}
                          onChange={handleSrtFileUpload}
                          className="hidden" 
                          accept="video/*"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub mb-4">SRT Language</label>
                    <select 
                      value={srtLang}
                      onChange={(e) => setSrtLang(e.target.value)}
                      className="w-full bg-slate-50 border border-border-base rounded-lg p-3 text-sm font-medium outline-none focus:border-primary/50"
                    >
                      {SUPPORTED_LANGUAGES.map(lang => (
                        <option key={lang} value={lang}>{lang}</option>
                      ))}
                    </select>
                  </div>

                  <button 
                    onClick={onGenerateSrt}
                    disabled={!srtVideoFile || isProcessingSrt}
                    className="w-full py-3.5 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-lg transition-all flex items-center justify-center gap-3 shadow-lg shadow-primary/20"
                  >
                    {isProcessingSrt ? <Loader2 className="animate-spin" /> : <FileText size={18} />}
                    {isProcessingSrt ? 'Generating SRT...' : 'Generate Subtitles'}
                  </button>

                  {srtVideoUrl && (
                    <div className="mt-8">
                       <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub mb-4">Preview Video</label>
                      <video 
                        src={srtVideoUrl} 
                        controls 
                        className="w-full rounded-xl border border-border-base shadow-lg bg-black"
                      />
                    </div>
                  )}
                </div>

                <div className="bg-white border border-border-base rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col min-h-[400px] lg:min-h-[580px]">
                  <div className="flex items-center justify-between mb-8">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-text-sub">SRT Preview</label>
                    {srtResult && (
                      <div className="flex gap-2">
                        <button 
                          onClick={() => copyToClipboard(srtResult, 'srt')}
                          className="text-text-sub hover:text-primary flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest"
                        >
                          {copiedKey === 'srt' ? <Check size={12} /> : <Copy size={12} />} {copiedKey === 'srt' ? 'Copied' : 'Copy'}
                        </button>
                        <button 
                          onClick={downloadSrt}
                          className="text-text-sub hover:text-green-500 flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest"
                        >
                          <Download size={12} /> Download .srt
                        </button>
                      </div>
                    )}
                  </div>

                  {!srtResult && !isProcessingSrt && (
                    <div className="flex-1 flex flex-col items-center justify-center opacity-20 text-center">
                      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4 mx-auto">
                        <FileText size={32} className="text-slate-400" />
                      </div>
                      <p className="text-sm font-medium text-slate-500">SRT content will generate here</p>
                    </div>
                  )}

                  {isProcessingSrt && (
                    <div className="flex-1 flex flex-col items-center justify-center gap-6">
                      <div className="relative">
                        <div className="w-12 h-12 border-[3px] border-primary/10 border-t-primary rounded-full animate-spin"></div>
                      </div>
                      <div className="text-center">
                        <p className="text-base font-bold text-text-main mb-1">Processing Timestamps...</p>
                        <p className="text-text-sub text-xs">Aligning audio with text nodes</p>
                      </div>
                    </div>
                  )}

                  {srtResult && (
                    <div className="flex-1 bg-slate-900 rounded-xl p-4 font-mono text-xs text-green-400 overflow-y-auto whitespace-pre-wrap leading-relaxed shadow-inner">
                      {srtResult}
                    </div>
                  )}
                </div>
              </motion.div>
            ) : (
              <motion.div 
                key="ads"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="grid grid-cols-1 lg:grid-cols-2 gap-8"
              >
                {/* Viral Ads Script UI */}
                <div className="bg-white border border-border-base rounded-2xl p-6 sm:p-8 shadow-sm space-y-6 sm:space-y-8">
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub mb-4">Ad Video Source</label>
                    <div 
                      onClick={() => adInputRef.current?.click()}
                      className={`border-2 border-dashed rounded-xl p-6 sm:p-10 flex flex-col items-center justify-center cursor-pointer transition-all ${adVideoFile ? 'border-primary/50 bg-primary/5' : 'border-border-base hover:border-slate-300 bg-slate-50/50'}`}
                    >
                      <Upload className={`mb-3 ${adVideoFile ? 'text-primary' : 'text-slate-400'}`} />
                      <span className="text-sm font-semibold text-center">{adVideoFile ? adVideoFile.name : 'Choose Ad Video'}</span>
                      <input 
                        type="file" 
                        ref={adInputRef}
                        onChange={handleAdFileUpload}
                        className="hidden" 
                        accept="video/*"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub mb-4">Target Audience Language</label>
                    <div className="flex flex-wrap gap-2">
                       {SUPPORTED_LANGUAGES.slice(0, 10).map(lang => (
                        <button
                          key={lang}
                          onClick={() => setAdLang(lang)}
                          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${adLang === lang ? 'bg-primary text-white shadow-md shadow-primary/20' : 'bg-slate-100 text-text-sub hover:bg-slate-200'}`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button 
                    onClick={onGenerateAdScript}
                    disabled={!adVideoFile || isProcessingAd}
                    className="w-full py-4 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-lg transition-all flex items-center justify-center gap-3 shadow-lg shadow-primary/20"
                  >
                    {isProcessingAd ? <Loader2 className="animate-spin" /> : <Sparkles size={18} />}
                    {isProcessingAd ? 'Analyzing Video...' : 'Generate Script'}
                  </button>

                  {adVideoUrl && (
                    <div>
                       <label className="block text-[10px] font-bold uppercase tracking-widest text-text-sub mb-4">Commercial Preview</label>
                      <video 
                        src={adVideoUrl} 
                        controls 
                        className="w-full rounded-xl border border-border-base shadow-lg bg-black aspect-video object-cover"
                      />
                    </div>
                  )}
                </div>

                <div className="bg-white border border-border-base rounded-2xl p-6 sm:p-8 shadow-sm flex flex-col min-h-[400px] lg:min-h-[580px]">
                  <div className="flex items-center justify-between mb-8">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-text-sub">Generated Sales Script</label>
                    {adScript && (
                      <button 
                        onClick={() => copyToClipboard(adScript, 'ad')}
                        className="text-text-sub hover:text-primary flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest"
                      >
                        {copiedKey === 'ad' ? <Check size={12} /> : <Copy size={12} />} {copiedKey === 'ad' ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>

                  {!adScript && !isProcessingAd && (
                    <div className="flex-1 flex flex-col items-center justify-center opacity-20 text-center">
                      <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4 mx-auto">
                        <Megaphone size={32} className="text-slate-400" />
                      </div>
                      <p className="text-sm font-medium text-slate-500">Viral script will appear here</p>
                    </div>
                  )}

                  {isProcessingAd && (
                    <div className="flex-1 flex flex-col items-center justify-center gap-6">
                      <div className="relative">
                        <div className="w-12 h-12 border-[3px] border-primary/10 border-t-primary rounded-full animate-spin"></div>
                      </div>
                      <div className="text-center">
                        <p className="text-base font-bold text-text-main mb-1">Generating Viral Content...</p>
                        <p className="text-text-sub text-xs">Applying sales-psychology matrices</p>
                      </div>
                    </div>
                  )}

                  {adScript && (
                    <div className="flex-1 bg-slate-50 border border-border-base rounded-xl p-6 overflow-y-auto">
                      <p className="text-sm leading-relaxed text-text-main font-semibold whitespace-pre-wrap">
                        {adScript}
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>
    </div>
  );
}
