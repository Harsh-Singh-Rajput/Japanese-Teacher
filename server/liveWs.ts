import type { Server } from 'http';
import { Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import { liveAi } from './gemini';
import { ENV } from './env';
import { SPEAKING_SCENARIOS } from '../src/shared/curriculum';

export function attachLiveVoiceWebSocket(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/api/voice/live' });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    const reqUrl = new URL(req.url || '/api/voice/live', 'http://localhost');
    const scenarioId = reqUrl.searchParams.get('scenarioId') || 'cafe_konbini';
    const level = reqUrl.searchParams.get('level') || 'N5';
    const register = reqUrl.searchParams.get('register') || 'polite';
    const pace = reqUrl.searchParams.get('pace') || 'natural';

    if (!ENV.GEMINI_API_KEY) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          message: 'GEMINI_API_KEY is not configured. Check Settings > Secrets.',
        })
      );
      clientWs.close();
      return;
    }

    const scenario =
      SPEAKING_SCENARIOS.find((s) => s.id === scenarioId) || SPEAKING_SCENARIOS[0];

    const paceNote =
      pace === 'slow'
        ? 'Speak slowly and clearly with gentle pauses suited for learners.'
        : pace === 'native'
          ? 'Speak at authentic native Tokyo conversation speed.'
          : 'Speak at a warm, relaxed everyday conversation pace.';

    const systemInstruction = [
      scenario.systemRole,
      `Target learner JLPT level: ${level}. Preferred register: ${register}.`,
      paceNote,
      'Begin the conversation in natural Japanese with a friendly short greeting matching the scenario.',
      'Give natural aizuchi backchanneling, and if the learner hesitates or asks in English, briefly help them rephrase into natural Japanese before staying in role.',
      'Keep each spoken turn concise (1–2 sentences) so the learner speaks frequently.',
    ].join(' ');

    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosed = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (!isClosed && clientWs.readyState === 1) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      liveSession = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const sc = message.serverContent;
            if (sc?.inputTranscription?.text) {
              sendSafe({
                type: 'inputTranscript',
                text: sc.inputTranscription.text,
              });
            }
            if (sc?.outputTranscription?.text) {
              sendSafe({
                type: 'outputTranscript',
                text: sc.outputTranscription.text,
              });
            }
            for (const part of sc?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendSafe({
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }
            if (sc?.interrupted) {
              sendSafe({ type: 'interrupted' });
            }
            if (sc?.turnComplete) {
              sendSafe({ type: 'turnComplete' });
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : 'Live voice stream error.';
            sendSafe({ type: 'error', message: msg });
          },
          onclose: () => {
            sendSafe({ type: 'closed' });
          },
        },
      });

      sendSafe({
        type: 'ready',
        scenarioTitle: scenario.title,
      });

      // Trigger natural opening line from Sensei
      liveSession.sendRealtimeInput({
        text: `Start the role-play naturally right now with your opening Japanese line.`,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not start Gemini Live voice session.';
      sendSafe({ type: 'error', message: msg });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!liveSession || isClosed) return;
      try {
        const parsed = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          text?: string;
        };
        if (parsed.type === 'audio' && parsed.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: parsed.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (parsed.type === 'text' && parsed.text) {
          liveSession.sendRealtimeInput({ text: parsed.text });
        }
      } catch {
        // Ignore malformed frame
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      try {
        liveSession?.close();
      } catch {
        // ignore close errors
      }
      liveSession = null;
    });
  });

  return wss;
}
