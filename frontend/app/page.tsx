'use client';

import { useState, useRef, useEffect } from 'react';
import { 
  Play, Square, Scissors, Upload, Share2, 
  Download, Eye, X, Check,
  Pause, RotateCcw, Link, Video,
  Zap, Sparkles, Lock, Cloud, Clock
} from 'lucide-react';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

interface VideoData {
  id: string;
  shareId: string;
  shareUrl: string;
  storageUrl: string;
  duration: number;
  status: string;
}

export default function ScreenRecorder() {
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [mediaStream, setMediaStream] = useState<MediaStream | null>(null);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string>('');
  const [recordingDuration, setRecordingDuration] = useState(0);
  
  const [videoData, setVideoData] = useState<VideoData | null>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [isTrimming, setIsTrimming] = useState(false);
  const [trimmedVideoUrl, setTrimmedVideoUrl] = useState<string>('');
  
  const [uploading, setUploading] = useState(false);
  const [shareLink, setShareLink] = useState<string>('');
  
  const [activeTab, setActiveTab] = useState<'record' | 'trim' | 'share'>('record');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const timerRef = useRef<NodeJS.Timeout>();
  const chunksRef = useRef<Blob[]>([]);
  
  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type });
  };
  
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { 
          frameRate: 30,
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: true
      });
      
      const recorder = new MediaRecorder(stream, {
        mimeType: 'video/webm;codecs=vp9',
        videoBitsPerSecond: 8000000
      });
      
      chunksRef.current = [];
      
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };
      
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
        setRecordedBlob(blob);
        
        if (videoRef.current) {
          videoRef.current.src = url;
          videoRef.current.onloadedmetadata = () => {
            const duration = videoRef.current!.duration;
            setVideoDuration(duration);
            setTrimEnd(duration);
          };
        }
        
        stream.getTracks().forEach(track => track.stop());
        setActiveTab('trim');
        showToast('Recording saved! Ready to trim.', 'success');
      };
      
      recorder.start(100);
      setMediaRecorder(recorder);
      setMediaStream(stream);
      setRecording(true);
      setRecordingDuration(0);
      
      timerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 0.1);
      }, 100);
      
      showToast('Recording started - Share your screen when ready', 'info');
    } catch (error) {
      showToast('Recording permission denied or failed', 'error');
    }
  };
  
  const stopRecording = () => {
    if (mediaRecorder && recording) {
      mediaRecorder.stop();
      setRecording(false);
      setPaused(false);
      if (timerRef.current) clearInterval(timerRef.current);
      mediaStream?.getTracks().forEach(track => track.stop());
    }
  };
  
  const pauseRecording = () => {
    if (mediaRecorder && recording && !paused) {
      mediaRecorder.pause();
      setPaused(true);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  };
  
  const resumeRecording = () => {
    if (mediaRecorder && recording && paused) {
      mediaRecorder.resume();
      setPaused(false);
      timerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 0.1);
      }, 100);
    }
  };
  
  const uploadVideo = async () => {
    if (!recordedBlob) return;
    
    setUploading(true);
    
    try {
      const formData = new FormData();
      formData.append('video', recordedBlob, `recording-${Date.now()}.webm`);
      
      const response = await fetch(`${API_BASE_URL}/videos/upload`, {
        method: 'POST',
        body: formData,
      });
      
      if (!response.ok) {
        throw new Error('Upload failed');
      }
      
      const result = await response.json();
      
      setVideoData({
        id: result.data.id,
        shareId: result.data.shareId,
        shareUrl: result.data.shareUrl,
        storageUrl: result.data.storageUrl,
        duration: result.data.duration,
        status: 'ready'
      });
      
      setShareLink(result.data.storageUrl);
      setActiveTab('share');
      
      showToast('Video uploaded successfully!', 'success');
    } catch (error) {
      showToast('Upload failed. Please try again.', 'error');
    } finally {
      setUploading(false);
    }
  };
  
  const handleTrim = async () => {
    if (!videoData) {
      await uploadVideo();
      return;
    }
    
    if (trimStart >= trimEnd) {
      showToast('Invalid trim range', 'error');
      return;
    }
    
    setIsTrimming(true);
    
    try {
      const response = await fetch(`${API_BASE_URL}/videos/${videoData.id}/trim`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          trimStart,
          trimEnd,
        }),
      });
      
      if (!response.ok) {
        throw new Error('Trim failed');
      }
      
      const result = await response.json();
      setTrimmedVideoUrl(result.data.url);
      
      if (previewVideoRef.current) {
        previewVideoRef.current.src = result.data.url;
      }
      
      showToast('Video trimmed successfully!', 'success');
    } catch (error) {
      showToast('Failed to trim video. Please try again.', 'error');
    } finally {
      setIsTrimming(false);
    }
  };
  
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };
  
  const resetAll = () => {
    stopRecording();
    setRecordedUrl('');
    setRecordedBlob(null);
    setVideoData(null);
    setTrimmedVideoUrl('');
    setShareLink('');
    setActiveTab('record');
    showToast('All reset - ready for new recording', 'info');
  };
  
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  
  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
      if (trimmedVideoUrl) URL.revokeObjectURL(trimmedVideoUrl);
    };
  }, []);
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50 text-gray-900 p-4 md:p-8">
      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-6 py-4 rounded-xl shadow-2xl transform transition-all duration-300 ${
          toast.type === 'success' 
            ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 text-white' 
            : toast.type === 'error'
            ? 'bg-gradient-to-r from-rose-500 to-rose-600 text-white'
            : 'bg-gradient-to-r from-blue-500 to-blue-600 text-white'
        }`}>
          <div className="flex items-center space-x-3">
            {toast.type === 'success' ? (
              <Check className="w-5 h-5" />
            ) : toast.type === 'error' ? (
              <X className="w-5 h-5" />
            ) : (
              <Sparkles className="w-5 h-5" />
            )}
            <span className="font-medium">{toast.message}</span>
          </div>
        </div>
      )}
      
      <div className="max-w-7xl mx-auto">
        <header className="mb-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center space-x-3 mb-2">
                <div className="p-2 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl shadow-lg">
                  <Video className="w-6 h-6 text-white" />
                </div>
                <h1 className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                  ScreenFlow Pro
                </h1>
                <span className="px-3 py-1 bg-gradient-to-r from-blue-100 to-purple-100 text-blue-700 rounded-full text-sm font-semibold">
                  Production
                </span>
              </div>
              <p className="text-gray-600">Record, edit, and share professional screen recordings</p>
            </div>
            
            <div className="flex items-center space-x-3">
              <button
                onClick={resetAll}
                className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-all flex items-center space-x-2 text-gray-700"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        </header>
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1 space-y-8">
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl p-4 shadow-lg border border-gray-200">
                <div className="flex items-center space-x-3">
                  <div className="p-2 bg-blue-100 rounded-lg">
                    <Clock className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Duration</p>
                    <p className="text-xl font-bold text-gray-900">
                      {formatTime(recordingDuration)}
                    </p>
                  </div>
                </div>
              </div>
              
              <div className="bg-white rounded-2xl p-4 shadow-lg border border-gray-200">
                <div className="flex items-center space-x-3">
                  <div className="p-2 bg-purple-100 rounded-lg">
                    <Cloud className="w-5 h-5 text-purple-600" />
                  </div>
                  <div>
                    <p className="text-sm text-gray-500">Status</p>
                    <p className={`text-xl font-bold ${
                      recording 
                        ? paused 
                          ? 'text-yellow-600' 
                          : 'text-red-600'
                        : videoData
                        ? 'text-green-600'
                        : 'text-gray-600'
                    }`}>
                      {recording ? (paused ? 'Paused' : 'Live') : videoData ? 'Ready' : 'Idle'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
            
            <div className="bg-white rounded-2xl p-1 shadow-lg border border-gray-200">
              <nav className="flex space-x-1">
                {(['record', 'trim', 'share'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    disabled={tab !== 'record' && !recordedBlob}
                    className={`flex-1 py-4 px-4 rounded-xl text-sm font-medium transition-all duration-300 ${
                      activeTab === tab
                        ? 'bg-gradient-to-r from-blue-50 to-blue-100 text-blue-700 border border-blue-200 shadow-inner'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed'
                    }`}
                  >
                    <div className="flex flex-col items-center space-y-2">
                      {tab === 'record' && <Play className="w-5 h-5" />}
                      {tab === 'trim' && <Scissors className="w-5 h-5" />}
                      {tab === 'share' && <Share2 className="w-5 h-5" />}
                      <span className="capitalize font-semibold">{tab}</span>
                    </div>
                  </button>
                ))}
              </nav>
            </div>
            
            {activeTab === 'record' && (
              <div className="bg-white rounded-2xl p-6 shadow-xl border border-gray-200">
                <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center">
                  <div className="p-2 bg-gradient-to-r from-blue-500 to-blue-600 rounded-lg mr-3">
                    <Play className="w-5 h-5 text-white" />
                  </div>
                  Recording Studio
                </h2>
                
                <div className="space-y-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl border border-blue-100">
                      <div>
                        <p className="font-semibold text-gray-900">Screen + Audio</p>
                        <p className="text-sm text-gray-600">1080p • 30fps • Stereo</p>
                      </div>
                      <div className={`w-3 h-3 rounded-full ${recording ? 'bg-red-500 animate-pulse' : 'bg-green-500'}`}></div>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-3">
                    <button
                      onClick={recording ? stopRecording : startRecording}
                      className={`py-4 px-6 rounded-xl font-bold transition-all duration-300 transform hover:scale-[1.02] flex items-center justify-center space-x-3 ${
                        recording
                          ? 'bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 text-white shadow-lg hover:shadow-xl'
                          : 'bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white shadow-lg hover:shadow-xl'
                      }`}
                    >
                      {recording ? (
                        <>
                          <Square className="w-5 h-5" />
                          <span>Stop Recording</span>
                          <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5" />
                          <span>Start Recording</span>
                          <Zap className="w-5 h-5" />
                        </>
                      )}
                    </button>
                    
                    {recording && (
                      <button
                        onClick={paused ? resumeRecording : pauseRecording}
                        className={`py-3 px-6 rounded-xl font-semibold transition-all duration-300 border flex items-center justify-center space-x-2 ${
                          paused
                            ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white border-emerald-600'
                            : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300'
                        }`}
                      >
                        {paused ? (
                          <>
                            <Play className="w-4 h-4" />
                            <span>Resume</span>
                          </>
                        ) : (
                          <>
                            <Pause className="w-4 h-4" />
                            <span>Pause</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  
                  <div className="pt-4 border-t border-gray-200">
                    <div className="space-y-2">
                      <div className="flex items-center text-sm text-gray-600">
                        <Check className="w-4 h-4 text-green-500 mr-2" />
                        <span>Server-side processing</span>
                      </div>
                      <div className="flex items-center text-sm text-gray-600">
                        <Check className="w-4 h-4 text-green-500 mr-2" />
                        <span>Cloud storage backup</span>
                      </div>
                      <div className="flex items-center text-sm text-gray-600">
                        <Check className="w-4 h-4 text-green-500 mr-2" />
                        <span>Direct video sharing</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
            
            {activeTab === 'trim' && recordedUrl && (
              <div className="bg-white rounded-2xl p-6 shadow-xl border border-gray-200">
                <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center">
                  <div className="p-2 bg-gradient-to-r from-purple-500 to-pink-600 rounded-lg mr-3">
                    <Scissors className="w-5 h-5 text-white" />
                  </div>
                  Video Editor
                </h2>
                
                <div className="space-y-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-sm">
                      <div className="text-center">
                        <p className="text-gray-500">Start</p>
                        <p className="font-mono font-bold text-gray-900">{formatTime(trimStart)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-gray-500">Duration</p>
                        <p className="font-mono font-bold text-blue-600">{formatTime(trimEnd - trimStart)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-gray-500">End</p>
                        <p className="font-mono font-bold text-gray-900">{formatTime(trimEnd)}</p>
                      </div>
                    </div>
                    
                    <div className="relative pt-8">
                      <div className="absolute top-0 left-0 right-0 flex justify-between text-xs text-gray-500">
                        <span>0:00</span>
                        <span>{formatTime(videoDuration)}</span>
                      </div>
                      <div className="relative h-8 bg-gray-100 rounded-xl overflow-hidden border border-gray-300">
                        <div className="absolute inset-0 flex">
                          <div
                            className="h-full bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400"
                            style={{ width: `${(trimEnd / videoDuration) * 100}%` }}
                          />
                        </div>
                        <div
                          className="absolute top-0 bottom-0 w-1 bg-white border-2 border-blue-500 shadow-lg rounded-full"
                          style={{ left: `${(trimStart / videoDuration) * 100}%` }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-1 bg-white border-2 border-purple-500 shadow-lg rounded-full"
                          style={{ left: `${(trimEnd / videoDuration) * 100}%` }}
                        />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4 mt-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">Start</label>
                          <input
                            type="range"
                            min="0"
                            max={videoDuration}
                            step="0.1"
                            value={trimStart}
                            onChange={(e) => setTrimStart(parseFloat(e.target.value))}
                            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">End</label>
                          <input
                            type="range"
                            min="0"
                            max={videoDuration}
                            step="0.1"
                            value={trimEnd}
                            onChange={(e) => setTrimEnd(parseFloat(e.target.value))}
                            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <button
                      onClick={handleTrim}
                      disabled={isTrimming || trimStart >= trimEnd}
                      className="w-full py-4 px-6 bg-gradient-to-r from-purple-500 to-pink-600 hover:from-purple-600 hover:to-pink-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl font-bold text-white transition-all duration-300 transform hover:scale-[1.02] shadow-lg hover:shadow-xl flex items-center justify-center space-x-3"
                    >
                      {isTrimming ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Processing on Server...</span>
                        </>
                      ) : (
                        <>
                          <Scissors className="w-5 h-5" />
                          <span>{videoData ? 'Trim Video' : 'Upload & Trim'}</span>
                          <Sparkles className="w-5 h-5" />
                        </>
                      )}
                    </button>
                    
                    {trimmedVideoUrl && (
                      <button
                        onClick={() => {
                          const link = document.createElement('a');
                          link.href = trimmedVideoUrl;
                          link.download = `trimmed-${Date.now()}.webm`;
                          link.click();
                        }}
                        className="w-full py-3 px-6 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 rounded-xl font-semibold text-white transition-all duration-300 flex items-center justify-center space-x-2"
                      >
                        <Download className="w-5 h-5" />
                        <span>Download Trimmed Video</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
            
            {activeTab === 'share' && (
              <div className="bg-white rounded-2xl p-6 shadow-xl border border-gray-200">
                <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center">
                  <div className="p-2 bg-gradient-to-r from-green-500 to-emerald-600 rounded-lg mr-3">
                    <Share2 className="w-5 h-5 text-white" />
                  </div>
                  Share & Distribute
                </h2>
                
                <div className="space-y-6">
                  {shareLink ? (
                    <div className="space-y-6">
                      <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-xl p-5 border border-blue-100">
                        <div className="flex items-center space-x-3 mb-4">
                          <div className="p-2 bg-white rounded-lg shadow-sm">
                            <Link className="w-5 h-5 text-blue-600" />
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900">Public Video Link</p>
                            <p className="text-sm text-gray-600">Direct video file access</p>
                          </div>
                        </div>
                        
                        <div className="space-y-3">
                          <div className="flex space-x-2">
                            <input
                              type="text"
                              value={shareLink}
                              readOnly
                              className="flex-1 bg-white border border-gray-300 rounded-lg px-4 py-3 text-sm font-mono shadow-inner"
                            />
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(shareLink);
                                showToast('Link copied!', 'success');
                              }}
                              className="px-5 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white rounded-lg font-semibold transition-all shadow-lg hover:shadow-xl"
                            >
                              Copy
                            </button>
                          </div>
                        </div>
                      </div>
                      
                      <button
                        onClick={() => window.open(shareLink, '_blank')}
                        className="w-full py-4 px-6 bg-gradient-to-r from-gray-900 to-gray-800 hover:from-black hover:to-gray-900 rounded-xl font-bold text-white transition-all duration-300 transform hover:scale-[1.02] shadow-lg hover:shadow-xl flex items-center justify-center space-x-3"
                      >
                        <Eye className="w-5 h-5" />
                        <span>View Video Directly</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={uploadVideo}
                      disabled={uploading || !recordedBlob}
                      className="w-full py-4 px-6 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl font-bold text-white transition-all duration-300 transform hover:scale-[1.02] shadow-lg hover:shadow-xl flex items-center justify-center space-x-3"
                    >
                      {uploading ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Uploading to Cloud...</span>
                        </>
                      ) : (
                        <>
                          <Cloud className="w-5 h-5" />
                          <span>Upload & Generate Link</span>
                          <Lock className="w-5 h-5" />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
          
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-white rounded-2xl p-6 shadow-xl border border-gray-200">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-gray-900 flex items-center">
                  <div className="p-2 bg-gradient-to-r from-gray-900 to-gray-800 rounded-lg mr-3">
                    <Video className="w-5 h-5 text-white" />
                  </div>
                  Video Preview
                </h2>
                <div className="flex items-center space-x-2">
                  {recordedUrl && (
                    <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
                      {formatTime(videoDuration)}
                    </span>
                  )}
                </div>
              </div>
              
              <div className="aspect-video bg-gradient-to-br from-gray-900 to-black rounded-xl overflow-hidden shadow-2xl border-4 border-gray-900">
                {activeTab === 'trim' && trimmedVideoUrl ? (
                  <video
                    ref={previewVideoRef}
                    src={trimmedVideoUrl}
                    controls
                    className="w-full h-full"
                  />
                ) : recordedUrl ? (
                  <video
                    ref={videoRef}
                    src={recordedUrl}
                    controls
                    className="w-full h-full"
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onLoadedMetadata={(e) => setVideoDuration(e.currentTarget.duration)}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="text-center p-8">
                      <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-2xl">
                        <Video className="w-10 h-10 text-white" />
                      </div>
                      <h3 className="text-xl font-bold text-white mb-2">No Recording Yet</h3>
                      <p className="text-gray-400 mb-6">Start recording to see your screen capture</p>
                      <button
                        onClick={startRecording}
                        className="px-6 py-3 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white rounded-lg font-semibold transition-all shadow-lg hover:shadow-xl"
                      >
                        Start Recording
                      </button>
                    </div>
                  </div>
                )}
              </div>
              
              {recordedUrl && (
                <div className="mt-6 space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Current: <span className="font-mono font-bold text-gray-900">{formatTime(currentTime)}</span></span>
                    <span className="text-gray-600">Duration: <span className="font-mono font-bold text-blue-600">{formatTime(videoDuration)}</span></span>
                  </div>
                  <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden shadow-inner">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 transition-all duration-200"
                      style={{ width: `${(currentTime / videoDuration) * 100}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        
        <footer className="mt-12 pt-8 border-t border-gray-300">
          <div className="flex flex-col md:flex-row justify-between items-center">
            <div className="mb-6 md:mb-0">
              <div className="flex items-center space-x-2 mb-3">
                <div className="p-1 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg">
                  <Video className="w-4 h-4 text-white" />
                </div>
                <span className="font-bold text-gray-900">ScreenFlow Pro</span>
                <span className="text-xs px-2 py-1 bg-gradient-to-r from-blue-100 to-purple-100 text-blue-700 rounded-full">
                  Production v1.0
                </span>
              </div>
              <p className="text-sm text-gray-600">Full-stack screen recording solution</p>
            </div>
            
            <div className="flex items-center space-x-6">
              <div className="text-sm">
                <span className="text-gray-600 mr-2">Backend:</span>
                <span className="font-semibold text-green-600 flex items-center">
                  <div className="w-2 h-2 bg-green-500 rounded-full mr-2 animate-pulse"></div>
                  Connected
                </span>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}