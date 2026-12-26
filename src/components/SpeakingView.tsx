import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Box,
  HelpCircle,
  Mic,
  MicOff,
  Radio,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import { SpeakingStageScene } from '../three/SpeakingStageScene';
import {
  apiFetch,
  blobToBase64,
  buildLiveWsUrl,
  playBase64Audio,
  stopActiveAudio,
} from '../lib/api';
import { SPEAKING_SCENARIOS } from '../shared/curriculum';
import { findCuratedObject } from '../shared/objects3dManifest';
import type {
  JlptLevel,
  LessonObjectTag,
  NotebookCategory,
  PracticeSessionRecord,
  PracticeTurn,
  RegisterKey,
  SpeakingMode,
  SpeechPace,
  TurnCoaching,
  UserProfile,
} from '../shared/types';

interface SpeakingViewProps {
  user: UserProfile | null;
  onSaveNotebook: (payload: {
    category: NotebookCategory;
    japanese: string;
    reading: string;
    romaji: string;
    meaning: string;
    register: RegisterKey;
    culturalTip: string;
    sourceLabel?: string;
  }) => Promise<void>;
  onOpenObject: (obj: LessonObjectTag) => void;
  onSessionSaved: (session: PracticeSessionRecord) => void;
}

function downsampleAndEncodePcm16(float32: Float32Array, inputRate: number, targetRate = 16000): string {
  const ratio = inputRate / targetRate;
  const newLength = Math.round(float32.length / ratio);
  const buffer = new ArrayBuffer(newLength * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < newLength; i += 1) {
    const start = Math.round(i * ratio);
    const end = Math.min(float32.length, Math.round((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j += 1) {
      sum += float32[j];
      count += 1;
    }
    const sample = Math.max(-1, Math.min(1, count > 0 ? sum / count : 0));
    view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToFloat32Pcm(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const len = binary.length / 2;
  const out = new Float32Array(new ArrayBuffer(len * 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < len; i += 1) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
}

export function SpeakingView({
  user,
  onSaveNotebook,
  onOpenObject,
  onSessionSaved,
}: SpeakingViewProps) {
  const [scenarioId, setScenarioId] = useState(SPEAKING_SCENARIOS[0].id);
  const scenario =
    SPEAKING_SCENARIOS.find((s) => s.id === scenarioId) || SPEAKING_SCENARIOS[0];

  const [mode, setMode] = useState<SpeakingMode>('turn');
  const [pace, setPace] = useState<SpeechPace>('natural');
  const [register, setRegister] = useState<RegisterKey>(scenario.defaultRegister);
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [showHints, setShowHints] = useState(false);

  const [transcript, setTranscript] = useState<PracticeTurn[]>([]);
  const [latestCoaching, setLatestCoaching] = useState<TurnCoaching | null>(null);
  const [typedInput, setTypedInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [savingDebrief, setSavingDebrief] = useState(false);
  const [debrief, setDebrief] = useState<PracticeSessionRecord['summary'] | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Audio amplitude reactivity for the 3D Speaking Stage
  const [userAmplitude, setUserAmplitude] = useState(0);
  const [senseiAmplitude, setSenseiAmplitude] = useState(0);

  // Turn-by-turn recorder refs
  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recAnalyserRafRef = useRef(0);
  const sessionStartRef = useRef<number>(Date.now());

  // Live Conversation WebSocket refs
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveStatus, setLiveStatus] = useState('');
  const wsRef = useRef<WebSocket | null>(null);
  const liveMicCtxRef = useRef<AudioContext | null>(null);
  const liveOutCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef(0);

  useEffect(() => {
    setRegister(scenario.defaultRegister);
    setTranscript([
      {
        role: 'sensei',
        japanese: scenario.openingJapanese,
        romaji: scenario.openingRomaji,
        english: scenario.openingEnglish,
        timestamp: new Date().toISOString(),
      },
    ]);
    setLatestCoaching(null);
    setDebrief(null);
    setError('');
    sessionStartRef.current = Date.now();
  }, [scenarioId, scenario.defaultRegister, scenario.openingEnglish, scenario.openingJapanese, scenario.openingRomaji]);

  useEffect(() => {
    return () => {
      stopActiveAudio();
      stopLiveSession();
      stopRecordingCleanup();
    };
  }, []);

  function flashNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? '' : c)), 3000);
  }

  function stopRecordingCleanup() {
    if (recAnalyserRafRef.current) {
      cancelAnimationFrame(recAnalyserRafRef.current);
      recAnalyserRafRef.current = 0;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    setUserAmplitude(0);
  }

  async function toggleRecordTurn() {
    setError('');
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is unavailable in this browser. Type your reply below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      chunksRef.current = [];

      // Live mic level meter for 3D lantern stage
      try {
        const ctx = new AudioContext();
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const buf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        const meter = () => {
          if (!micStreamRef.current) {
            ctx.close().catch(() => undefined);
            return;
          }
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i += 1) {
            const v = (buf[i] - 128) / 128;
            sum += v * v;
          }
          setUserAmplitude(Math.min(1, Math.sqrt(sum / buf.length) * 4.2));
          recAnalyserRafRef.current = requestAnimationFrame(meter);
        };
        recAnalyserRafRef.current = requestAnimationFrame(meter);
      } catch {
        // Ignore meter failures
      }

      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        stopRecordingCleanup();
        if (blob.size < 200) return;
        const audioBase64 = await blobToBase64(blob);
        await submitTurn({ audioBase64, mimeType: blob.type || 'audio/webm' });
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission denied. You can also type your reply directly.');
    }
  }

  async function submitTurn(payload: {
    audioBase64?: string;
    mimeType?: string;
    textInput?: string;
  }) {
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch<{ userTranscript: string; coaching: TurnCoaching }>(
        '/api/voice/turn',
        {
          method: 'POST',
          body: JSON.stringify({
            ...payload,
            scenarioRole: scenario.systemRole,
            scenarioTitle: scenario.title,
            jlptLevel: user?.jlptLevel || 'N5',
            register,
            pace,
            history: transcript.slice(-8).map((t) => ({ role: t.role, japanese: t.japanese })),
          }),
        }
      );

      const now = new Date().toISOString();
      setTranscript((prev) => [
        ...prev,
        { role: 'user', japanese: res.userTranscript, timestamp: now },
        {
          role: 'sensei',
          japanese: res.coaching.replyJapanese,
          romaji: res.coaching.replyRomaji,
          english: res.coaching.replyEnglish,
          timestamp: now,
        },
      ]);
      setLatestCoaching(res.coaching);
      setTypedInput('');

      if (res.coaching.replyAudioBase64) {
        await playBase64Audio(
          res.coaching.replyAudioBase64,
          res.coaching.replyAudioMime || 'audio/wav',
          (amp) => setSenseiAmplitude(amp)
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process turn.');
    } finally {
      setBusy(false);
    }
  }

  function stopLiveSession() {
    if (wsRef.current) {
      try {
        wsRef.current.send(JSON.stringify({ type: 'stop' }));
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
    if (liveMicCtxRef.current) {
      liveMicCtxRef.current.close().catch(() => undefined);
      liveMicCtxRef.current = null;
    }
    if (liveOutCtxRef.current) {
      liveOutCtxRef.current.close().catch(() => undefined);
      liveOutCtxRef.current = null;
    }
    stopRecordingCleanup();
    setLiveConnected(false);
    setLiveStatus('');
    setSenseiAmplitude(0);
    setUserAmplitude(0);
  }

  async function startLiveSession() {
    setError('');
    setLiveStatus('Connecting...');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Live voice requires microphone access in your browser.');
      setLiveStatus('');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const outCtx = new AudioContext({ sampleRate: 24000 });
      liveOutCtxRef.current = outCtx;
      nextPlayTimeRef.current = outCtx.currentTime;

      const ws = new WebSocket(buildLiveWsUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            scenarioRole: scenario.systemRole,
            jlptLevel: user?.jlptLevel || 'N5',
            register,
            pace,
          })
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'ready') {
            setLiveConnected(true);
            setLiveStatus('Listening — speak naturally in Japanese');
            startPcmCapture(stream, ws);
          } else if (msg.type === 'audio' && typeof msg.data === 'string') {
            const floatPcm = base64ToFloat32Pcm(msg.data);
            const buffer = outCtx.createBuffer(1, floatPcm.length, 24000);
            buffer.copyToChannel(floatPcm, 0);
            const src = outCtx.createBufferSource();
            src.buffer = buffer;
            src.connect(outCtx.destination);
            const startAt = Math.max(outCtx.currentTime, nextPlayTimeRef.current);
            src.start(startAt);
            nextPlayTimeRef.current = startAt + buffer.duration;
            // Drive 3D stage glow from output chunk peak energy
            let sum = 0;
            for (let i = 0; i < floatPcm.length; i += 8) sum += Math.abs(floatPcm[i]);
            const avg = Math.min(1, (sum / Math.max(1, floatPcm.length / 8)) * 4.5);
            setSenseiAmplitude(avg);
            src.onended = () => {
              if (outCtx.currentTime >= nextPlayTimeRef.current - 0.05) {
                setSenseiAmplitude(0);
              }
            };
          } else if (msg.type === 'user_transcript' && msg.text) {
            setTranscript((prev) => [
              ...prev,
              { role: 'user', japanese: msg.text, timestamp: new Date().toISOString() },
            ]);
          } else if (msg.type === 'sensei_transcript' && msg.text) {
            setTranscript((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'sensei' && !last.english) {
                const updated = [...prev];
                updated[updated.length - 1] = {
                  ...last,
                  japanese: last.japanese + msg.text,
                };
                return updated;
              }
              return [
                ...prev,
                { role: 'sensei', japanese: msg.text, timestamp: new Date().toISOString() },
              ];
            });
          } else if (msg.type === 'interrupted') {
            nextPlayTimeRef.current = outCtx.currentTime;
            setSenseiAmplitude(0);
          } else if (msg.type === 'error') {
            setError(msg.message || 'Live voice interrupted.');
            stopLiveSession();
          }
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onerror = () => {
        setError('Could not connect live voice stream. Try Turn-by-Turn Coach.');
        stopLiveSession();
      };

      ws.onclose = () => {
        setLiveConnected(false);
        setLiveStatus('');
      };
    } catch {
      setError('Microphone permission denied. Switch to Turn-by-Turn Coach to type or retry.');
      stopLiveSession();
    }
  }

  function startPcmCapture(stream: MediaStream, ws: WebSocket) {
    const micCtx = new AudioContext();
    liveMicCtxRef.current = micCtx;
    const source = micCtx.createMediaStreamSource(stream);
    const processor = micCtx.createScriptProcessor(4096, 1, 1);
    source.connect(processor);
    processor.connect(micCtx.destination);
    processor.onaudioprocess = (ev) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const input = ev.inputBuffer.getChannelData(0);
      let sum = 0;
      for (let i = 0; i < input.length; i += 16) sum += Math.abs(input[i]);
      setUserAmplitude(Math.min(1, (sum / Math.max(1, input.length / 16)) * 6));
      const b64 = downsampleAndEncodePcm16(input, micCtx.sampleRate, 16000);
      ws.send(JSON.stringify({ type: 'audio', data: b64 }));
    };
  }

  async function handleSaveDebrief() {
    if (!user) {
      setError('Sign in to save speaking debriefs to your MongoDB notebook.');
      return;
    }
    setSavingDebrief(true);
    setError('');
    try {
      const durationSeconds = Math.round((Date.now() - sessionStartRef.current) / 1000);
      const res = await apiFetch<{ session: PracticeSessionRecord }>('/api/practice/save', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          scenarioId: scenario.id,
          scenarioTitle: scenario.title,
          jlptLevel: (user.jlptLevel || 'N5') as JlptLevel,
          durationSeconds,
          transcript: transcript.slice(-24),
        }),
      });
      setDebrief(res.session.summary);
      onSessionSaved(res.session);
      flashNotice('Session debrief saved to Notebook.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save session debrief.');
    } finally {
      setSavingDebrief(false);
    }
  }

  function handleInspectScenarioProp() {
    const curated = findCuratedObject(scenario.keyObjectSlug);
    if (curated) {
      onOpenObject({
        slug: curated.slug,
        labelJp: curated.japaneseLabel,
        reading: curated.reading,
        romaji: curated.romaji,
        meaning: curated.meaning,
        etiquetteTip: curated.etiquetteTip,
      });
    } else {
      onOpenObject({
        slug: scenario.keyObjectSlug,
        labelJp: scenario.title,
        reading: '',
        romaji: scenario.keyObjectSlug,
        meaning: scenario.title,
        etiquetteTip: scenario.hints[0] || '',
      });
    }
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-5 py-8 md:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4DFD3] pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
            Speaking Studio · Live Voice & Turn-by-Turn Coaching
          </p>
          <h1 className="mt-1 font-display text-[32px] font-medium tracking-[-0.02em] text-[#1F242B]">
            Practice natural conversation
          </h1>
        </div>

        {/* Mode Segmented Toggle */}
        <div className="flex rounded-md border border-[#E4DFD3] bg-white p-1">
          <button
            type="button"
            onClick={() => {
              stopLiveSession();
              setMode('turn');
            }}
            className={`rounded px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
              mode === 'turn' ? 'bg-[#2E4057] text-white' : 'text-[#5B6068] hover:text-[#1F242B]'
            }`}
          >
            Turn-by-Turn Coach
          </button>
          <button
            type="button"
            onClick={() => {
              stopRecordingCleanup();
              setMode('live');
            }}
            className={`inline-flex items-center gap-1.5 rounded px-3.5 py-1.5 text-[13px] font-medium transition-colors ${
              mode === 'live' ? 'bg-[#2E4057] text-white' : 'text-[#5B6068] hover:text-[#1F242B]'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Live Conversation
          </button>
        </div>
      </div>

      {/* Scenario Selector Strip */}
      <div className="flex gap-3 overflow-x-auto pb-1">
        {SPEAKING_SCENARIOS.map((item) => {
          const active = item.id === scenarioId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                stopLiveSession();
                setScenarioId(item.id);
              }}
              className={`min-w-[220px] shrink-0 rounded-lg border p-3.5 text-left transition-colors ${
                active
                  ? 'border-[#2E4057] bg-white'
                  : 'border-[#E4DFD3] bg-[#FBF9F4] hover:border-[#2E4057]/50'
              }`}
            >
              <p className="font-mono text-[11px] text-[#5B6068]">
                {item.levelRange} · {item.defaultRegister}
              </p>
              <p className="mt-1 text-[14px] font-medium text-[#1F242B]">{item.title}</p>
            </button>
          );
        })}
      </div>

      {/* Main Split: 3D Audio Stage + Interactive Transcript & Coach */}
      <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
        {/* Left: Reactive 3D Japanese Room + Controls */}
        <div className="space-y-4 lg:col-span-5">
          <div className="overflow-hidden rounded-lg border border-[#E4DFD3] bg-[#F2EEE4]">
            <div className="h-[310px] w-full">
              <SpeakingStageScene
                theme={scenario.theme}
                register={register}
                userAmplitude={userAmplitude}
                senseiAmplitude={senseiAmplitude}
                isLiveActive={liveConnected || recording}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4DFD3] bg-white px-4 py-3">
              <span className="font-mono text-[11.5px] text-[#5B6068]">
                {scenario.theme} room · {register}
              </span>
              <button
                type="button"
                onClick={handleInspectScenarioProp}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#2E4057] hover:text-[#B83B2D]"
              >
                <Box className="h-3.5 w-3.5" />
                Inspect prop in 3D
              </button>
            </div>
          </div>

          {/* Voice Settings */}
          <div className="washi-sheet space-y-4 p-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                  Register
                </label>
                <select
                  value={register}
                  onChange={(e) => setRegister(e.target.value as RegisterKey)}
                  className="mt-1 w-full rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-2.5 py-1.5 text-[13px] text-[#1F242B]"
                >
                  <option value="casual">Casual (タメ口)</option>
                  <option value="polite">Polite (です/ます)</option>
                  <option value="keigo">Keigo (敬語)</option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-[11px] uppercase tracking-[0.06em] text-[#5B6068]">
                  Pace
                </label>
                <select
                  value={pace}
                  onChange={(e) => setPace(e.target.value as SpeechPace)}
                  className="mt-1 w-full rounded-md border border-[#E4DFD3] bg-[#F9F7F2] px-2.5 py-1.5 text-[13px] text-[#1F242B]"
                >
                  <option value="slow">Gentle / Slow</option>
                  <option value="natural">Natural</option>
                  <option value="native">Native Speed</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4DFD3] pt-3">
              <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-[#5B6068]">
                <input
                  type="checkbox"
                  checked={showSubtitles}
                  onChange={(e) => setShowSubtitles(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#2E4057]"
                />
                Show transcript
              </label>
              <button
                type="button"
                onClick={() => setShowHints((v) => !v)}
                className="inline-flex items-center gap-1 text-[13px] font-medium text-[#2E4057] hover:text-[#B83B2D]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                {showHints ? 'Hide hints' : 'Phrasing hints'}
              </button>
            </div>

            {showHints ? (
              <ul className="space-y-1.5 rounded-md bg-[#F9F7F2] p-3 text-[12.5px] text-[#1F242B]">
                {scenario.hints.map((h, i) => (
                  <li key={i}>• {h}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>

        {/* Right: Transcript, Coaching Breakdown, Voice Controls */}
        <div className="space-y-5 lg:col-span-7">
          {error ? (
            <div className="rounded-md border border-[#B83B2D]/35 bg-[#F9EAE8] px-4 py-2.5 text-[13px] text-[#7D241A]">
              {error}
            </div>
          ) : null}
          {notice ? (
            <div className="rounded-md border border-[#3B6E5C]/30 bg-[#EEF4F1] px-4 py-2.5 text-[13px] text-[#275142]">
              {notice}
            </div>
          ) : null}

          {/* Conversation Ledger */}
          <div className="washi-sheet p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4DFD3] pb-3">
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5B6068]">
                {scenario.title} · {transcript.length} turns
              </p>
              <button
                type="button"
                disabled={savingDebrief || transcript.length < 2}
                onClick={handleSaveDebrief}
                className="rounded-md border border-[#E4DFD3] px-3 py-1 text-[12.5px] font-medium text-[#2E4057] hover:border-[#2E4057] disabled:opacity-50"
              >
                {savingDebrief ? 'Summarizing...' : 'End & Save Debrief'}
              </button>
            </div>

            {showSubtitles ? (
              <div className="max-h-[320px] space-y-4 overflow-y-auto py-4">
                {transcript.map((turn, idx) => (
                  <div
                    key={`${idx}-${turn.timestamp}`}
                    className={`flex flex-col ${turn.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.06em] text-[#5B6068]">
                      {turn.role === 'user' ? 'You' : 'Sensei'}
                    </p>
                    <div
                      className={`mt-1 max-w-[88%] rounded-lg px-4 py-2.5 text-[14.5px] ${
                        turn.role === 'user'
                          ? 'bg-[#2E4057] text-white'
                          : 'border border-[#E4DFD3] bg-[#F9F7F2] text-[#1F242B]'
                      }`}
                    >
                      <p className="font-jp leading-relaxed">{turn.japanese}</p>
                      {turn.romaji ? (
                        <p
                          className={`mt-0.5 font-mono text-[11.5px] ${
                            turn.role === 'user' ? 'text-white/75' : 'text-[#5B6068]'
                          }`}
                        >
                          {turn.romaji}
                        </p>
                      ) : null}
                      {turn.english ? (
                        <p
                          className={`mt-1 text-[12.5px] ${
                            turn.role === 'user' ? 'text-white/85' : 'text-[#5B6068]'
                          }`}
                        >
                          {turn.english}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-[13.5px] text-[#5B6068]">
                Transcript hidden for pure listening immersion.
              </div>
            )}

            {/* Live or Turn-by-Turn Action Bar */}
            {mode === 'live' ? (
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E4DFD3] pt-4">
                <p className="text-[13.5px] text-[#5B6068]">
                  {liveStatus || 'Start hands-free live voice conversation with Sensei.'}
                </p>
                {liveConnected ? (
                  <button
                    type="button"
                    onClick={stopLiveSession}
                    className="inline-flex items-center gap-2 rounded-md bg-[#B83B2D] px-5 py-2.5 text-[13.5px] font-medium text-white hover:bg-[#9E3125]"
                  >
                    <Square className="h-4 w-4" />
                    End Live Call
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startLiveSession}
                    className="inline-flex items-center gap-2 rounded-md bg-[#2E4057] px-5 py-2.5 text-[13.5px] font-medium text-white hover:bg-[#223144]"
                  >
                    <Mic className="h-4 w-4" />
                    Start Live Voice
                  </button>
                )}
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!typedInput.trim()) return;
                  submitTurn({ textInput: typedInput.trim() });
                }}
                className="flex flex-wrap items-center gap-2.5 border-t border-[#E4DFD3] pt-4"
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={toggleRecordTurn}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-md px-4 py-2.5 text-[13.5px] font-medium transition-colors disabled:opacity-55 ${
                    recording
                      ? 'bg-[#B83B2D] text-white'
                      : 'bg-[#2E4057] text-white hover:bg-[#223144]'
                  }`}
                >
                  {recording ? (
                    <>
                      <MicOff className="h-4 w-4" />
                      Stop & Send
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" />
                      {busy ? 'Coaching...' : 'Speak'}
                    </>
                  )}
                </button>
                <input
                  type="text"
                  value={typedInput}
                  onChange={(e) => setTypedInput(e.target.value)}
                  placeholder="Or type your Japanese / romaji reply..."
                  className="min-w-[200px] flex-1 rounded-md border border-[#E4DFD3] bg-white px-3.5 py-2.5 text-[14px] text-[#1F242B] outline-none focus:border-[#2E4057]"
                />
                <button
                  type="submit"
                  disabled={busy || !typedInput.trim()}
                  aria-label="Send reply"
                  className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-md border border-[#E4DFD3] bg-white text-[#2E4057] hover:border-[#2E4057] disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>

          {/* Coaching Breakdown Card */}
          {latestCoaching ? (
            <div className="washi-sheet space-y-3 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#9A6B26]">
                  Sensei Coaching Note
                </p>
                <div className="flex items-center gap-2">
                  {latestCoaching.replyAudioBase64 ? (
                    <button
                      type="button"
                      onClick={() =>
                        playBase64Audio(
                          latestCoaching.replyAudioBase64!,
                          latestCoaching.replyAudioMime || 'audio/wav',
                          (amp) => setSenseiAmplitude(amp)
                        )
                      }
                      className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#2E4057] hover:text-[#B83B2D]"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Replay
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      onSaveNotebook({
                        category: 'nuance',
                        japanese: latestCoaching.naturalUpgrade || latestCoaching.replyJapanese,
                        reading: '',
                        romaji: latestCoaching.replyRomaji,
                        meaning: latestCoaching.replyEnglish,
                        register,
                        culturalTip: latestCoaching.culturalTip,
                        sourceLabel: scenario.title,
                      })
                        .then(() => flashNotice('Saved phrase to Notebook.'))
                        .catch((err) =>
                          setError(err instanceof Error ? err.message : 'Sign in to save.')
                        )
                    }
                    className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#2E4057] hover:text-[#B83B2D]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Save phrase
                  </button>
                </div>
              </div>

              {latestCoaching.naturalUpgrade ? (
                <div className="rounded-md bg-[#F9F7F2] p-3">
                  <p className="font-mono text-[10.5px] uppercase text-[#3B6E5C]">
                    More natural upgrade
                  </p>
                  <p className="mt-1 font-jp text-[16px] font-medium text-[#1F242B]">
                    {latestCoaching.naturalUpgrade}
                  </p>
                </div>
              ) : null}

              <div className="grid grid-cols-1 gap-3 text-[13px] md:grid-cols-2">
                <div>
                  <p className="font-mono text-[10.5px] uppercase text-[#5B6068]">Politeness</p>
                  <p className="mt-0.5 text-[#1F242B]">{latestCoaching.politenessCheck}</p>
                </div>
                <div>
                  <p className="font-mono text-[10.5px] uppercase text-[#5B6068]">Grammar</p>
                  <p className="mt-0.5 text-[#1F242B]">{latestCoaching.grammarNote}</p>
                </div>
              </div>

              <p className="border-t border-[#E4DFD3] pt-2.5 text-[13px] text-[#5B6068]">
                <span className="font-medium text-[#9A6B26]">Culture: </span>
                {latestCoaching.culturalTip}
              </p>
              {latestCoaching.aizuchiSuggestion ? (
                <p className="text-[12.5px] text-[#5B6068]">
                  Try natural backchanneling: <span className="font-jp text-[#1F242B]">{latestCoaching.aizuchiSuggestion}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          {/* Post-session Debrief */}
          {debrief ? (
            <div className="washi-sheet space-y-3 p-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#3B6E5C]">
                Saved Session Debrief
              </p>
              <p className="text-[14px] text-[#1F242B]">{debrief.overallNote}</p>
              <div className="grid grid-cols-1 gap-4 pt-1 text-[13px] md:grid-cols-2">
                <div>
                  <p className="font-medium text-[#3B6E5C]">Strengths</p>
                  <ul className="mt-1 space-y-1 text-[#1F242B]">
                    {debrief.strengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium text-[#B83B2D]">Upgrades to practice</p>
                  <ul className="mt-1 space-y-1 text-[#1F242B]">
                    {debrief.upgrades.map((u, i) => (
                      <li key={i}>• {u}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <p className="border-t border-[#E4DFD3] pt-2.5 text-[13px] text-[#9A6B26]">
                {debrief.culturalTakeaway}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
