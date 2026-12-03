import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Plus, MessageSquare, LogOut, Trash2, Menu, X, Loader2,
  Pencil, Check, FileText, Sun, Moon, Copy, Mic, MicOff,
  Volume2, Square, Search, Download, Home, History,
  ChevronDown, ArrowRight, Image as ImageIcon, FileUp, Sparkles
} from 'lucide-react';

const API_BASE = window.location.port === '5173' ? 'http://localhost:2130' : '';

const STARTER_PROMPTS = [
  { emoji: '🚀', label: 'Summarize a research paper', prompt: 'Summarize the key findings and methodology of a research paper.' },
  { emoji: '💡', label: 'Brainstorm creative ideas', prompt: 'Brainstorm 5 unique and practical project ideas using AI.' },
  { emoji: '📈', label: 'Explore market trends', prompt: 'Analyze current technology and AI market trends for 2026.' },
  { emoji: '📝', label: 'Draft marketing copy', prompt: 'Draft crisp, engaging marketing copy for a modern AI workspace app.' },
  { emoji: '💻', label: 'Generate Python code', prompt: 'Write clean, well-structured Python code for an async REST API client.' },
  { emoji: '🎯', label: 'Plan a campaign', prompt: 'Create a step-by-step launch campaign plan for a new tech product.' },
];

const API_MODES = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', desc: 'Balanced speed & multimodal' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Lite', desc: 'Fast lightweight responses' },
  { id: 'groq-fast', label: 'Groq Instant', desc: 'Ultra-low latency agent' },
];

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('anova_theme');
    return saved ? saved === 'dark' : true;
  });

  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [formData, setFormData] = useState({ firstName: '', lastName: '', email: '', password: '' });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [chats, setChats] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeChatId, setActiveChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [selectedMode, setSelectedMode] = useState(API_MODES[0]);

  const [editingChatId, setEditingChatId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [isListening, setIsListening] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState(null);

  const socketRef = useRef(null);
  const bottomRef = useRef(null);
  const streamingRef = useRef(false);
  const imageInputRef = useRef(null);
  const docInputRef = useRef(null);
  const recognitionRef = useRef(null);
  const plusMenuRef = useRef(null);
  const modeMenuRef = useRef(null);
  const profileMenuRef = useRef(null);

  useEffect(() => {
    localStorage.setItem('anova_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target)) {
        setPlusMenuOpen(false);
      }
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target)) {
        setModeMenuOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    const savedUser = localStorage.getItem('anova_user');
    if (savedUser) {
      try {
        setUser(JSON.parse(savedUser));
      } catch {
        localStorage.removeItem('anova_user');
      }
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchChats();

    const token = localStorage.getItem('anova_token');
    const socket = io(API_BASE || undefined, {
      withCredentials: true,
      auth: token ? { token } : undefined,
    });

    socket.on('ai-message-chunk', (data) => {
      const chunk = data?.chunk || '';
      if (!chunk) return;

      const isFirstChunk = !streamingRef.current;
      streamingRef.current = true;

      setMessages((prev) => {
        if (isFirstChunk) {
          return [...prev, { role: 'model', content: chunk }];
        }
        const updated = [...prev];
        const last = updated[updated.length - 1];
        if (last && last.role === 'model') {
          updated[updated.length - 1] = { ...last, content: last.content + chunk };
        }
        return updated;
      });
    });

    socket.on('ai-message-response', (data) => {
      const finalText = data?.response || '';
      const targetChatId = data?.chatId;
      const wasStreaming = streamingRef.current;
      streamingRef.current = false;
      setSending(false);

      if (!finalText) return;

      setMessages((prev) => {
        let nextMsgs;
        if (wasStreaming) {
          nextMsgs = [...prev];
          const last = nextMsgs[nextMsgs.length - 1];
          if (last && last.role === 'model') {
            nextMsgs[nextMsgs.length - 1] = { ...last, content: finalText };
          }
        } else {
          nextMsgs = [...prev, { role: 'model', content: finalText }];
        }

        if (targetChatId) {
          setChats((prevChats) =>
            prevChats.map((c) =>
              (c._id || c.id) === targetChatId ? { ...c, messages: nextMsgs } : c
            )
          );
        }
        return nextMsgs;
      });
    });

    socket.on('ai-message-error', (data) => {
      const errMsg = data?.error || 'Assistant failed to respond.';
      streamingRef.current = false;
      setSending(false);
      setMessages((prev) => [...prev, { role: 'model', content: `Error: ${errMsg}` }]);
    });

    socket.on('connect_error', () => {
      streamingRef.current = false;
      setSending(false);
    });

    socketRef.current = socket;
    return () => {
      socket.off('ai-message-chunk');
      socket.off('ai-message-response');
      socket.off('ai-message-error');
      socket.disconnect();
    };
  }, [user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const authHeaders = (isJson = true) => {
    const token = localStorage.getItem('anova_token');
    return {
      ...(isJson ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);

    const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/register';
    const payload =
      authMode === 'login'
        ? { email: formData.email.trim(), password: formData.password }
        : {
            fullName: {
              firstName: formData.firstName.trim(),
              lastName: formData.lastName.trim(),
            },
            email: formData.email.trim(),
            password: formData.password,
          };

    try {
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Authentication failed');

      const userData = data.user || { email: formData.email, fullName: payload.fullName };
      if (data.token) localStorage.setItem('anova_token', data.token);
      localStorage.setItem('anova_user', JSON.stringify(userData));
      setUser(userData);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    window.speechSynthesis?.cancel();
    setProfileMenuOpen(false);
    try {
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
      });
    } catch {}
    localStorage.removeItem('anova_user');
    localStorage.removeItem('anova_token');
    setUser(null);
    setChats([]);
    setMessages([]);
    setActiveChatId(null);
  };

  const fetchChats = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        credentials: 'include',
        headers: authHeaders(),
      });
      if (!res.ok) return;
      const data = await res.json();
      const rawList = Array.isArray(data) ? data : data.chats || [];
      const list = rawList.map((c) => ({ ...c, _id: c._id || c.id }));
      setChats(list);
    } catch {}
  };

  const createNewChat = async (title = 'New Conversation') => {
    try {
      const res = await fetch(`${API_BASE}/api/chat/create`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({ title }),
      });
      const data = await res.json();
      const rawChat = data.chat || data;
      const chatId = rawChat?._id || rawChat?.id;
      if (chatId) {
        const normalizedChat = { ...rawChat, _id: chatId, messages: [] };
        setChats((prev) => [normalizedChat, ...prev]);
        setActiveChatId(chatId);
        setMessages([]);
        setDrawerOpen(false);
        return chatId;
      }
    } catch {}
    return null;
  };

  const goHome = () => {
    window.speechSynthesis?.cancel();
    setSpeakingIdx(null);
    setActiveChatId(null);
    setMessages([]);
    setSelectedFile(null);
    setDrawerOpen(false);
    setProfileMenuOpen(false);
  };

  const selectChat = (chatId, list = chats) => {
    window.speechSynthesis?.cancel();
    setSpeakingIdx(null);
    setActiveChatId(chatId);
    setDrawerOpen(false);
    const found = list.find((c) => (c._id || c.id) === chatId);
    setMessages(found?.messages || []);
  };

  const startRename = (e, chat) => {
    e.stopPropagation();
    setEditingChatId(chat._id || chat.id);
    setEditTitle(chat.title || 'Untitled Chat');
  };

  const saveRename = async (e, chatId) => {
    e?.stopPropagation();
    const trimmed = editTitle.trim();
    setEditingChatId(null);
    if (!trimmed) return;

    try {
      const res = await fetch(`${API_BASE}/api/chat/${chatId}`, {
        method: 'PUT',
        credentials: 'include',
        headers: authHeaders(),
        body: JSON.stringify({ title: trimmed }),
      });
      if (res.ok) {
        setChats((prev) =>
          prev.map((c) => ((c._id || c.id) === chatId ? { ...c, title: trimmed } : c))
        );
      }
    } catch {}
  };

  const deleteChat = async (e, chatId) => {
    e.stopPropagation();
    try {
      await fetch(`${API_BASE}/api/chat/${chatId}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: authHeaders(),
      });
      setChats((prev) => prev.filter((c) => (c._id || c.id) !== chatId));
      if (activeChatId === chatId) {
        setActiveChatId(null);
        setMessages([]);
      }
    } catch {}
  };

  const handleCopy = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  const toggleVoiceInput = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    recognition.start();
  };

  const toggleSpeak = (text, idx) => {
    if (!window.speechSynthesis) return;
    if (speakingIdx === idx) {
      window.speechSynthesis.cancel();
      setSpeakingIdx(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/[#*`]/g, ''));
    utterance.onend = () => setSpeakingIdx(null);
    setSpeakingIdx(idx);
    window.speechSynthesis.speak(utterance);
  };

  const exportChat = () => {
    if (messages.length === 0) return;
    const title = chats.find((c) => (c._id || c.id) === activeChatId)?.title || 'AnovaAi-Chat';
    const content = messages
      .map((m) => `### ${m.role === 'user' ? 'You' : 'AnovaAi'}\n${m.content}\n`)
      .join('\n---\n\n');
    const blob = new Blob([`# ${title}\n\n${content}`], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) setSelectedFile(file);
    setPlusMenuOpen(false);
    e.target.value = '';
  };

  const sendMessage = async (e, customText = null) => {
    if (e) e.preventDefault();
    const text = (customText !== null ? customText : input).trim();
    const fileToUpload = selectedFile;
    if ((!text && !fileToUpload) || sending) return;

    setInput('');
    setSelectedFile(null);
    setSending(true);
    streamingRef.current = false;

    let chatId = activeChatId;
    if (!chatId) {
      const initialTitle = text ? text.slice(0, 32) : fileToUpload.name.slice(0, 32);
      chatId = await createNewChat(initialTitle);
    }

    if (fileToUpload) {
      const displayMsg = text ? `[Attached: ${fileToUpload.name}]\n${text}` : `Attached: ${fileToUpload.name}`;
      const userMsg = { role: 'user', content: displayMsg };

      setMessages((prev) => {
        const updated = [...prev, userMsg];
        if (chatId) {
          setChats((prevChats) =>
            prevChats.map((c) => ((c._id || c.id) === chatId ? { ...c, messages: updated } : c))
          );
        }
        return updated;
      });

      try {
        const fd = new FormData();
        fd.append('files', fileToUpload);
        if (text) fd.append('msg', text);
        if (chatId) fd.append('chatId', chatId);

        const res = await fetch(`${API_BASE}/api/chat/upload-files`, {
          method: 'POST',
          credentials: 'include',
          headers: authHeaders(false),
          body: fd,
        });

        const result = await res.json();
        if (!res.ok) throw new Error(result.msg || result.message || 'File analysis failed');

        const aiReply =
          result?.data?.content?.response ||
          result?.data?.message ||
          'File analyzed successfully.';

        setMessages((prev) => {
          const updated = [...prev, { role: 'model', content: aiReply }];
          if (chatId) {
            setChats((prevChats) =>
              prevChats.map((c) => ((c._id || c.id) === chatId ? { ...c, messages: updated } : c))
            );
          }
          return updated;
        });
      } catch (err) {
        setMessages((prev) => [...prev, { role: 'model', content: `Error: ${err.message}` }]);
      } finally {
        setSending(false);
      }
      return;
    }

    const userMsg = { role: 'user', content: text };
    setMessages((prev) => {
      const updated = [...prev, userMsg];
      if (chatId) {
        setChats((prevChats) =>
          prevChats.map((c) => ((c._id || c.id) === chatId ? { ...c, messages: updated } : c))
        );
      }
      return updated;
    });

    if (socketRef.current?.connected && chatId) {
      socketRef.current.emit('ai-message', {
        chatId,
        message: text,
        mode: selectedMode.id,
      });
    } else {
      setSending(false);
    }
  };

  const filteredChats = chats.filter((c) =>
    (c.title || 'Untitled Chat').toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Pure Monochrome Matte Charcoal & Warm Paper Palette
  const bgCanvas = darkMode ? 'bg-[#141416] text-[#F4F4F5]' : 'bg-[#FAF9F6] text-[#18181B]';
  const bgRail = darkMode ? 'bg-[#111113] border-[#232327]' : 'bg-[#F4F3EF] border-[#E4E4E7]';
  const bgSurface = darkMode ? 'bg-[#1B1B1E] border-[#2A2A2F]' : 'bg-white border-[#E4E4E7] shadow-sm';
  const bgChip = darkMode
    ? 'bg-[#19191C] border-[#27272C] text-[#D4D4D8] hover:bg-[#222226] hover:border-[#3F3F46]'
    : 'bg-white border-[#E4E4E7] text-[#3F3F46] hover:bg-[#F4F4F5] hover:border-[#D4D4D8]';
  const textSubtle = darkMode ? 'text-[#8E8E93]' : 'text-[#71717A]';

  const displayName =
    [user?.fullName?.firstName, user?.fullName?.lastName].filter(Boolean).join(' ') ||
    user?.email?.split('@')[0] ||
    'User';
  const userInitial = (user?.fullName?.firstName?.[0] || user?.email?.[0] || 'A').toUpperCase();

  // Auth Screen
  if (!user) {
    return (
      <div className={`min-h-screen ${bgCanvas} flex items-center justify-center p-4 transition-colors duration-300`}>
        <button
          onClick={() => setDarkMode(!darkMode)}
          title="Toggle Theme"
          className={`fixed top-5 right-5 p-2.5 rounded-full border ${bgSurface} cursor-pointer transition`}
        >
          {darkMode ? <Sun className="w-4 h-4 text-zinc-300" /> : <Moon className="w-4 h-4 text-zinc-700" />}
        </button>

        <div className={`w-full max-w-md border rounded-3xl p-8 ${bgSurface}`}>
          <div className="mb-6 flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">
                Anova<span className={textSubtle}>Ai</span>
              </h1>
              <p className={`text-xs mt-1 ${textSubtle}`}>Personal Intelligent Workspace · by NovaDC</p>
            </div>
            <img
              src="/logo.png"
              alt="AnovaAi Logo"
              className="w-18 h-18 rounded-xl object-contain shrink-0"
            />
          </div>

          <h2 className="text-lg font-medium mb-1">
            {authMode === 'login' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className={`text-sm ${textSubtle} mb-6`}>
            {authMode === 'login'
              ? 'Sign in to continue your conversations.'
              : 'Enter your details to get started.'}
          </p>

          {authError && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-400 text-xs">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            {authMode === 'register' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={`block text-xs ${textSubtle} mb-1.5`}>First Name</label>
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    placeholder="First name"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none ${
                      darkMode ? 'bg-[#141416] border-[#2A2A2F] focus:border-zinc-500' : 'bg-[#FAF9F6] border-[#E4E4E7] focus:border-zinc-400'
                    }`}
                  />
                </div>
                <div>
                  <label className={`block text-xs ${textSubtle} mb-1.5`}>Last Name</label>
                  <input
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    placeholder="Last name"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none ${
                      darkMode ? 'bg-[#141416] border-[#2A2A2F] focus:border-zinc-500' : 'bg-[#FAF9F6] border-[#E4E4E7] focus:border-zinc-400'
                    }`}
                  />
                </div>
              </div>
            )}

            <div>
              <label className={`block text-xs ${textSubtle} mb-1.5`}>Email</label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="you@example.com"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none ${
                  darkMode ? 'bg-[#141416] border-[#2A2A2F] focus:border-zinc-500' : 'bg-[#FAF9F6] border-[#E4E4E7] focus:border-zinc-400'
                }`}
              />
            </div>

            <div>
              <label className={`block text-xs ${textSubtle} mb-1.5`}>Password</label>
              <input
                type="password"
                required
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                placeholder="••••••••"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none ${
                  darkMode ? 'bg-[#141416] border-[#2A2A2F] focus:border-zinc-500' : 'bg-[#FAF9F6] border-[#E4E4E7] focus:border-zinc-400'
                }`}
              />
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className={`w-full py-2.5 rounded-xl font-medium text-sm transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
                darkMode ? 'bg-white text-black hover:bg-zinc-200' : 'bg-zinc-900 text-white hover:bg-zinc-800'
              }`}
            >
              {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {authMode === 'login' ? 'Continue' : 'Create Account'}
            </button>
          </form>

          <div className={`mt-6 text-center text-xs ${textSubtle}`}>
            {authMode === 'login' ? (
              <>
                New to AnovaAi?{' '}
                <button
                  onClick={() => { setAuthMode('register'); setAuthError(''); }}
                  className={`font-medium underline cursor-pointer ${darkMode ? 'text-white' : 'text-zinc-900'}`}
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  onClick={() => { setAuthMode('login'); setAuthError(''); }}
                  className={`font-medium underline cursor-pointer ${darkMode ? 'text-white' : 'text-zinc-900'}`}
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Reusable Floating Input Composer + Suggestion Chips
  const renderComposer = (isCentered) => (
    <div className={`w-full max-w-2xl mx-auto transition-all duration-300 ${isCentered ? '' : 'pb-2'}`}>
      {selectedFile && (
        <div className={`inline-flex items-center gap-2 px-3 py-1.5 mb-2.5 rounded-full border text-xs ${bgSurface}`}>
          <FileText className="w-3.5 h-3.5 text-zinc-400" />
          <span className="truncate max-w-xs">{selectedFile.name}</span>
          <button
            type="button"
            onClick={() => setSelectedFile(null)}
            className="text-zinc-400 hover:text-rose-400 ml-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <form
        onSubmit={sendMessage}
        className={`relative flex items-center gap-2 px-3 py-2 rounded-full border transition-all ${bgSurface} ${
          darkMode ? 'focus-within:border-zinc-600' : 'focus-within:border-zinc-400'
        }`}
      >
        {/* Hidden File Inputs */}
        <input
          ref={imageInputRef}
          type="file"
          onChange={handleFileChange}
          accept="image/*"
          className="hidden"
        />
        <input
          ref={docInputRef}
          type="file"
          onChange={handleFileChange}
          accept=".pdf,.txt,.doc,.docx,.csv,.json"
          className="hidden"
        />

        {/* Circular '+' Button with Clean Attachment Menu */}
        <div className="relative" ref={plusMenuRef}>
          <button
            type="button"
            onClick={() => setPlusMenuOpen((prev) => !prev)}
            disabled={sending}
            title="Add attachment"
            className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer disabled:opacity-50 ${
              darkMode
                ? 'bg-[#26262B] text-zinc-200 hover:bg-[#303036]'
                : 'bg-[#F4F4F5] text-zinc-700 hover:bg-[#E4E4E7]'
            }`}
          >
            <Plus className={`w-4 h-4 transition-transform duration-200 ${plusMenuOpen ? 'rotate-45' : ''}`} />
          </button>

          {plusMenuOpen && (
            <div
              className={`absolute left-0 ${
                isCentered ? 'top-12' : 'bottom-12'
              } w-52 rounded-2xl border p-1.5 z-40 shadow-xl ${bgSurface}`}
            >
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-left transition cursor-pointer ${
                  darkMode ? 'hover:bg-[#26262B] text-zinc-200' : 'hover:bg-zinc-100 text-zinc-800'
                }`}
              >
                <ImageIcon className="w-4 h-4 text-zinc-400" />
                <div>
                  <p className="font-medium">Upload Image</p>
                  <p className={`text-[10px] ${textSubtle}`}>PNG, JPG, WEBP</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-left transition cursor-pointer ${
                  darkMode ? 'hover:bg-[#26262B] text-zinc-200' : 'hover:bg-zinc-100 text-zinc-800'
                }`}
              >
                <FileUp className="w-4 h-4 text-zinc-400" />
                <div>
                  <p className="font-medium">Upload Document</p>
                  <p className={`text-[10px] ${textSubtle}`}>PDF, DOCX, TXT, CSV</p>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Text Input */}
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            isListening
              ? 'Listening...'
              : selectedFile
              ? 'Ask about this file...'
              : 'Ask AnovaAi...'
          }
          className="flex-1 min-w-0 bg-transparent border-none text-sm px-1 focus:outline-none placeholder-[#71717A]"
        />

        {/* API / Model Mode Pill Dropdown */}
        <div className="relative" ref={modeMenuRef}>
          <button
            type="button"
            onClick={() => setModeMenuOpen((prev) => !prev)}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full border text-[11px] sm:text-xs transition cursor-pointer ${
              darkMode
                ? 'bg-[#222226] border-[#303036] text-zinc-300 hover:border-zinc-500'
                : 'bg-[#F4F4F5] border-[#E4E4E7] text-zinc-700 hover:border-zinc-400'
            }`}
          >
            <span className="truncate max-w-[90px] sm:max-w-none">{selectedMode.label}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
          </button>

          {modeMenuOpen && (
            <div
              className={`absolute right-0 ${
                isCentered ? 'top-11' : 'bottom-11'
              } w-56 rounded-2xl border p-1.5 z-40 shadow-xl ${bgSurface}`}
            >
              {API_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedMode(m);
                    setModeMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-left transition cursor-pointer ${
                    selectedMode.id === m.id
                      ? darkMode
                        ? 'bg-[#27272C] text-white'
                        : 'bg-zinc-100 text-zinc-900 font-medium'
                      : darkMode
                      ? 'hover:bg-[#222226] text-zinc-300'
                      : 'hover:bg-zinc-50 text-zinc-700'
                  }`}
                >
                  <div>
                    <p className="font-medium">{m.label}</p>
                    <p className={`text-[10px] ${textSubtle}`}>{m.desc}</p>
                  </div>
                  {selectedMode.id === m.id && <Check className="w-3.5 h-3.5 text-zinc-400" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Voice Mic Button */}
        <button
          type="button"
          onClick={toggleVoiceInput}
          disabled={sending}
          title="Voice Input"
          className={`p-2 rounded-full transition cursor-pointer disabled:opacity-50 ${
            isListening
              ? 'text-rose-400 bg-rose-500/10 animate-pulse'
              : `${textSubtle} ${darkMode ? 'hover:text-white' : 'hover:text-black'}`
          }`}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        {/* Circular White / Monochrome Send Button */}
        <button
          type="submit"
          disabled={(!input.trim() && !selectedFile) || sending}
          className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer disabled:opacity-40 shrink-0 ${
            darkMode
              ? 'bg-white text-black hover:bg-zinc-200'
              : 'bg-zinc-900 text-white hover:bg-zinc-800'
          }`}
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      {/* 2 Neat Centered Rows of Suggestion Chips on Home Screen */}
      {isCentered && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 max-w-2xl mx-auto">
          {STARTER_PROMPTS.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => sendMessage(null, item.prompt)}
              className={`px-3.5 py-1.5 rounded-full border text-xs flex items-center gap-1.5 transition cursor-pointer ${bgChip}`}
            >
              <span>{item.emoji}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className={`flex h-screen ${bgCanvas} overflow-hidden transition-colors duration-300 relative`}>
      {/* Ultra-Slim Left Icon-Only Navigation Rail */}
      <aside className={`w-14 border-r flex flex-col items-center py-4 z-30 shrink-0 ${bgRail}`}>
        <button
          onClick={() => setDrawerOpen((prev) => !prev)}
          title="Toggle Chats"
          className={`p-2.5 rounded-xl transition cursor-pointer mb-6 ${textSubtle} ${
            darkMode ? 'hover:bg-[#1E1E22] hover:text-white' : 'hover:bg-zinc-200/70 hover:text-black'
          }`}
        >
          <Menu className="w-4 h-4" />
        </button>

        <div className="flex flex-col gap-3 flex-1">
          <button
            onClick={goHome}
            title="New Chat"
            className={`p-2.5 rounded-xl transition cursor-pointer ${
              messages.length === 0
                ? darkMode
                  ? 'bg-[#222226] text-white'
                  : 'bg-white text-black shadow-xs'
                : `${textSubtle} ${darkMode ? 'hover:bg-[#1E1E22] hover:text-white' : 'hover:bg-zinc-200/70 hover:text-black'}`
            }`}
          >
            <Home className="w-4 h-4" />
          </button>

          <button
            onClick={() => setDrawerOpen((prev) => !prev)}
            title="Chat History"
            className={`p-2.5 rounded-xl transition cursor-pointer ${
              drawerOpen
                ? darkMode
                  ? 'bg-[#222226] text-white'
                  : 'bg-white text-black shadow-xs'
                : `${textSubtle} ${darkMode ? 'hover:bg-[#1E1E22] hover:text-white' : 'hover:bg-zinc-200/70 hover:text-black'}`
            }`}
          >
            <History className="w-4 h-4" />
          </button>
        </div>

        <button
          onClick={handleLogout}
          title="Logout"
          className={`p-2.5 rounded-xl transition cursor-pointer ${textSubtle} hover:text-rose-400`}
        >
          <LogOut className="w-4 h-4" />
        </button>
      </aside>

      {/* Collapsible Slide-Over Chats Drawer */}
      {drawerOpen && (
        <>
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px] z-20"
          />
          <div
            className={`fixed inset-y-0 left-14 w-72 border-r z-30 flex flex-col p-3 shadow-2xl ${bgRail}`}
          >
            <div className="flex items-center justify-between px-1 py-2 mb-2">
              <span className="text-xs font-semibold tracking-wide uppercase opacity-70">
                Conversations
              </span>
              <button
                onClick={() => setDrawerOpen(false)}
                className={`p-1 rounded-lg ${textSubtle} hover:opacity-100 cursor-pointer`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={() => createNewChat()}
              className={`w-full py-2 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 mb-2.5 transition cursor-pointer ${bgSurface}`}
            >
              <Plus className="w-3.5 h-3.5" /> New Chat
            </button>

            <div className="relative mb-3">
              <Search className={`w-3.5 h-3.5 left-3 top-1/2 -translate-y-1/2 absolute ${textSubtle}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search history..."
                className={`w-full pl-8 pr-3 py-1.5 rounded-xl border text-xs focus:outline-none ${bgSurface}`}
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1">
              {filteredChats.length === 0 ? (
                <p className={`text-xs text-center py-6 ${textSubtle}`}>No chats yet</p>
              ) : (
                filteredChats.map((chat) => {
                  const cId = chat._id || chat.id;
                  const isEditing = editingChatId === cId;
                  const isActive = activeChatId === cId;
                  return (
                    <div
                      key={cId}
                      onClick={() => !isEditing && selectChat(cId)}
                      className={`group flex items-center justify-between px-3 py-2 rounded-xl text-xs cursor-pointer transition ${
                        isActive
                          ? darkMode
                            ? 'bg-[#222226] text-white font-medium'
                            : 'bg-white text-black font-medium shadow-xs'
                          : `${textSubtle} ${darkMode ? 'hover:bg-[#1B1B1E] hover:text-zinc-200' : 'hover:bg-white/70 hover:text-zinc-900'}`
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate flex-1 mr-1">
                        <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-60" />
                        {isEditing ? (
                          <input
                            type="text"
                            autoFocus
                            value={editTitle}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setEditTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveRename(e, cId);
                              if (e.key === 'Escape') setEditingChatId(null);
                            }}
                            className={`w-full border rounded px-1.5 py-0.5 text-xs focus:outline-none ${bgSurface}`}
                          />
                        ) : (
                          <span className="truncate">{chat.title || 'Untitled Chat'}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isEditing ? (
                          <button
                            onClick={(e) => saveRename(e, cId)}
                            className="text-emerald-400 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={(e) => startRename(e, chat)}
                              className="opacity-0 group-hover:opacity-100 hover:text-white transition cursor-pointer"
                              title="Rename"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              onClick={(e) => deleteChat(e, cId)}
                              className="opacity-0 group-hover:opacity-100 hover:text-rose-400 transition cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Minimal Top Header */}
        <header className="h-16 px-4 sm:px-6 flex items-center justify-between shrink-0">
          <button
            onClick={goHome}
            className="text-lg font-medium tracking-tight cursor-pointer flex items-center gap-0.5"
          >
            <span>Anova</span>
            <span className={textSubtle}>Ai</span>
          </button>

          <div className="flex items-center gap-3">
            {messages.length > 0 && (
              <button
                onClick={exportChat}
                title="Export Chat (.md)"
                className={`px-3 py-1.5 rounded-full border text-xs flex items-center gap-1.5 transition cursor-pointer ${bgSurface}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export</span>
              </button>
            )}

            {/* Pill Theme Switcher */}
            <div
              onClick={() => setDarkMode(!darkMode)}
              title="Switch Theme"
              className={`flex items-center gap-1 p-1 rounded-full border cursor-pointer ${bgSurface}`}
            >
              <span
                className={`p-1.5 rounded-full transition ${
                  !darkMode ? 'bg-zinc-900 text-white' : 'text-zinc-500'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
              </span>
              <span
                className={`p-1.5 rounded-full transition ${
                  darkMode ? 'bg-[#2C2C32] text-white' : 'text-zinc-400'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
              </span>
            </div>

            {/* Interactive User Profile Avatar & Popover Menu */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                title={user.email}
                className={`w-8 h-8 rounded-full border flex items-center justify-center text-xs font-medium cursor-pointer transition ${bgSurface} ${
                  darkMode ? 'hover:border-zinc-500' : 'hover:border-zinc-400'
                }`}
              >
                {userInitial}
              </button>

              {profileMenuOpen && (
                <div
                  className={`absolute right-0 top-11 w-60 rounded-2xl border p-2 z-50 shadow-xl ${bgSurface}`}
                >
                  <div className={`px-3 py-2.5 border-b mb-1.5 ${darkMode ? 'border-[#2A2A2F]' : 'border-[#E4E4E7]'}`}>
                    <p className="text-xs font-medium truncate">{displayName}</p>
                    <p className={`text-[11px] truncate mt-0.5 ${textSubtle}`}>{user.email}</p>
                  </div>

                  <button
                    type="button"
                    onClick={goHome}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-left transition cursor-pointer ${
                      darkMode ? 'hover:bg-[#26262B] text-zinc-200' : 'hover:bg-zinc-100 text-zinc-800'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5 text-zinc-400" />
                    <span>New Conversation</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDarkMode(!darkMode);
                      setProfileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-left transition cursor-pointer ${
                      darkMode ? 'hover:bg-[#26262B] text-zinc-200' : 'hover:bg-zinc-100 text-zinc-800'
                    }`}
                  >
                    {darkMode ? (
                      <>
                        <Sun className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Light Mode</span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Dark Mode</span>
                      </>
                    )}
                  </button>

                  <div className={`my-1 border-t ${darkMode ? 'border-[#2A2A2F]' : 'border-[#E4E4E7]'}`} />

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-left text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Center Focus State vs Active Conversation State */}
        {messages.length === 0 ? (
          <div className="relative flex-1 flex flex-col items-center justify-center px-4 pb-16 overflow-hidden">
            {/* Gemini-style Ambient Blue Aura */}
            {darkMode && <div className="anova-glow-orb" />}

            <div className="relative z-10 w-full flex flex-col items-center">
              <h1 className="text-3xl sm:text-5xl font-normal tracking-tight text-center mb-8">
                What’s up with you today?
              </h1>
              {renderComposer(true)}
            </div>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
              <div className="max-w-3xl mx-auto space-y-8 pb-6">
                {messages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.role === 'user' ? (
                      <div
                        className={`px-4 py-2.5 rounded-2xl border text-sm max-w-[80%] whitespace-pre-wrap ${
                          darkMode
                            ? 'bg-[#222226] border-[#2E2E34] text-[#F4F4F5]'
                            : 'bg-white border-[#E4E4E7] text-[#18181B] shadow-xs'
                        }`}
                      >
                        {msg.content}
                      </div>
                    ) : (
                      <div className="flex gap-3.5 max-w-[90%]">
                        <div
                          className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${bgSurface}`}
                        >
                          <Sparkles className="w-3.5 h-3.5 text-zinc-400" />
                        </div>

                        <div className="flex-1 min-w-0 space-y-2">
                          <div className="text-xs font-medium opacity-80">AnovaAi</div>
                          <div className="prose prose-sm max-w-none dark:prose-invert break-words leading-relaxed space-y-2">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                pre: ({ children }) => (
                                  <pre
                                    className={`p-4 rounded-2xl overflow-x-auto text-xs my-3 border font-mono ${
                                      darkMode
                                        ? 'bg-[#19191C] border-[#2A2A2F] text-zinc-200'
                                        : 'bg-[#F4F4F5] border-[#E4E4E7] text-zinc-800'
                                    }`}
                                  >
                                    {children}
                                  </pre>
                                ),
                                code: ({ inline, children }) =>
                                  inline ? (
                                    <code
                                      className={`px-1.5 py-0.5 rounded text-xs font-mono ${
                                        darkMode ? 'bg-[#242429] text-zinc-200' : 'bg-zinc-200/70 text-zinc-900'
                                      }`}
                                    >
                                      {children}
                                    </code>
                                  ) : (
                                    <code className="font-mono text-xs">{children}</code>
                                  ),
                                ul: ({ children }) => <ul className="list-disc pl-5 space-y-1">{children}</ul>,
                                ol: ({ children }) => <ol className="list-decimal pl-5 space-y-1">{children}</ol>,
                              }}
                            >
                              {msg.content}
                            </ReactMarkdown>
                          </div>

                          <div className={`flex items-center gap-3 pt-1 ${textSubtle}`}>
                            <button
                              onClick={() => handleCopy(msg.content, idx)}
                              className="text-xs flex items-center gap-1 hover:opacity-100 transition cursor-pointer"
                              title="Copy"
                            >
                              {copiedIdx === idx ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-emerald-400">Copied</span>
                                </>
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              onClick={() => toggleSpeak(msg.content, idx)}
                              className="text-xs flex items-center gap-1 hover:opacity-100 transition cursor-pointer"
                              title="Read aloud"
                            >
                              {speakingIdx === idx ? (
                                <Square className="w-3.5 h-3.5 text-rose-400" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {sending && !streamingRef.current && (
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 ${bgSurface}`}
                    >
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />
                    </div>
                    <span className={`text-xs ${textSubtle}`}>AnovaAi is thinking...</span>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            </div>

            {/* Bottom Floating Dock */}
            <div className="px-4 pb-4 pt-2 shrink-0">{renderComposer(false)}</div>
          </>
        )}
      </main>
    </div>
  );
}