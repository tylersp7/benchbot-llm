/**
 * Audio Summary Player
 *
 * A component that generates and plays text-to-speech summaries
 * of dashboard metrics using OpenAI's TTS API.
 */

import React, { useState, useRef, useCallback } from 'react';

type Voice = 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer';

interface AudioSummaryResponse {
  ok: boolean;
  id: string;
  text: string;
  audio: string; // base64
  mimeType: string;
  durationSeconds: number;
  voice: Voice;
  speed: number;
}

interface VoiceOption {
  id: Voice;
  name: string;
  description: string;
}

const VOICE_OPTIONS: VoiceOption[] = [
  { id: 'nova', name: 'Nova', description: 'Warm and professional' },
  { id: 'alloy', name: 'Alloy', description: 'Neutral and balanced' },
  { id: 'echo', name: 'Echo', description: 'Clear and articulate' },
  { id: 'fable', name: 'Fable', description: 'Expressive storyteller' },
  { id: 'onyx', name: 'Onyx', description: 'Deep and authoritative' },
  { id: 'shimmer', name: 'Shimmer', description: 'Soft and gentle' },
];

export interface AudioSummaryPlayerProps {
  className?: string;
  compact?: boolean;
}

export const AudioSummaryPlayer: React.FC<AudioSummaryPlayerProps> = ({
  className = '',
  compact = false,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [audioData, setAudioData] = useState<AudioSummaryResponse | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [selectedVoice, setSelectedVoice] = useState<Voice>('nova');
  const [speed, setSpeed] = useState(1.0);
  const [showSettings, setShowSettings] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const progressInterval = useRef<NodeJS.Timeout | null>(null);

  const generateSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    setAudioData(null);
    setProgress(0);

    try {
      const response = await fetch('/api/audio-summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice: selectedVoice, speed }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to generate audio');
      }

      setAudioData(data);

      // Create audio element from base64
      const audioBlob = base64ToBlob(data.audio, data.mimeType);
      const audioUrl = URL.createObjectURL(audioBlob);

      if (audioRef.current) {
        audioRef.current.src = audioUrl;
        audioRef.current.load();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [selectedVoice, speed]);

  const togglePlayback = useCallback(() => {
    if (!audioRef.current || !audioData) return;

    if (isPlaying) {
      audioRef.current.pause();
      if (progressInterval.current) {
        clearInterval(progressInterval.current);
      }
    } else {
      audioRef.current.play();
      progressInterval.current = setInterval(() => {
        if (audioRef.current) {
          const pct = (audioRef.current.currentTime / audioRef.current.duration) * 100;
          setProgress(isNaN(pct) ? 0 : pct);
        }
      }, 100);
    }
    setIsPlaying(!isPlaying);
  }, [isPlaying, audioData]);

  const handleEnded = useCallback(() => {
    setIsPlaying(false);
    setProgress(100);
    if (progressInterval.current) {
      clearInterval(progressInterval.current);
    }
  }, []);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  if (compact) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <button
          onClick={audioData ? togglePlayback : generateSummary}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-md
                     bg-indigo-50 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50
                     transition-colors"
          aria-label={loading ? 'Generating audio...' : audioData ? (isPlaying ? 'Pause' : 'Play') : 'Generate audio summary'}
        >
          {loading ? (
            <LoadingSpinner />
          ) : audioData ? (
            isPlaying ? <PauseIcon /> : <PlayIcon />
          ) : (
            <SpeakerIcon />
          )}
          {loading ? 'Generating...' : audioData ? (isPlaying ? 'Pause' : 'Listen') : 'Audio Summary'}
        </button>

        <audio ref={audioRef} onEnded={handleEnded} className="hidden" />
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-lg border border-gray-200 p-4 ${className}`}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-medium text-gray-900 flex items-center gap-2">
          <SpeakerIcon className="w-4 h-4 text-indigo-600" />
          Audio Summary
        </h3>
        <button
          onClick={() => setShowSettings(!showSettings)}
          className="text-gray-400 hover:text-gray-600 p-1"
          aria-label="Toggle settings"
        >
          <SettingsIcon className="w-4 h-4" />
        </button>
      </div>

      {showSettings && (
        <div className="mb-4 p-3 bg-gray-50 rounded-md space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Voice</label>
            <select
              value={selectedVoice}
              onChange={(e) => setSelectedVoice(e.target.value as Voice)}
              className="w-full text-sm rounded-md border-gray-300 focus:ring-indigo-500 focus:border-indigo-500"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} - {v.description}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Speed: {speed.toFixed(1)}x
            </label>
            <input
              type="range"
              min="0.5"
              max="2.0"
              step="0.1"
              value={speed}
              onChange={(e) => setSpeed(parseFloat(e.target.value))}
              className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
            />
          </div>
        </div>
      )}

      {error && (
        <div className="mb-3 p-2 bg-red-50 border border-red-200 rounded text-sm text-red-600">
          {error}
        </div>
      )}

      {audioData ? (
        <div className="space-y-3">
          {/* Progress bar */}
          <div className="h-1 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3">
            <button
              onClick={togglePlayback}
              className="flex items-center justify-center w-10 h-10 rounded-full bg-indigo-600
                         text-white hover:bg-indigo-700 transition-colors"
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <PauseIcon className="w-5 h-5" /> : <PlayIcon className="w-5 h-5" />}
            </button>

            <div className="flex-1">
              <p className="text-xs text-gray-500">
                {formatDuration(audioData.durationSeconds)} • {audioData.voice} • {audioData.speed}x
              </p>
            </div>

            <button
              onClick={generateSummary}
              disabled={loading}
              className="text-sm text-indigo-600 hover:text-indigo-700 font-medium"
            >
              Regenerate
            </button>
          </div>

          {/* Transcript */}
          <details className="text-xs">
            <summary className="cursor-pointer text-gray-500 hover:text-gray-700">
              View transcript
            </summary>
            <p className="mt-2 text-gray-600 leading-relaxed">{audioData.text}</p>
          </details>
        </div>
      ) : (
        <button
          onClick={generateSummary}
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-md
                     bg-indigo-600 text-white font-medium hover:bg-indigo-700
                     disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? (
            <>
              <LoadingSpinner />
              Generating summary...
            </>
          ) : (
            <>
              <SpeakerIcon className="w-5 h-5" />
              Generate Audio Summary
            </>
          )}
        </button>
      )}

      <audio ref={audioRef} onEnded={handleEnded} className="hidden" />
    </div>
  );
};

// Utility: Convert base64 to Blob
function base64ToBlob(base64: string, mimeType: string): Blob {
  const byteCharacters = atob(base64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type: mimeType });
}

// Icons
const SpeakerIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
  </svg>
);

const PlayIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M8 5v14l11-7z" />
  </svg>
);

const PauseIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
  </svg>
);

const SettingsIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

const LoadingSpinner: React.FC = () => (
  <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
    <path className="opacity-75" fill="currentColor"
      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
  </svg>
);

export default AudioSummaryPlayer;
