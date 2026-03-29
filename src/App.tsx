import * as React from 'react';
import { 
  LayoutDashboard, 
  Search, 
  Database, 
  BookOpen, 
  User as UserIcon, 
  Menu,
  ChevronRight,
  ArrowRight,
  Play,
  Mic,
  RefreshCcw,
  Info,
  Lightbulb,
  GitBranch,
  BarChart3,
  Languages,
  Filter,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  ArrowLeft,
  X,
  MessageSquare,
  Volume2,
  Loader2,
  Tag,
  Plus,
  Globe,
  RefreshCw,
  ExternalLink,
  Zap,
  Layers,
  BrainCircuit,
  FileText,
  ArrowRightLeft,
  History,
  Save,
  FileUp,
  PlusCircle,
  Download,
  Link2,
  Network
} from 'lucide-react';
import Markdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, Modality, Type, ThinkingLevel } from "@google/genai";
import { LinguisticConsultant } from './components/LinguisticConsultant';

const originalConsoleError = console.error;
console.error = (...args) => {
  const msg = args.map(a => {
    if (a?.message) return String(a.message);
    if (typeof a === 'object') {
      try { return JSON.stringify(a); } catch (e) { return String(a); }
    }
    return String(a);
  }).join(' ');
  if (msg.includes('spending cap') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return; // Suppress spending cap errors from console
  }
  originalConsoleError(...args);
};

import { 
  ResponsiveContainer, 
  Radar, 
  RadarChart, 
  PolarGrid, 
  PolarAngleAxis, 
  PolarRadiusAxis,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  Cell
} from 'recharts';

// --- Audio Utilities ---

const playAudioData = async (base64Data: string) => {
  try {
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const binaryString = window.atob(base64Data);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const arrayBuffer = bytes.buffer;
    
    try {
      // Try decoding as standard format first (MP3, WAV, etc.)
      const audioBuffer = await audioContext.decodeAudioData(arrayBuffer.slice(0));
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      source.start();
      return new Promise((resolve) => {
        source.onended = () => {
          audioContext.close();
          resolve(null);
        };
      });
    } catch (decodeError) {
      // If decoding fails, assume it's raw PCM (Linear16, 24kHz)
      console.warn("Decoding failed, attempting raw PCM playback", decodeError);
      const pcmData = new Int16Array(arrayBuffer);
      const audioBuffer = audioContext.createBuffer(1, pcmData.length, 24000);
      const channelData = audioBuffer.getChannelData(0);
      for (let i = 0; i < pcmData.length; i++) {
        channelData[i] = pcmData[i] / 32768;
      }
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      source.start();
      return new Promise((resolve) => {
        source.onended = () => {
          audioContext.close();
          resolve(null);
        };
      });
    }
  } catch (e) {
    console.error("Audio playback failed:", e);
  }
};

// --- Gemini Utilities ---
declare global {
  interface Window {
    aistudio?: any;
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

const safeGenerateContent = async (ai: any, params: any, maxRetries = 3) => {
  let lastError: any = null;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await ai.models.generateContent(params);
    } catch (error: any) {
      lastError = error;
      const errorMsg = error.message || (typeof error === 'object' ? JSON.stringify(error) : String(error));
      const isSpendingCap = errorMsg.includes('spending cap');
      const isRateLimit = errorMsg.includes('429') || errorMsg.includes('RESOURCE_EXHAUSTED') || error.status === 'RESOURCE_EXHAUSTED';
      const isTransient = errorMsg.includes('500') || errorMsg.includes('Rpc failed') || errorMsg.includes('xhr error') || errorMsg.includes('code: 6');
      
      if (isSpendingCap) {
        window.dispatchEvent(new CustomEvent('spending-cap-exceeded'));
        throw error;
      }

      if ((isRateLimit || isTransient) && i < maxRetries - 1) {
        const delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
        console.warn(`API error (${isRateLimit ? 'Rate Limit' : 'Transient'}), retrying in ${Math.round(delay)}ms... (Attempt ${i + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
};

const getGeminiClient = () => {
  const apiKey = (typeof process !== 'undefined' && process.env && process.env.API_KEY) || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set in the environment.");
  }
  const ai = new GoogleGenAI({ apiKey });
  
  // Wrap generateContent to globally catch spending cap errors
  const originalGenerateContent = ai.models.generateContent.bind(ai.models);
  ai.models.generateContent = async (params: any) => {
    try {
      return await originalGenerateContent(params);
    } catch (error: any) {
      const errorMsg = error.message || (typeof error === 'object' ? JSON.stringify(error) : String(error));
      if (errorMsg.includes('spending cap')) {
        window.dispatchEvent(new CustomEvent('spending-cap-exceeded'));
      }
      throw error;
    }
  };

  return ai;
};

import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  onAuthStateChanged, 
  collection, 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  handleFirestoreError, 
  OperationType,
  User,
  Timestamp
} from './firebase';

// --- Error Boundary ---

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: any;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false, error: null };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-surface p-6">
          <div className="card-editorial max-w-md w-full border-l-4 border-error">
            <div className="flex items-center gap-3 mb-4">
              <AlertCircle className="w-6 h-6 text-error" />
              <h2 className="text-xl font-headline font-bold text-primary">Something went wrong</h2>
            </div>
            <p className="text-sm text-on-surface-variant mb-6 leading-relaxed">
              We encountered an unexpected error. This might be due to a connection issue or a temporary service interruption.
            </p>
            <pre className="text-[10px] bg-surface-container-low p-3 rounded overflow-auto max-h-40 mb-6 text-on-surface-variant font-mono">
              {this.state.error?.message || JSON.stringify(this.state.error)}
            </pre>
            <button 
              onClick={() => window.location.reload()}
              className="w-full py-3 bg-primary text-white rounded-lg font-bold text-[10px] uppercase tracking-widest hover:bg-primary/90 transition-colors"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }

    return (this as any).props.children;
  }
}

// --- Types ---

type Language = 'English' | 'Italian' | 'Spanish' | 'French' | 'German' | 'All';
type Screen = 'dashboard' | 'engine' | 'corpus' | 'practice' | 'lexicon' | 'cat';

type LexicalUnit = {
  id?: string;
  uid?: string;
  text: string;
  type: 'Lemma' | 'Chunk' | 'Bundle' | 'Collocation' | 'Term';
  lang: Language;
  mastery: number;
  masteryGoal: number;
  addedAt?: string;
  nextReview?: string;
  lastPracticed?: string | null;
  definition?: string;
  ipa?: string;
  freq?: 'High' | 'Mid' | 'Low';
  alert?: boolean;
  tags?: string[];
  etymology?: string;
  translation?: string;
  note?: string;
  collocations?: string[];
  audioUrl?: string;
};

type CorpusSource = {
  id: string;
  name: string;
  lang: Language;
  description: string;
  size: string;
  period: string;
  register: string[];
  url?: string;
  downloadUrl?: string;
};

interface UserProfile {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  nativeLang?: Language;
  targetLang?: Language;
  activeLang?: Language;
  totalMastery?: number;
  lastActive?: string;
}

// --- Context ---

interface FirebaseContextType {
  user: User | null;
  profile: UserProfile | null;
  isAuthReady: boolean;
  lexicon: LexicalUnit[];
  setLexicon: React.Dispatch<React.SetStateAction<LexicalUnit[]>>;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  nativeLang: Language;
  targetLang: Language;
  setNativeLang: (lang: Language) => void;
  setTargetLang: (lang: Language) => void;
  addLexicalUnit: (unit: Partial<LexicalUnit>) => Promise<void>;
  updateLexicalUnit: (unitId: string, updates: Partial<LexicalUnit>) => Promise<void>;
  updateMastery: (unitId: string, newMastery: number, exerciseType: 'fill' | 'sentence' | 'flashcard' | 'pronunciation') => Promise<void>;
}

const FirebaseContext = React.createContext<FirebaseContextType | null>(null);

const FirebaseProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = React.useState<User | null>(null);
  const [profile, setProfile] = React.useState<UserProfile | null>(null);
  const [isAuthReady, setIsAuthReady] = React.useState(false);
  const [lexicon, setLexicon] = React.useState<LexicalUnit[]>([]);
  
  const [nativeLang, setNativeLangState] = React.useState<Language>('English');
  const [targetLang, setTargetLangState] = React.useState<Language>('Italian');

  React.useEffect(() => {
    if (profile) {
      if (profile.nativeLang) setNativeLangState(profile.nativeLang);
      if (profile.targetLang) setTargetLangState(profile.targetLang);
    }
  }, [profile]);

  React.useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  React.useEffect(() => {
    if (!user) {
      setProfile(null);
      return;
    }

    const docRef = doc(db, `users/${user.uid}`);
    const unsubscribe = onSnapshot(docRef, (snapshot) => {
      if (snapshot.exists()) {
        setProfile(snapshot.data() as UserProfile);
      } else {
        // Initialize profile if it doesn't exist
        const initialProfile: UserProfile = {
          uid: user.uid,
          displayName: user.displayName,
          email: user.email,
          photoURL: user.photoURL,
          nativeLang: 'English',
          targetLang: 'Italian',
          activeLang: 'Italian',
          totalMastery: 0,
          lastActive: new Date().toISOString()
        };
        setDoc(docRef, initialProfile).catch(err => 
          handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`)
        );
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
    });

    return () => unsubscribe();
  }, [user]);

  React.useEffect(() => {
    if (!user) {
      setLexicon([]);
      return;
    }

    const q = query(
      collection(db, `users/${user.uid}/lexical_units`),
      orderBy('addedAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const units: LexicalUnit[] = [];
      snapshot.forEach((doc) => {
        units.push({ id: doc.id, ...doc.data() } as LexicalUnit);
      });
      setLexicon(units);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/lexical_units`);
    });

    return () => unsubscribe();
  }, [user]);

  const login = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const logout = async () => {
    try {
      await auth.signOut();
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (updates.nativeLang) setNativeLangState(updates.nativeLang);
    if (updates.targetLang) setTargetLangState(updates.targetLang);
    
    if (!user) return;
    const path = `users/${user.uid}`;
    try {
      await updateDoc(doc(db, path), {
        ...updates,
        lastActive: new Date().toISOString()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const setNativeLang = (lang: Language) => {
    setNativeLangState(lang);
    if (user) {
      updateProfile({ nativeLang: lang });
    }
  };

  const setTargetLang = (lang: Language) => {
    setTargetLangState(lang);
    if (user) {
      updateProfile({ targetLang: lang });
    }
  };

  const addLexicalUnit = async (unit: Partial<LexicalUnit>) => {
    if (!user) return;
    const path = `users/${user.uid}/lexical_units`;
    try {
      const cleanUnit = Object.fromEntries(Object.entries(unit).filter(([_, v]) => v !== undefined && v !== null));
      
      // Ensure type and freq are capitalized to match Firestore rules
      if (cleanUnit.type && typeof cleanUnit.type === 'string') {
        cleanUnit.type = cleanUnit.type.charAt(0).toUpperCase() + cleanUnit.type.slice(1);
      }
      if (cleanUnit.freq && typeof cleanUnit.freq === 'string') {
        cleanUnit.freq = cleanUnit.freq.charAt(0).toUpperCase() + cleanUnit.freq.slice(1);
      }
      if (cleanUnit.tags && !Array.isArray(cleanUnit.tags)) {
        cleanUnit.tags = [cleanUnit.tags] as any;
      }
      if (cleanUnit.collocations && !Array.isArray(cleanUnit.collocations)) {
        cleanUnit.collocations = [cleanUnit.collocations] as any;
      }
      if (cleanUnit.text && typeof cleanUnit.text === 'string' && cleanUnit.text.length >= 500) {
        cleanUnit.text = cleanUnit.text.substring(0, 499);
      }
      const stringFields = ['definition', 'etymology', 'translation', 'note'];
      for (const field of stringFields) {
        if (cleanUnit[field] && typeof cleanUnit[field] === 'string' && cleanUnit[field].length >= 2000) {
          cleanUnit[field] = cleanUnit[field].substring(0, 1999);
        }
      }
      if (cleanUnit.ipa && typeof cleanUnit.ipa === 'string' && cleanUnit.ipa.length >= 200) {
        cleanUnit.ipa = cleanUnit.ipa.substring(0, 199);
      }
      if (cleanUnit.audioUrl && typeof cleanUnit.audioUrl === 'string' && cleanUnit.audioUrl.length >= 1000) {
        cleanUnit.audioUrl = cleanUnit.audioUrl.substring(0, 999);
      }
      
      const newUnit = {
        uid: user.uid,
        mastery: 0,
        masteryGoal: 100,
        addedAt: new Date().toISOString(),
        nextReview: new Date().toISOString(),
        tags: [],
        ...cleanUnit
      };
      await setDoc(doc(collection(db, path)), newUnit);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const updateLexicalUnit = async (unitId: string, updates: Partial<LexicalUnit>) => {
    if (!user) return;
    const path = `users/${user.uid}/lexical_units/${unitId}`;
    try {
      const cleanUpdates = Object.fromEntries(Object.entries(updates).filter(([_, v]) => v !== undefined && v !== null));
      
      if (cleanUpdates.type && typeof cleanUpdates.type === 'string') {
        cleanUpdates.type = cleanUpdates.type.charAt(0).toUpperCase() + cleanUpdates.type.slice(1);
      }
      if (cleanUpdates.freq && typeof cleanUpdates.freq === 'string') {
        cleanUpdates.freq = cleanUpdates.freq.charAt(0).toUpperCase() + cleanUpdates.freq.slice(1);
      }
      if (cleanUpdates.tags && !Array.isArray(cleanUpdates.tags)) {
        cleanUpdates.tags = [cleanUpdates.tags] as any;
      }
      if (cleanUpdates.collocations && !Array.isArray(cleanUpdates.collocations)) {
        cleanUpdates.collocations = [cleanUpdates.collocations] as any;
      }
      if (cleanUpdates.text && typeof cleanUpdates.text === 'string' && cleanUpdates.text.length >= 500) {
        cleanUpdates.text = cleanUpdates.text.substring(0, 499);
      }
      const stringFields = ['definition', 'etymology', 'translation', 'note'];
      for (const field of stringFields) {
        if (cleanUpdates[field] && typeof cleanUpdates[field] === 'string' && cleanUpdates[field].length >= 2000) {
          cleanUpdates[field] = cleanUpdates[field].substring(0, 1999);
        }
      }
      if (cleanUpdates.ipa && typeof cleanUpdates.ipa === 'string' && cleanUpdates.ipa.length >= 200) {
        cleanUpdates.ipa = cleanUpdates.ipa.substring(0, 199);
      }
      if (cleanUpdates.audioUrl && typeof cleanUpdates.audioUrl === 'string' && cleanUpdates.audioUrl.length >= 1000) {
        cleanUpdates.audioUrl = cleanUpdates.audioUrl.substring(0, 999);
      }
      await updateDoc(doc(db, path), cleanUpdates);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const updateMastery = async (unitId: string, newMastery: number, exerciseType: 'fill' | 'sentence' | 'flashcard' | 'pronunciation') => {
    if (!user) return;
    const unitPath = `users/${user.uid}/lexical_units/${unitId}`;
    const historyPath = `users/${user.uid}/practice_history`;
    
    try {
      const unitDoc = await getDoc(doc(db, unitPath));
      if (!unitDoc.exists()) return;

      // Calculate next review (simple SRS)
      const now = new Date();
      const nextReview = new Date(now.getTime() + (newMastery / 10) * 24 * 60 * 60 * 1000);

      await updateDoc(doc(db, unitPath), {
        mastery: newMastery,
        lastPracticed: now.toISOString(),
        nextReview: nextReview.toISOString()
      });

      await setDoc(doc(collection(db, historyPath)), {
        uid: user.uid,
        unitId,
        timestamp: now.toISOString(),
        mastery: newMastery,
        exerciseType
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, unitPath);
    }
  };

  return (
    <FirebaseContext.Provider value={{ 
      user, 
      profile,
      isAuthReady, 
      lexicon, 
      setLexicon, 
      login, 
      logout, 
      updateProfile,
      nativeLang,
      targetLang,
      setNativeLang,
      setTargetLang,
      addLexicalUnit, 
      updateLexicalUnit,
      updateMastery
    }}>
      {children}
    </FirebaseContext.Provider>
  );
};

const useFirebase = () => {
  const context = React.useContext(FirebaseContext);
  if (!context) throw new Error("useFirebase must be used within a FirebaseProvider");
  return context;
};

const CORPUS_SOURCES: CorpusSource[] = [
  { 
    id: 'bnc', 
    name: 'BNC', 
    lang: 'English', 
    description: 'British National Corpus', 
    size: '100M words', 
    period: '1960s-1990s', 
    register: ['Academic', 'Fiction', 'Spoken', 'News'],
    url: 'https://www.english-corpora.org/bnc/',
    downloadUrl: 'https://ota.bodleian.ox.ac.uk/repository/xmlui/handle/20.500.12024/2554'
  },
  { 
    id: 'coca', 
    name: 'COCA', 
    lang: 'English', 
    description: 'Contemporary American English', 
    size: '1B words', 
    period: '1990-2019', 
    register: ['Academic', 'Fiction', 'Spoken', 'News', 'Web'],
    url: 'https://www.english-corpora.org/coca/',
    downloadUrl: 'https://www.english-corpora.org/coca/sample.asp'
  },
  { 
    id: 'glowbe', 
    name: 'GloWbE', 
    lang: 'English', 
    description: 'Global Web-Based English', 
    size: '1.9B words', 
    period: '2012-2013', 
    register: ['Web', 'Blog'],
    url: 'https://www.english-corpora.org/glowbe/',
    downloadUrl: 'https://www.english-corpora.org/glowbe/sample.asp'
  },
  { 
    id: 'itenten', 
    name: 'itTenTen', 
    lang: 'Italian', 
    description: 'A large Italian web-crawled corpus part of the TenTen family.', 
    size: '10B+ words', 
    period: '2020', 
    register: ['Web'],
    url: 'https://app.sketchengine.eu/#dashboard?corpname=preloaded%2Fittenten20_1',
    downloadUrl: 'https://www.sketchengine.eu/documentation/tenten-corpora/'
  },
  { 
    id: 'paisa', 
    name: 'Paisà', 
    lang: 'Italian', 
    description: 'Piattaforma per l\'Apprendimento dell\'Italiano', 
    size: '250M words', 
    period: '2010', 
    register: ['Web'],
    url: 'https://www.corpusitaliano.it',
    downloadUrl: 'http://www.corpusitaliano.it/it/paisa/download.html'
  },
  { 
    id: 'esenten', 
    name: 'esTenTen', 
    lang: 'Spanish', 
    description: 'Spanish Web Corpus part of the TenTen family.', 
    size: '17B words', 
    period: '2018', 
    register: ['Web'],
    url: 'https://app.sketchengine.eu/#dashboard?corpname=preloaded%2Festenten18_1',
    downloadUrl: 'https://www.sketchengine.eu/documentation/tenten-corpora/'
  },
  { 
    id: 'corpes', 
    name: 'CORPES XXI', 
    lang: 'Spanish', 
    description: 'Corpus del Español del Siglo XXI', 
    size: '300M words', 
    period: '2001-2023', 
    register: ['Academic', 'Fiction', 'News', 'Spoken'],
    url: 'https://www.rae.es/recursos/corpus/corpes-xxi',
    downloadUrl: 'https://www.rae.es/recursos/corpus/corpes-xxi'
  },
  { 
    id: 'frenten', 
    name: 'frTenTen', 
    lang: 'French', 
    description: 'French Web Corpus part of the TenTen family.', 
    size: '5.7B words', 
    period: '2017', 
    register: ['Web'],
    url: 'https://app.sketchengine.eu/#dashboard?corpname=preloaded%2Ffrenten17_1',
    downloadUrl: 'https://www.sketchengine.eu/documentation/tenten-corpora/'
  },
  { 
    id: 'frantext', 
    name: 'Frantext', 
    lang: 'French', 
    description: 'Base textuelle de la langue française', 
    size: '250M words', 
    period: '16th-21st C', 
    register: ['Literature', 'Philosophy'],
    url: 'https://www.frantext.fr',
    downloadUrl: 'https://www.frantext.fr/offres'
  },
  { 
    id: 'detenten', 
    name: 'deTenTen', 
    lang: 'German', 
    description: 'German Web Corpus part of the TenTen family.', 
    size: '20B words', 
    period: '2018', 
    register: ['Web'],
    url: 'https://app.sketchengine.eu/#dashboard?corpname=preloaded%2Fdetenten18_1',
    downloadUrl: 'https://www.sketchengine.eu/documentation/tenten-corpora/'
  },
  { 
    id: 'dwds', 
    name: 'DWDS', 
    lang: 'German', 
    description: 'Digital Dictionary of German', 
    size: '12B words', 
    period: '15th-21st C', 
    register: ['Academic', 'Fiction', 'News', 'Spoken'],
    url: 'https://www.dwds.de',
    downloadUrl: 'https://www.dwds.de/d/korpora'
  },
  { 
    id: 'globalseek', 
    name: 'GlobalSeek', 
    lang: 'All', 
    description: 'AI-powered multilingual search returning results in multiple languages.', 
    size: 'Multilingual', 
    period: 'Modern', 
    register: ['Web', 'Search'],
    url: 'https://goatedaitools.com/tools/globalseek'
  },
];

const INITIAL_STRUCTURES: Partial<Record<Language, { sentence: string, analysis: any[] }>> = {
  English: { 
    sentence: 'I have seen it', 
    analysis: [
      { t: 'S', l: 'SUBJ' }, 
      { t: 'Aux', l: 'AUX' }, 
      { t: 'V', l: 'VERB' }, 
      { t: 'O', l: 'OBJ', divergence: true, note: 'Post-verbal pronoun' }
    ] 
  },
  Italian: { 
    sentence: "L'ho visto", 
    analysis: [
      { t: 'S', l: 'NULL', null: true, divergence: true, note: 'Pro-drop language' }, 
      { t: 'O', l: 'CLITIC', divergence: true, note: 'Pre-verbal clitic' }, 
      { t: 'V', l: 'AUX+V' }
    ] 
  },
  Spanish: { 
    sentence: 'Lo he visto', 
    analysis: [
      { t: 'S', l: 'NULL', null: true, divergence: true, note: 'Pro-drop language' }, 
      { t: 'O', l: 'CLITIC', divergence: true, note: 'Pre-verbal clitic' }, 
      { t: 'V', l: 'AUX+V' }
    ] 
  },
  French: { 
    sentence: "Je l'ai vu", 
    analysis: [
      { t: 'S', l: 'SUBJ' }, 
      { t: 'O', l: 'CLITIC', divergence: true, note: 'Pre-verbal clitic' }, 
      { t: 'Aux', l: 'AUX' }, 
      { t: 'V', l: 'VERB' }
    ] 
  },
  German: { 
    sentence: 'Ich habe es gesehen', 
    analysis: [
      { t: 'S', l: 'SUBJ' }, 
      { t: 'V1', l: 'AUX' }, 
      { t: 'O', l: 'OBJ' }, 
      { t: 'V2', l: 'VERB', divergence: true, note: 'V2 word order / Verb final in compound' }
    ] 
  },
};

// --- Shared Components ---

const TopAppBar = ({ title, onSearch, onToggleConsultant, isConsultantOpen }: { 
  title: string, 
  onSearch?: () => void,
  onToggleConsultant: () => void,
  isConsultantOpen: boolean
}) => {
  const { user, logout, login } = useFirebase();
  
  return (
    <header className="glass-header px-6 py-4 flex justify-between items-center">
      <div className="flex items-center gap-3">
        <BookOpen className="w-6 h-6 text-primary" />
        <h1 className="font-headline italic text-2xl font-bold text-primary tracking-tight">{title}</h1>
      </div>
      <div className="flex items-center gap-4">
        <button 
          onClick={onToggleConsultant}
          className={`p-2 rounded-full transition-all ${
            isConsultantOpen ? 'bg-ink text-bg' : 'hover:bg-surface-container-high text-primary'
          }`}
          title="Linguistic Consultant"
        >
          {isConsultantOpen ? <X className="w-5 h-5" /> : <MessageSquare className="w-5 h-5" />}
        </button>

        <button 
          onClick={onSearch}
          className="p-2 hover:bg-surface-container-high rounded-full transition-colors text-primary"
          title="Global Search"
        >
          <Search className="w-5 h-5" />
        </button>
        
        {user ? (
          <div className="flex items-center gap-3 pl-4 border-l border-outline-variant">
            <div className="text-right hidden sm:block">
              <p className="text-[10px] font-bold text-primary leading-none">{user.displayName}</p>
              <button onClick={logout} className="text-[8px] font-bold text-secondary uppercase hover:underline">Sign Out</button>
            </div>
            <img src={user.photoURL || ''} alt={user.displayName || ''} className="w-8 h-8 rounded-full border border-outline-variant" referrerPolicy="no-referrer" />
          </div>
        ) : (
          <button onClick={login} className="text-[10px] font-bold text-secondary uppercase tracking-widest hover:underline">Sign In</button>
        )}
      </div>
    </header>
  );
};

const BottomNavBar = ({ active, onNavigate }: { active: Screen, onNavigate: (s: Screen) => void }) => {
  const navItems: { id: Screen, label: string, icon: any }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'engine', label: 'Engine', icon: GitBranch },
    { id: 'corpus', label: 'Corpus', icon: Database },
    { id: 'practice', label: 'Practice', icon: BookOpen },
    { id: 'cat', label: 'CAT Tool', icon: FileText },
    { id: 'lexicon', label: 'Lexicon', icon: Languages },
  ];

  return (
    <nav className="fixed bottom-0 left-0 w-full bg-white/90 backdrop-blur-md border-t border-outline-variant flex justify-around items-center px-4 pb-6 pt-3 z-50">
      {navItems.map((item) => (
        <button
          key={item.id}
          onClick={() => onNavigate(item.id)}
          className={`flex flex-col items-center gap-1 transition-colors ${
            active === item.id ? 'text-secondary' : 'text-on-surface-variant/60'
          }`}
        >
          <item.icon className={`w-6 h-6 transition-all duration-300 ${
            active === item.id 
              ? 'fill-secondary/20 scale-110 drop-shadow-[0_0_8px_rgba(var(--secondary-rgb),0.4)]' 
              : 'group-hover:scale-105'
          } ${(item.id === 'practice' || item.id === 'lexicon') ? 'text-secondary font-bold' : ''}`} />
          <span className="text-[10px] font-bold uppercase tracking-widest">{item.label}</span>
        </button>
      ))}
    </nav>
  );
};

// --- Screens ---

// --- Dashboard Screen ---

const DashboardScreen = () => {
  const { lexicon, profile, nativeLang, targetLang, setNativeLang, setTargetLang } = useFirebase();
  
  const stats: Partial<Record<Language, { mastery: string, errors: string, progress: number[] }>> = {
    Italian: { mastery: '64%', errors: '12.4%', progress: [40, 65, 55, 80, 70, 95] },
    Spanish: { mastery: '42%', errors: '18.1%', progress: [20, 35, 45, 40, 55, 60] },
    English: { mastery: '98%', errors: '2.5%', progress: [90, 92, 95, 96, 98, 99] },
    French: { mastery: '55%', errors: '15.2%', progress: [30, 45, 50, 65, 60, 75] },
    German: { mastery: '38%', errors: '22.4%', progress: [15, 25, 30, 45, 40, 55] },
  };

  const taxonomyDataMap: Partial<Record<Language, { label: string, val: string }[]>> = {
    Italian: [
      { label: 'Morphology', val: '14.2%' },
      { label: 'Syntax', val: '28.5%' },
      { label: 'Phonology', val: '35.1%' },
      { label: 'Pragmatics', val: '22.2%' },
    ],
    Spanish: [
      { label: 'Morphology', val: '18.5%' },
      { label: 'Syntax', val: '22.1%' },
      { label: 'Phonology', val: '40.2%' },
      { label: 'Pragmatics', val: '19.2%' },
    ],
    French: [
      { label: 'Morphology', val: '16.5%' },
      { label: 'Syntax', val: '24.2%' },
      { label: 'Phonology', val: '38.4%' },
      { label: 'Pragmatics', val: '20.9%' },
    ],
    German: [
      { label: 'Morphology', val: '24.1%' },
      { label: 'Syntax', val: '30.5%' },
      { label: 'Phonology', val: '28.2%' },
      { label: 'Pragmatics', val: '17.2%' },
    ],
    English: [
      { label: 'Morphology', val: '5.2%' },
      { label: 'Syntax', val: '8.5%' },
      { label: 'Phonology', val: '12.1%' },
      { label: 'Pragmatics', val: '74.2%' },
    ]
  };

  const getInterferencePatterns = (l1: Language, l2: Language): string[] => {
    if (l1 === l2) return [];
    
    const patterns: Record<string, Record<string, string[]>> = {
      English: {
        Italian: ['Subject Drop', 'Prepositional Overuse', 'Verb Tense', 'False Friends'],
        Spanish: ['Subject Drop', 'Gender Agreement', 'Subjunctive Mood', 'False Friends'],
        French: ['Gender Agreement', 'Partitive Articles', 'Verb Conjugation', 'False Friends'],
        German: ['Case System', 'Word Order (V2)', 'Compound Nouns', 'Modal Particles'],
      },
      Italian: {
        English: ['Article Omission', 'Adjective Placement', 'Double Negatives', 'Phonological Stress'],
        Spanish: ['Lexical Confusion', 'Prepositional Shifts', 'Verb Moods', 'False Friends'],
        French: ['Nasal Vowels', 'Clitic Placement', 'Auxiliary Choice', 'False Friends'],
        German: ['Case Confusion', 'Verb-Final Order', 'Umlaut Shifts', 'Gender Transfer'],
      },
      Spanish: {
        English: ['Subject Omission', 'Prepositional Logic', 'Vowel Merging', 'Adjective Order'],
        Italian: ['Vowel Quality', 'Double Consonants', 'Lexical Overlap', 'Prepositional Usage'],
        French: ['Nasalization', 'Object Pronouns', 'Past Tense Choice', 'False Friends'],
        German: ['Case Marking', 'Sentence Structure', 'Consonant Clusters', 'Gender Mapping'],
      }
    };

    return patterns[l1]?.[l2] || ['Syntactic Transfer', 'Lexical Interference', 'Phonological Shift', 'Pragmatic Drift'];
  };

  const taxonomyData = taxonomyDataMap[targetLang] || taxonomyDataMap['English']!;
  const radarData = taxonomyData.map(item => ({
    subject: item.label,
    value: parseFloat(item.val),
    fullMark: 100,
  }));

  const l1Offset = nativeLang.length;
  const areaData = (stats[targetLang] || stats['English']!).progress.map((val, i) => ({
    name: `Month ${i + 1}`,
    mastery: Math.min(100, Math.max(0, val + (l1Offset % 3) * 5 - 5)),
    syntax: Math.max(0, val - (i * 2 + 5)),
    lexicon: Math.min(100, val + (i * 1.5 - 2)),
    phonology: Math.max(0, val - (i * 3 + 10)),
  }));

  const interferenceItems = getInterferencePatterns(nativeLang, targetLang);
  const interferenceData = interferenceItems.map((item, i) => ({
    name: item,
    value: 90 - i * 15,
  }));

  const getLinguisticInsight = (l1: Language, l2: Language) => {
    if (l1 === l2) return "Focusing on internal register variation and stylistic refinement within your native tongue.";
    if (l1 === 'English' && l2 === 'Italian') return "Structural Challenge: Italian is a 'pro-drop' language. English speakers often over-use subject pronouns (io, tu, etc.) which can sound redundant in natural Italian discourse.";
    if (l1 === 'Italian' && l2 === 'English') return "Structural Challenge: Article usage in English is highly idiomatic. Italian speakers often struggle with the omission of definite articles in general statements.";
    if (l1 === 'Spanish' && l2 === 'English') return "Structural Challenge: The English auxiliary system (do/does/did) has no direct equivalent in Spanish, leading to common errors in negation and interrogation.";
    return "Comparative analysis of structural divergence and lexical transfer patterns between your L1 and L2.";
  };

  const getTypologicalDNA = (lang: Language) => {
    const dna: Record<string, Record<string, string>> = {
      English: { 'Order': 'SVO', 'Type': 'Analytic', 'Case': 'Vestigial', 'Gender': 'None', 'Alignment': 'Nom-Acc' },
      Italian: { 'Order': 'SVO (Flex)', 'Type': 'Synthetic', 'Case': 'None', 'Gender': 'Binary', 'Alignment': 'Nom-Acc' },
      Spanish: { 'Order': 'SVO (Flex)', 'Type': 'Synthetic', 'Case': 'None', 'Gender': 'Binary', 'Alignment': 'Nom-Acc' },
      French: { 'Order': 'SVO', 'Type': 'Synthetic', 'Case': 'None', 'Gender': 'Binary', 'Alignment': 'Nom-Acc' },
      German: { 'Order': 'V2 / SOV', 'Type': 'Synthetic', 'Case': '4 Cases', 'Gender': '3 (M/F/N)', 'Alignment': 'Nom-Acc' },
    };
    return dna[lang] || dna['English'];
  };

  const languages: Language[] = ['English', 'Spanish', 'Italian', 'French', 'German'];
  const l1DNA = getTypologicalDNA(nativeLang);
  const l2DNA = getTypologicalDNA(targetLang);

  return (
    <div className="space-y-8 pb-32">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="flex-1">
          <p className="font-headline italic text-secondary text-xl mb-1">Analytical Overview</p>
          <h2 className="text-4xl font-headline font-bold text-primary tracking-tight">Learner Corpus Analytics</h2>
          <div className="flex items-center gap-4 mt-4">
            <div className="h-1 w-24 bg-secondary" />
            <p className="text-[10px] font-bold text-on-surface-variant/60 uppercase tracking-[0.2em]">
              Linguistic Profile: {nativeLang} (L1) → {targetLang} (L2)
            </p>
          </div>
          <p className="text-sm text-on-surface-variant/80 max-w-2xl mt-4 leading-relaxed">
            This dashboard provides a multi-dimensional analysis of your interlanguage development. 
            By comparing your native linguistic structures with your target language acquisition patterns, 
            we identify specific areas of morphosyntactic divergence and lexical interference.
          </p>
        </div>
        
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant/60 ml-1">L1: Native Language</label>
            <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant">
              {languages.map(lang => (
                <button
                  key={`l1-${lang}`}
                  onClick={() => setNativeLang(lang)}
                  className={`px-3 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest transition-all whitespace-nowrap ${
                    nativeLang === lang ? 'bg-secondary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>
          
          <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-on-surface-variant/60 ml-1">L2: Target Language</label>
            <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant">
              {languages.map(lang => (
                <button
                  key={`l2-${lang}`}
                  onClick={() => setTargetLang(lang)}
                  className={`px-3 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-widest transition-all whitespace-nowrap ${
                    targetLang === lang ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'
                  }`}
                >
                  {lang}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 card-editorial flex flex-col">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h3 className="font-headline text-2xl font-bold text-primary">{targetLang} Taxonomy</h3>
              <p className="text-sm text-on-surface-variant font-medium">Cross-sectional error distribution</p>
              <p className="text-[10px] text-on-surface-variant/60 mt-2 max-w-md leading-relaxed">
                Proficiency across core domains. Spikes indicate specialized mastery, while a balanced shape suggests holistic acquisition of the {targetLang} system.
              </p>
            </div>
            <span className="text-[10px] px-2 py-1 bg-surface-container-high rounded text-primary font-bold uppercase tracking-tighter">Live Dataset</span>
          </div>
          
          <div className="flex-1 min-h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                <PolarGrid stroke="#e5e7eb" />
                <PolarAngleAxis 
                  dataKey="subject" 
                  tick={{ fill: '#4b5563', fontSize: 10, fontWeight: 700 }} 
                />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                <Radar
                  name={targetLang}
                  dataKey="value"
                  stroke="#f27d26"
                  fill="#f27d26"
                  fillOpacity={0.6}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#fff', 
                    borderRadius: '8px', 
                    border: 'none', 
                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                    fontSize: '10px',
                    fontWeight: 'bold'
                  }} 
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#151619] text-white rounded-2xl p-8 relative overflow-hidden border-2 border-secondary/20 shadow-[0_20px_50px_rgba(0,0,0,0.3)] group hover:border-secondary/40 transition-all duration-500">
          <div className="relative z-10">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h3 className="font-headline text-2xl font-bold text-secondary group-hover:text-white transition-colors">Interference Heatmap</h3>
                <p className="text-[10px] opacity-50 font-mono uppercase tracking-[0.2em] mt-1">L1 {nativeLang} → L2 {targetLang} Transfer</p>
                <p className="text-[10px] text-white/40 mt-3 leading-relaxed max-w-[200px]">
                  Visualizing structural transfer where L1 habits persist in L2 production.
                </p>
              </div>
              <div className="w-10 h-10 rounded-full border border-secondary/30 flex items-center justify-center group-hover:bg-secondary/10 transition-all">
                <div className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
              </div>
            </div>
            
            <div className="h-[250px] w-full">
              {nativeLang === targetLang ? (
                <div className="h-full flex flex-col items-center justify-center border-2 border-dashed border-white/5 rounded-2xl bg-white/[0.02]">
                  <p className="text-xs opacity-40 italic font-mono text-center px-6">Native language baseline.<br/>No cross-linguistic interference detected.</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={interferenceData}
                    margin={{ left: -20, right: 20 }}
                  >
                    <XAxis type="number" hide domain={[0, 100]} />
                    <YAxis 
                      dataKey="name" 
                      type="category" 
                      tick={{ fill: '#ffffff', fontSize: 10, fontWeight: 600, opacity: 0.7 }} 
                      width={100}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip 
                      cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                      contentStyle={{ 
                        backgroundColor: '#1f2937', 
                        borderRadius: '12px', 
                        border: '1px solid rgba(255,255,255,0.1)',
                        fontSize: '10px',
                        boxShadow: '0 10px 25px rgba(0,0,0,0.5)'
                      }}
                    />
                    <Bar dataKey="value" radius={[0, 10, 10, 0]} barSize={14}>
                      {interferenceData.map((entry, index) => (
                        <Cell 
                          key={`cell-${index}`} 
                          fill={index === 0 ? '#f27d26' : index === 1 ? '#fb923c' : index === 2 ? '#fdba74' : '#fed7aa'} 
                          className="hover:opacity-80 transition-opacity cursor-pointer"
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="mt-6 pt-6 border-t border-white/5 flex justify-between items-center">
              <div className="flex gap-1">
                {[1, 2, 3, 4].map(i => (
                  <div key={i} className="w-1 h-3 bg-secondary/20 rounded-full" />
                ))}
              </div>
              <span className="text-[9px] font-mono text-secondary/60 uppercase tracking-widest">Real-time Analysis Active</span>
            </div>
          </div>
          
          {/* Hardware-style grid background */}
          <div className="absolute inset-0 opacity-[0.05] pointer-events-none" 
               style={{ backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)', backgroundSize: '24px 24px' }} />
          
          {/* Decorative glow */}
          <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-secondary/10 rounded-full blur-[100px] pointer-events-none" />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card-editorial md:col-span-2 bg-secondary/5 border-secondary/20">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-secondary/10 rounded-full">
              <Sparkles className="w-6 h-6 text-secondary" />
            </div>
            <div>
              <h4 className="font-headline text-xl font-bold text-primary">Linguistic Insight</h4>
              <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
                {getLinguisticInsight(nativeLang, targetLang)}
              </p>
            </div>
          </div>
        </div>
        <div className="card-editorial bg-primary/5 border-primary/20 flex flex-col justify-center">
          <div className="text-center">
            <p className="text-[10px] font-bold text-primary uppercase tracking-widest mb-1">Typological DNA</p>
            <div className="grid grid-cols-2 gap-2 mt-2">
              {Object.entries(l2DNA).slice(0, 4).map(([k, v]) => (
                <div key={k} className="text-left">
                  <div className="text-[7px] text-primary/60 uppercase font-bold">{k}</div>
                  <div className="text-[10px] font-bold text-primary truncate">{v}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-8">
          <div className="card-editorial">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h3 className="font-headline text-2xl font-bold text-primary">Mastery Attrition Rate</h3>
            <p className="text-sm text-on-surface-variant font-medium">Longitudinal proficiency tracking</p>
            <p className="text-[10px] text-on-surface-variant/60 mt-2">
              Tracking the retention of lexical units and syntactic structures over time.
            </p>
          </div>
          <div className="text-right">
            <span className="text-4xl font-headline font-bold text-secondary">{(stats[targetLang] || stats['English']!).mastery}</span>
            <p className="text-[8px] font-bold text-on-surface-variant uppercase tracking-widest">Overall Proficiency</p>
          </div>
        </div>
        
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={areaData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorMastery" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f27d26" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#f27d26" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="colorSyntax" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="colorLexicon" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                </linearGradient>
                <linearGradient id="colorPhonology" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3}/>
                  <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
              <XAxis 
                dataKey="name" 
                axisLine={false} 
                tickLine={false} 
                tick={{ fill: '#9ca3af', fontSize: 10, fontWeight: 600 }}
                dy={10}
              />
              <YAxis 
                axisLine={false} 
                tickLine={false} 
                tick={{ fill: '#9ca3af', fontSize: 10, fontWeight: 600 }}
                domain={[0, 100]}
              />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: '#fff', 
                  borderRadius: '12px', 
                  border: '1px solid #e5e7eb', 
                  boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)',
                  fontSize: '12px',
                  fontWeight: 'bold',
                  padding: '12px'
                }}
                itemStyle={{ padding: '2px 0' }}
              />
              <Area 
                type="monotone" 
                dataKey="mastery" 
                name="Overall Mastery"
                stroke="#f27d26" 
                strokeWidth={3}
                fillOpacity={1} 
                fill="url(#colorMastery)" 
                animationDuration={1500}
              />
              <Area 
                type="monotone" 
                dataKey="syntax" 
                name="Syntax"
                stroke="#3b82f6" 
                strokeWidth={2}
                fillOpacity={1} 
                fill="url(#colorSyntax)" 
                animationDuration={1500}
              />
              <Area 
                type="monotone" 
                dataKey="lexicon" 
                name="Lexicon"
                stroke="#10b981" 
                strokeWidth={2}
                fillOpacity={1} 
                fill="url(#colorLexicon)" 
                animationDuration={1500}
              />
              <Area 
                type="monotone" 
                dataKey="phonology" 
                name="Phonology"
                stroke="#8b5cf6" 
                strokeWidth={2}
                fillOpacity={1} 
                fill="url(#colorPhonology)" 
                animationDuration={1500}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      </div>
      </div>

      <div className="card-editorial bg-ink text-bg mt-8">
        <h4 className="text-[10px] font-mono uppercase tracking-[0.2em] mb-4 text-secondary">Philological Dispatch</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="border-l-2 border-secondary pl-3">
            <p className="text-[10px] font-bold">New Corpus Alert</p>
            <p className="text-[9px] opacity-60 mt-1">The 'itTenTen20' web-crawled corpus has been updated with 10B+ new tokens.</p>
          </div>
          <div className="border-l-2 border-white/20 pl-3">
            <p className="text-[10px] font-bold">Research Spotlight</p>
            <p className="text-[9px] opacity-60 mt-1">Recent studies on {targetLang} clitic climbing suggest a shift in modern spoken registers.</p>
          </div>
          <div className="border-l-2 border-white/20 pl-3">
            <p className="text-[10px] font-bold">Typological Shift</p>
            <p className="text-[9px] opacity-60 mt-1">WALS data indicates a slow convergence of {targetLang} word order in contact zones.</p>
          </div>
          <div className="border-l-2 border-white/20 pl-3">
            <p className="text-[10px] font-bold">Computational Philology</p>
            <p className="text-[9px] opacity-60 mt-1">New transformer models show 98% accuracy in {targetLang} dialect identification.</p>
          </div>
        </div>
      </div>
    </div>
  );
};

const EngineScreen = ({ 
  structures, 
  setStructures, 
  onAddToLexicon 
}: { 
  structures: Partial<Record<Language, { sentence: string, analysis: any[] }>>, 
  setStructures: React.Dispatch<React.SetStateAction<Partial<Record<Language, { sentence: string, analysis: any[] }>>>>,
  onAddToLexicon: (word: string, lang: Language) => void
}) => {
  const [langA, setLangA] = React.useState<Language>('English');
  const [langB, setLangB] = React.useState<Language>('Italian');
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [isDeepAnalyzing, setIsDeepAnalyzing] = React.useState(false);
  const [analyzingFreq, setAnalyzingFreq] = React.useState<string | null>(null);
  const [freqResults, setFreqResults] = React.useState<Record<string, 'High' | 'Mid' | 'Low'>>({});
  const [currentTheme, setCurrentTheme] = React.useState<string | null>(null);

  const handleAnalyzeFrequency = async (word: string, lang: Language) => {
    setAnalyzingFreq(word);
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Analyze the frequency of the ${lang} word/phrase: "${word}" in general usage and specialized corpora.
        
        Return a JSON object with a single field "freq" which must be one of: "High", "Mid", or "Low".`,
        config: { 
          responseMimeType: "application/json",
          
        }
      });

      const data = JSON.parse(response.text || "{}");
      if (data.freq) {
        setFreqResults(prev => ({ ...prev, [word]: data.freq }));
      }
    } catch (error) {
      console.error("Frequency analysis failed:", error);
    } finally {
      setAnalyzingFreq(null);
    }
  };

  const handleDeepAnalysis = async () => {
    if (!structures[langA] || !structures[langB]) return;
    setIsDeepAnalyzing(true);
    
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Provide a deep, expert linguistic analysis comparing these two sentences:
        ${langA}: "${structures[langA].sentence}"
        ${langB}: "${structures[langB].sentence}"
        
        Analyze the morphosyntactic divergence, clitic placement, and any sociolinguistic nuances. 
        Use Google Search to find specific research papers or linguistic corpora that discuss this specific structural difference.
        
        Return a JSON object with:
        "deepAnalysis": "string (markdown)",
        "sources": [{"uri": "string", "title": "string"}]`,
        config: { 
          responseMimeType: "application/json",
          
        }
      });
      
      const data = JSON.parse(response.text || '{}');
      // For now, we'll just alert or show it in a modal if we had one. 
      // Let's add a state for deep analysis result.
      setDeepAnalysisResult(data);
    } catch (error) {
      console.error("Deep Analysis Error:", error);
    } finally {
      setIsDeepAnalyzing(false);
    }
  };

  const [deepAnalysisResult, setDeepAnalysisResult] = React.useState<{ deepAnalysis: string; sources: { uri: string; title: string }[] } | null>(null);

  const handleGenerateExample = async () => {
    setIsGenerating(true);
    const themes = ["daily life", "travel", "emotions", "technology", "nature", "history", "science", "art", "social interactions", "abstract concepts"];
    const randomTheme = themes[Math.floor(Math.random() * themes.length)];
    setCurrentTheme(randomTheme);
    
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `Compare ${langA} and ${langB}. One simple sentence pair showing a structural difference. Theme: ${randomTheme}.
        Examples: "I work in an office", "I live in Spain", "I love Italy", "We are friends", "They should study", "She must go", "It may rain", "We might lose".
        Return JSON: {"source": {"sentence": "", "analysis": [{"t": "", "l": "", "null": false, "divergence": false, "note": ""}]}, "target": {"sentence": "", "analysis": [...]}}`,
        config: { 
          responseMimeType: "application/json",
          maxOutputTokens: 300,
          temperature: 0.4,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          seed: Math.floor(Math.random() * 1000000),
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              source: {
                type: Type.OBJECT,
                properties: {
                  sentence: { type: Type.STRING },
                  analysis: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        t: { type: Type.STRING },
                        l: { type: Type.STRING },
                        null: { type: Type.BOOLEAN },
                        divergence: { type: Type.BOOLEAN },
                        note: { type: Type.STRING }
                      },
                      required: ["t", "l"]
                    }
                  }
                },
                required: ["sentence", "analysis"]
              },
              target: {
                type: Type.OBJECT,
                properties: {
                  sentence: { type: Type.STRING },
                  analysis: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        t: { type: Type.STRING },
                        l: { type: Type.STRING },
                        null: { type: Type.BOOLEAN },
                        divergence: { type: Type.BOOLEAN },
                        note: { type: Type.STRING }
                      },
                      required: ["t", "l"]
                    }
                  }
                },
                required: ["sentence", "analysis"]
              }
            },
            required: ["source", "target"]
          }
        }
      });

      const text = response.text;
      if (!text) throw new Error("Empty response from AI");
      
      const cleanedText = text.trim().replace(/^```json\s*/, '').replace(/\s*```$/, '');
      
      const data = JSON.parse(cleanedText);
      if (data.source && data.target) {
        setStructures({
          [langA]: data.source,
          [langB]: data.target
        });
      }
    } catch (error) {
      console.error("Generation failed:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="space-y-8 pb-32">
      <header className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-end">
        <div className="lg:col-span-2">
          <h2 className="font-headline text-5xl font-extrabold tracking-tight text-primary mb-4">Linguistic Engine</h2>
          <p className="text-on-surface-variant max-w-2xl text-lg leading-relaxed">
            Comparative structural analysis across the Indo-European family. Adjust parameters to isolate specific morphosyntactic shifts.
          </p>
        </div>
        <div className="bg-surface-container-low p-6 rounded-xl space-y-4 border border-outline-variant">
          <div className="space-y-2">
            <label className="text-[10px] uppercase font-bold text-on-surface-variant">Comparison Pair</label>
            <div className="flex items-center gap-2">
              <select 
                value={langA} 
                onChange={(e) => setLangA(e.target.value as Language)}
                className="bg-white border border-outline-variant rounded px-2 py-1 text-xs font-bold text-primary"
              >
                {(['English', 'Spanish', 'Italian', 'French', 'German'] as Language[]).map(l => <option key={l} value={l}>{l}</option>)}
              </select>
              <ArrowRight className="w-4 h-4 text-secondary" />
              <select 
                value={langB} 
                onChange={(e) => setLangB(e.target.value as Language)}
                className="bg-white border border-outline-variant rounded px-2 py-1 text-xs font-bold text-primary"
              >
                {(['English', 'Spanish', 'Italian', 'French', 'German'] as Language[]).map(l => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
          </div>
          <button 
            onClick={handleGenerateExample}
            disabled={isGenerating}
            className="w-full bg-ink text-bg py-4 rounded-none text-[11px] font-mono uppercase tracking-[0.2em] hover:bg-ink/90 active:scale-[0.98] transition-all flex items-center justify-center gap-3 disabled:opacity-50 border-2 border-ink shadow-[2px_2px_0px_0px_rgba(20,20,20,1)] hover:shadow-none hover:translate-x-[2px] hover:translate-y-[2px] group"
          >
            {isGenerating ? <Zap className="w-5 h-5 animate-pulse text-tertiary" /> : <RefreshCw className="w-5 h-5 group-hover:rotate-180 transition-transform duration-500" />}
            {isGenerating ? 'Accelerating...' : 'Generate New Example'}
          </button>
        </div>
      </header>

      <div className="card-editorial border-2 border-ink shadow-[4px_4px_0px_0px_rgba(20,20,20,0.05)] relative overflow-hidden transition-all duration-500 hover:shadow-[8px_8px_0px_0px_rgba(20,20,20,0.08)]">
        <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 -mr-16 -mt-16 rounded-full blur-3xl" />
        <div className="flex items-center justify-between mb-12 relative z-10">
          <div className="space-y-1">
            <h3 className="font-headline text-3xl italic font-serif text-primary tracking-tight">Syntactic Topology</h3>
            <p className="text-[10px] text-on-surface-variant/60 uppercase tracking-widest font-mono">Structural Mapping Protocol</p>
          </div>
          <div className="flex items-center gap-3 px-4 py-2 bg-ink text-bg rounded-none font-mono text-[10px] uppercase tracking-widest">
            <GitBranch className="w-4 h-4" />
            <span>Active Comparison</span>
          </div>
        </div>

        {currentTheme && (
          <div className="mb-8 flex items-center justify-between relative z-10">
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-mono uppercase text-on-surface-variant/40">Thematic Context:</span>
              <span className="text-[10px] font-mono uppercase bg-secondary/10 text-secondary px-2 py-0.5 rounded-sm">{currentTheme}</span>
            </div>
            <button 
              onClick={handleDeepAnalysis}
              disabled={isDeepAnalyzing || isGenerating}
              className="flex items-center gap-2 px-3 py-1.5 bg-primary text-white text-[9px] font-mono uppercase tracking-wider rounded-sm hover:bg-primary/90 disabled:opacity-50 transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)]"
            >
              {isDeepAnalyzing ? <Loader2 className="w-3 h-3 animate-spin" /> : <BrainCircuit className="w-3 h-3" />}
              {isDeepAnalyzing ? 'Analyzing...' : 'Deep Structural Analysis'}
            </button>
          </div>
        )}

        {deepAnalysisResult && (
          <motion.div 
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="mb-8 p-6 bg-white border-2 border-primary/20 rounded-none relative z-10"
          >
            <div className="flex justify-between items-start mb-4">
              <h4 className="text-xs font-mono uppercase tracking-[0.2em] text-primary flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                Deep Research Findings
              </h4>
              <button onClick={() => setDeepAnalysisResult(null)} className="text-on-surface-variant hover:text-primary">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="prose prose-sm max-w-none text-[11px] leading-relaxed text-on-surface-variant mb-4">
              {deepAnalysisResult.deepAnalysis}
            </div>
            {deepAnalysisResult.sources && deepAnalysisResult.sources.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-4 border-t border-outline-variant">
                {deepAnalysisResult.sources.map((s, i) => (
                  <a key={i} href={s.uri} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 px-2 py-1 bg-secondary/10 text-secondary text-[8px] font-bold rounded uppercase hover:bg-secondary/20">
                    <Globe className="w-2 h-2" />
                    {s.title}
                  </a>
                ))}
              </div>
            )}
          </motion.div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 relative z-10">
          {[langA, langB].map((lang, idx) => (
            <div key={`${lang}-${idx}`} className="space-y-6">
              <span className="text-[10px] uppercase font-bold text-on-surface-variant tracking-widest">
                {lang} {lang === 'English' ? '(SVO)' : '(Pro-Drop)'}
              </span>
              <div className={`border-l-2 ${idx === 0 ? 'border-outline-variant' : 'border-secondary'} pl-6 space-y-4 relative group/row`}>
                <div className="flex items-center gap-2">
                  <input 
                    value={structures[lang]?.sentence || ''}
                    onChange={(e) => setStructures(prev => ({ ...prev, [lang]: { ...prev[lang] || { sentence: '', analysis: [] }, sentence: e.target.value } }))}
                    className={`text-3xl font-headline bg-transparent border-none focus:ring-0 w-full p-0 ${idx === 0 ? 'text-primary' : 'text-secondary italic'}`}
                  />
                  <button 
                    onClick={() => structures[lang] && onAddToLexicon(structures[lang].sentence, lang)}
                    className="opacity-0 group-hover/row:opacity-100 p-2 hover:bg-secondary/10 rounded-full transition-all text-secondary"
                    title="Add to Lexicon"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                  <button 
                    onClick={() => structures[lang] && handleAnalyzeFrequency(structures[lang].sentence, lang)}
                    disabled={analyzingFreq === structures[lang]?.sentence}
                    className="opacity-0 group-hover/row:opacity-100 p-2 hover:bg-secondary/10 rounded-full transition-all text-secondary"
                    title="Analyze Frequency"
                  >
                    {analyzingFreq === structures[lang]?.sentence ? <Loader2 className="w-5 h-5 animate-spin" /> : <BarChart3 className="w-5 h-5" />}
                  </button>
                </div>
                {freqResults[structures[lang]?.sentence || ''] && (
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 rounded ${
                      freqResults[structures[lang]?.sentence || ''] === 'High' ? 'bg-emerald-100 text-emerald-700' :
                      freqResults[structures[lang]?.sentence || ''] === 'Mid' ? 'bg-amber-100 text-amber-700' :
                      'bg-rose-100 text-rose-700'
                    }`}>
                      {freqResults[structures[lang]?.sentence || '']} Frequency
                    </span>
                  </div>
                )}
                <div className="flex gap-4 flex-wrap">
                  {structures[lang]?.analysis?.map((item, i) => (
                    <div key={i} className="flex flex-col items-center gap-1 group relative">
                      <input 
                        value={item.t || ''}
                        onChange={(e) => {
                          const newAnalysis = [...(structures[lang]?.analysis || [])];
                          newAnalysis[i] = { ...newAnalysis[i], t: e.target.value };
                          setStructures(prev => ({ ...prev, [lang]: { ...prev[lang] || { sentence: '', analysis: [] }, analysis: newAnalysis } }));
                        }}
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold text-center bg-transparent border transition-all ${
                          item.null ? 'border-dashed border-outline-variant text-on-surface-variant/40' : 
                          item.divergence ? 'bg-tertiary text-white border-tertiary ring-4 ring-tertiary/20' :
                          idx === 0 ? 'bg-primary text-white border-primary' : 'bg-secondary text-white border-secondary'
                        }`}
                      />
                      <input 
                        value={item.l || ''}
                        onChange={(e) => {
                          const newAnalysis = [...(structures[lang]?.analysis || [])];
                          newAnalysis[i] = { ...newAnalysis[i], l: e.target.value };
                          setStructures(prev => ({ ...prev, [lang]: { ...prev[lang] || { sentence: '', analysis: [] }, analysis: newAnalysis } }));
                        }}
                        className="text-[8px] font-bold text-on-surface-variant bg-transparent border-none text-center focus:ring-0 w-12"
                      />
                      <button 
                        onClick={() => handleAnalyzeFrequency(item.l, lang)}
                        disabled={analyzingFreq === item.l}
                        className="opacity-0 group-hover:opacity-100 p-1 hover:bg-secondary/10 rounded text-secondary transition-all"
                        title="Analyze Frequency"
                      >
                        {analyzingFreq === item.l ? <Loader2 className="w-2 h-2 animate-spin" /> : <BarChart3 className="w-2 h-2" />}
                      </button>
                      {freqResults[item.l] && (
                        <span className={`text-[7px] font-bold uppercase tracking-tighter px-1 rounded ${
                          freqResults[item.l] === 'High' ? 'bg-emerald-100 text-emerald-700' :
                          freqResults[item.l] === 'Mid' ? 'bg-amber-100 text-amber-700' :
                          'bg-rose-100 text-rose-700'
                        }`}>
                          {freqResults[item.l]}
                        </span>
                      )}
                      {item.divergence && item.note && (
                        <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-32 p-2 bg-primary text-white text-[8px] rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 shadow-xl text-center leading-tight">
                          {item.note}
                          <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-primary rotate-45" />
                        </div>
                      )}
                      {item.divergence && (
                        <div className="absolute -top-1 -right-1 w-2 h-2 bg-tertiary rounded-full border border-white animate-pulse" />
                      )}
                    </div>
                  ))}
                  <button 
                    onClick={() => {
                      const newAnalysis = [...structures[lang].analysis, { t: '?', l: 'NEW' }];
                      setStructures(prev => ({ ...prev, [lang]: { ...prev[lang], analysis: newAnalysis } }));
                    }}
                    className="w-8 h-8 rounded-full border border-dashed border-outline-variant flex items-center justify-center text-on-surface-variant/40 hover:bg-surface-container-high transition-colors"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card-editorial">
          <h4 className="text-[10px] uppercase font-bold text-on-surface-variant mb-4">Morphological Divergence</h4>
          <div className="space-y-4">
            <div className="flex justify-between items-center p-3 bg-surface-container-low rounded-lg">
              <span className="text-xs font-bold text-primary">Inflectional Density</span>
              <span className="text-xs font-bold text-secondary">{langA === 'English' ? 'Low' : 'High'} vs {langB === 'English' ? 'Low' : 'High'}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-surface-container-low rounded-lg">
              <span className="text-xs font-bold text-primary">Gender Agreement</span>
              <span className="text-xs font-bold text-secondary">{langA === 'English' ? 'None' : 'Binary'} vs {langB === 'English' ? 'None' : 'Binary'}</span>
            </div>
          </div>
        </div>
        <div className="card-editorial">
          <h4 className="text-[10px] uppercase font-bold text-on-surface-variant mb-4">Phonological Shift</h4>
          <div className="space-y-4">
            <div className="flex justify-between items-center p-3 bg-surface-container-low rounded-lg">
              <span className="text-xs font-bold text-primary">Vowel Inventory</span>
              <span className="text-xs font-bold text-secondary">{langA === 'English' ? '20+' : '5-7'} vs {langB === 'English' ? '20+' : '5-7'}</span>
            </div>
            <div className="flex justify-between items-center p-3 bg-surface-container-low rounded-lg">
              <span className="text-xs font-bold text-primary">Stress Pattern</span>
              <span className="text-xs font-bold text-secondary">Variable vs Fixed</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const CorpusScreen = ({ 
  initialView = 'console',
  onAddToLexicon
}: { 
  initialView?: 'console' | 'explore',
  onAddToLexicon: (word: string, lang: Language) => void
}) => {
  const [view, setView] = React.useState<'console' | 'explore'>(initialView);
  const [selectedSource, setSelectedSource] = React.useState(CORPUS_SOURCES[0]);
  const [query, setQuery] = React.useState('epiphany');
  const [exploreFilter, setExploreFilter] = React.useState<Language | 'all'>('all');
  const [activeRegister, setActiveRegister] = React.useState('Academic');
  const [isExecuting, setIsExecuting] = React.useState(false);
  const [concordanceResults, setConcordanceResults] = React.useState<any[]>([]);
  const [showOperatorMenu, setShowOperatorMenu] = React.useState(false);
  const [extractedUnits, setExtractedUnits] = React.useState<any[]>([]);
  const [isExtracting, setIsExtracting] = React.useState(false);
  const [analyzingFreq, setAnalyzingFreq] = React.useState<string | null>(null);
  const [freqResults, setFreqResults] = React.useState<Record<string, 'High' | 'Mid' | 'Low'>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<'concordance' | 'collocations' | 'sketch'>('concordance');
  const [wordSketch, setWordSketch] = React.useState<{ modifiers: string[], verbs: string[], prepositions: string[] } | null>(null);
  const [isGeneratingSketch, setIsGeneratingSketch] = React.useState(false);

  const collocates = React.useMemo(() => {
    if (!concordanceResults.length) return { left: [], right: [] };
    const leftWords: Record<string, number> = {};
    const rightWords: Record<string, number> = {};
    const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must', 'it', 'he', 'she', 'they', 'we', 'you', 'i', 'me', 'him', 'her', 'us', 'them', 'my', 'your', 'his', 'their', 'our', 'this', 'that', 'these', 'those', 'which', 'who', 'whom', 'whose', 'what', 'how', 'why', 'when', 'where', 'not', 'no', 'yes', 'so', 'if', 'then', 'than', 'because', 'while', 'until', 'since', 'about', 'against', 'between', 'into', 'through', 'during', 'before', 'after', 'above', 'below', 'up', 'down', 'out', 'off', 'over', 'under', 'again', 'further', 'then', 'once', 'here', 'there', 'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'only', 'own', 'same', 'too', 'very', 's', 't', 'can', 'will', 'just', 'don', 'should', 'now', 'la', 'le', 'les', 'un', 'une', 'des', 'et', 'ou', 'mais', 'dans', 'sur', 'à', 'pour', 'de', 'avec', 'par', 'comme', 'est', 'sont', 'était', 'étaient', 'être', 'été', 'étant', 'avoir', 'a', 'ont', 'avait', 'avaient', 'eu', 'ayant', 'il', 'elle', 'ils', 'elles', 'nous', 'vous', 'je', 'tu', 'me', 'te', 'se', 'lui', 'leur', 'mon', 'ton', 'son', 'ma', 'ta', 'sa', 'mes', 'tes', 'ses', 'notre', 'votre', 'leur', 'nos', 'vos', 'leurs', 'ce', 'cet', 'cette', 'ces', 'qui', 'que', 'quoi', 'dont', 'où', 'quand', 'comment', 'pourquoi', 'ne', 'pas', 'plus', 'jamais', 'rien', 'personne', 'aucun', 'aucune', 'ni', 'sans', 'sous', 'vers', 'chez', 'malgré', 'depuis', 'pendant', 'avant', 'après', 'derrière', 'devant', 'entre', 'parmi', 'contre', 'en', 'y', 'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o', 'pero', 'en', 'sobre', 'a', 'para', 'de', 'con', 'por', 'como', 'es', 'son', 'era', 'eran', 'ser', 'sido', 'siendo', 'tener', 'tiene', 'tienen', 'tenía', 'tenían', 'tenido', 'teniendo', 'él', 'ella', 'ellos', 'ellas', 'nosotros', 'nosotras', 'vosotros', 'vosotras', 'yo', 'tú', 'me', 'te', 'se', 'le', 'les', 'mi', 'tu', 'su', 'mis', 'tus', 'sus', 'nuestro', 'nuestra', 'nuestros', 'nuestras', 'vuestro', 'vuestra', 'vuestros', 'vuestras', 'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'esos', 'esas', 'aquel', 'aquella', 'aquellos', 'aquellas', 'que', 'quien', 'quienes', 'cual', 'cuales', 'cuanto', 'cuanta', 'cuantos', 'cuantas', 'como', 'cuando', 'donde', 'porque', 'no', 'nunca', 'jamás', 'nada', 'nadie', 'ninguno', 'ninguna', 'ni', 'sin', 'bajo', 'hacia', 'hasta', 'desde', 'durante', 'antes', 'después', 'detrás', 'delante', 'entre', 'contra', 'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'un', 'e', 'o', 'ma', 'in', 'su', 'a', 'per', 'di', 'con', 'da', 'come', 'è', 'sono', 'era', 'erano', 'essere', 'stato', 'stata', 'stati', 'state', 'essendo', 'avere', 'ha', 'hanno', 'aveva', 'avevano', 'avuto', 'avuta', 'avuti', 'avute', 'avendo', 'lui', 'lei', 'loro', 'noi', 'voi', 'io', 'tu', 'mi', 'ti', 'si', 'gli', 'le', 'mio', 'mia', 'miei', 'mie', 'tuo', 'tua', 'tuoi', 'tue', 'suo', 'sua', 'suoi', 'sue', 'nostro', 'nostra', 'nostri', 'nostre', 'vostro', 'vostra', 'vostri', 'vostre', 'questo', 'questa', 'questi', 'queste', 'quello', 'quella', 'quelli', 'quelle', 'che', 'chi', 'cui', 'quale', 'quali', 'quanto', 'quanta', 'quanti', 'quante', 'come', 'quando', 'dove', 'perché', 'non', 'mai', 'niente', 'nessuno', 'nessuna', 'né', 'senza', 'sotto', 'verso', 'fino', 'da', 'durante', 'prima', 'dopo', 'dietro', 'davanti', 'tra', 'fra', 'contro', 'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einer', 'eines', 'einem', 'einen', 'und', 'oder', 'aber', 'in', 'auf', 'an', 'zu', 'für', 'von', 'mit', 'bei', 'als', 'ist', 'sind', 'war', 'waren', 'sein', 'gewesen', 'sei', 'seien', 'haben', 'hat', 'hatte', 'hatten', 'gehabt', 'habe', 'hätten', 'er', 'sie', 'es', 'wir', 'ihr', 'ich', 'du', 'mich', 'dich', 'sich', 'ihm', 'ihnen', 'mein', 'meine', 'meiner', 'meines', 'meinem', 'meinen', 'dein', 'deine', 'deiner', 'deines', 'deinem', 'deinen', 'sein', 'seine', 'seiner', 'seines', 'seinem', 'seinen', 'ihr', 'ihre', 'ihrer', 'ihres', 'ihrem', 'ihren', 'unser', 'unsere', 'unserer', 'unseres', 'unserem', 'unseren', 'euer', 'euere', 'eurer', 'eures', 'eurem', 'euren', 'dieser', 'diese', 'dieses', 'diesen', 'diesem', 'jener', 'jene', 'jenes', 'jenen', 'jenem', 'welcher', 'welche', 'welches', 'welchen', 'welchem', 'wer', 'was', 'wie', 'wo', 'wann', 'warum', 'nicht', 'nie', 'nichts', 'niemand', 'kein', 'keine', 'keiner', 'keines', 'keinem', 'keinen', 'weder', 'noch', 'ohne', 'unter', 'über', 'vor', 'hinter', 'neben', 'zwischen', 'gegen', 'aus', 'seit', 'nach', 'während', 'bis', 'durch', 'um']);
    
    concordanceResults.forEach(r => {
      const lWords = r.l.toLowerCase().replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter((w: string) => w.length > 2 && !stopWords.has(w));
      const rWords = r.r.toLowerCase().replace(/[^\p{L}\s]/gu, '').split(/\s+/).filter((w: string) => w.length > 2 && !stopWords.has(w));

      lWords.forEach((w: string) => { leftWords[w] = (leftWords[w] || 0) + 1; });
      rWords.forEach((w: string) => { rightWords[w] = (rightWords[w] || 0) + 1; });
    });

    const formatCollocates = (words: Record<string, number>) => 
      Object.entries(words)
        .map(([word, count]) => ({ word, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 15);

    return {
      left: formatCollocates(leftWords),
      right: formatCollocates(rightWords)
    };
  }, [concordanceResults]);

  const handleExportCSV = () => {
    if (concordanceResults.length === 0) return;
    const headers = "Source,Left Context,Keyword,Right Context\n";
    const csv = concordanceResults.map(r => `"${r.s.replace(/"/g, '""')}","${r.l.replace(/"/g, '""')}","${r.k.replace(/"/g, '""')}","${r.r.replace(/"/g, '""')}"`).join('\n');
    const blob = new Blob([headers + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `corpus_export_${query.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const commonOperators = [
    { label: 'Verb', value: '[v*]', description: 'Part-of-speech: Verb' },
    { label: 'Noun', value: '[n*]', description: 'Part-of-speech: Noun' },
    { label: 'Adj', value: '[j*]', description: 'Part-of-speech: Adjective' },
    { label: 'Adv', value: '[r*]', description: 'Part-of-speech: Adverb' },
    { label: 'Wildcard', value: '*', description: 'Any word' },
    { label: 'Regex', value: '/^...$/', description: 'Regular Expression' },
    { label: 'Lemma', value: '{...}', description: 'Search by Lemma' },
  ];

  const insertOperator = (op: string) => {
    setQuery(prev => prev + (prev.endsWith(' ') || prev === '' ? '' : ' ') + op);
    setShowOperatorMenu(false);
  };

  const handleBulkImportCorpus = () => {
    const rawData = prompt("Paste your corpus lines here (e.g., 'CORPUS LINE 1: ...text...'):");
    if (!rawData) return;

    const lines = rawData.split('\n').filter(l => l.trim().length > 0);
    const newResults = lines.map((line, index) => {
      // Try to strip "CORPUS LINE X: " prefix
      const cleanLine = line.replace(/^CORPUS LINE \d+:\s*/i, '').trim();
      
      // Simple heuristic to split into L, K, R if possible, otherwise put all in K
      // For these specific lines, they are mostly full sentences.
      return {
        s: 'USER: IMP',
        l: '',
        k: cleanLine,
        r: ''
      };
    });

    setConcordanceResults(prev => [...newResults, ...prev]);
    setView('console');
  };

  const handleExecuteQuery = React.useCallback(async () => {
    if (!query.trim() || isExecuting) return;
    setIsExecuting(true);
    setConcordanceResults([]); // Clear previous results immediately
    setExtractedUnits([]);
    setWordSketch(null);
    setError(null);
    
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Generate 20 realistic concordance lines (KWIC format) for the linguistic query or utterance "${query}" in ${selectedSource.lang === 'All' ? 'all supported languages (English, Italian, Spanish, French, German)' : selectedSource.lang}. 
        
        If the query is a natural language utterance (e.g., "How are you?"), find or generate realistic examples of it in the target language(s).
        
        Linguistic Query Syntax Guide:
        - [v*]: Any verb
        - [n*]: Any noun
        - [j*]: Any adjective
        - [r*]: Any adverb
        - *: Wildcard for any single word
        - {word}: Search for the lemma of "word" (all inflected forms)
        - /regex/: Regular expression search
        - "phrase": Exact phrase search
        - register: ${activeRegister}
        - source: ${selectedSource.name}
        
        Return exactly 20 lines if possible, or as many as you can find up to 20.
        Return the data as a JSON array of objects.`,
        config: { 
          responseMimeType: "application/json",
          maxOutputTokens: 2048,
          
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                s: { type: Type.STRING, description: "Short source name (e.g. 'BNC: ACAD')" },
                l: { type: Type.STRING, description: "Left context (max 40 chars)" },
                k: { type: Type.STRING, description: "The keyword or phrase matching the query" },
                r: { type: Type.STRING, description: "Right context (max 40 chars)" }
              },
              required: ["s", "l", "k", "r"]
            }
          }
        }
      });

      let rawText = (response.text || "[]").trim();
      
      // Clean potential markdown blocks
      rawText = rawText.replace(/^```json\s*/, '').replace(/\s*```$/, '').trim();

      // Basic JSON repair for truncation
      if (rawText.startsWith('[') && !rawText.endsWith(']')) {
        console.warn("Detected truncated JSON, attempting repair...");
        // Try to find the last complete object
        const lastCompleteObject = rawText.lastIndexOf('}');
        if (lastCompleteObject !== -1) {
          rawText = rawText.substring(0, lastCompleteObject + 1) + ']';
        } else {
          rawText += ']';
        }
      }

      try {
        const data = JSON.parse(rawText);
        setConcordanceResults(Array.isArray(data) ? data : []);
      } catch (parseError) {
        console.error("JSON Parse failed after repair:", parseError, rawText);
        throw parseError;
      }
    } catch (error: any) {
      console.error("Corpus query failed:", error);
      const errorMsg = error.message || (typeof error === 'object' ? JSON.stringify(error) : String(error));
      if (errorMsg.includes('429') || errorMsg.includes('RESOURCE_EXHAUSTED')) {
        setError("Rate limit reached. Please wait a moment and try again.");
      } else {
        setError("An error occurred. Please try again.");
      }
      // Fallback to some mock data if AI fails
      setConcordanceResults([
        { s: 'ERR: SYS', l: '...failed to retrieve live data for', k: query, r: 'please check connection...' }
      ]);
    } finally {
      setIsExecuting(false);
    }
  }, [query, selectedSource, activeRegister, isExecuting]);

  const handleGenerateWordSketch = async () => {
    if (concordanceResults.length === 0) return;
    setIsGeneratingSketch(true);
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Analyze these concordance lines for the keyword "${query}" and generate a Word Sketch.
        Extract the most common grammatical relations:
        - Modifiers (adjectives/adverbs modifying the keyword)
        - Verbs (if the keyword is a noun, verbs it is the subject or object of; if it's a verb, adverbs or subjects)
        - Prepositions (prepositions commonly following or preceding it)
        
        Lines:
        ${concordanceResults.map(r => `${r.l} ${r.k} ${r.r}`).join('\n')}`,
        config: {
          responseMimeType: "application/json",
          maxOutputTokens: 1024,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              modifiers: { type: Type.ARRAY, items: { type: Type.STRING } },
              verbs: { type: Type.ARRAY, items: { type: Type.STRING } },
              prepositions: { type: Type.ARRAY, items: { type: Type.STRING } }
            }
          }
        }
      });
      const data = JSON.parse(response.text.replace(/^```json\s*/, '').replace(/\s*```$/, '').trim() || "{}");
      setWordSketch(data);
    } catch (error) {
      console.error("Word Sketch failed:", error);
    } finally {
      setIsGeneratingSketch(false);
    }
  };

  const handleExtractLexicalUnits = async () => {
    if (concordanceResults.length === 0) return;
    setIsExtracting(true);
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Analyze these concordance lines and extract 10 key lexical units (words, chunks, idioms, or collocations) that are relevant for a learner of ${selectedSource.lang}.
        Include the standard IPA transcription for each extracted unit.
        
        Lines:
        ${concordanceResults.map(r => `${r.l} ${r.k} ${r.r}`).join('\n')}`,
        config: {
          responseMimeType: "application/json",
          maxOutputTokens: 2048,
          
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING },
                type: { type: Type.STRING, enum: ["Lemma", "Chunk", "Bundle", "Collocation"] },
                definition: { type: Type.STRING },
                ipa: { type: Type.STRING }
              },
              required: ["text", "type", "definition", "ipa"]
            }
          }
        }
      });
      const rawText = response.text || "[]";
      const data = JSON.parse(rawText.replace(/^```json\s*/, '').replace(/\s*```$/, '').trim());
      setExtractedUnits(data);
    } catch (error) {
      console.error("Extraction failed:", error);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleAnalyzeFrequency = async (word: string) => {
    setAnalyzingFreq(word);
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Analyze the frequency of the ${selectedSource.lang} word/phrase: "${word}" in general usage and specialized corpora.
        
        Return a JSON object with a single field "freq" which must be one of: "High", "Mid", or "Low".`,
        config: { 
          responseMimeType: "application/json",
          
        }
      });

      const data = JSON.parse(response.text || "{}");
      if (data.freq) {
        setFreqResults(prev => ({ ...prev, [word]: data.freq }));
      }
    } catch (error) {
      console.error("Frequency analysis failed:", error);
    } finally {
      setAnalyzingFreq(null);
    }
  };

  // Initial load and reactive updates
  React.useEffect(() => {
    handleExecuteQuery();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSource, activeRegister]);

  const filteredExplore = CORPUS_SOURCES.filter(s => exploreFilter === 'all' || s.lang === exploreFilter);

  return (
    <div className="space-y-8 pb-32">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-secondary font-bold tracking-widest uppercase text-[10px] mb-2">Advanced Corpus Interface</p>
          <h2 className="text-5xl font-headline font-bold text-primary tracking-tight">
            {view === 'console' ? 'Corpus Research Console' : 'Corpus Library Explorer'}
          </h2>
        </div>
        <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant">
          <button 
            onClick={() => setView('console')}
            className={`px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all flex items-center gap-2 ${
              view === 'console' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            Console
          </button>
          <button 
            onClick={() => setView('explore')}
            className={`px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all flex items-center gap-2 ${
              view === 'explore' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            <Database className="w-4 h-4" />
            Explore
          </button>
          <button 
            onClick={handleBulkImportCorpus}
            className="px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all flex items-center gap-2 text-secondary hover:bg-secondary/10"
          >
            <Plus className="w-4 h-4" />
            Bulk Import
          </button>
        </div>
      </header>

      {error && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-3"
        >
          <AlertCircle className="w-5 h-5 text-red-500" />
          <p className="text-sm font-medium text-red-700">{error}</p>
        </motion.div>
      )}

      {view === 'console' ? (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 card-editorial border-2 border-primary/10 shadow-[8px_8px_0px_0px_rgba(var(--primary-rgb),0.05)] hover:shadow-[12px_12px_0px_0px_rgba(var(--primary-rgb),0.08)] transition-all">
              <div className="flex justify-between items-center mb-6">
                <label className="text-[10px] font-black uppercase tracking-[0.3em] text-secondary bg-secondary/10 px-4 py-1.5 rounded-md border border-secondary/20 shadow-[0_0_20px_rgba(242,125,38,0.15)]">Utterance & Linguistic Search</label>
                <div className="relative">
                  <button 
                    onClick={() => setShowOperatorMenu(!showOperatorMenu)}
                    className="flex items-center gap-1 text-[10px] font-bold text-secondary hover:bg-secondary/5 px-2 py-1 rounded transition-colors"
                  >
                    <Plus className="w-3 h-3" /> Insert Operator
                  </button>
                  <AnimatePresence>
                    {showOperatorMenu && (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 10 }}
                        className="absolute right-0 mt-2 w-48 bg-white border border-outline-variant rounded-xl shadow-xl z-30 overflow-hidden"
                      >
                        <div className="p-2 border-b border-outline-variant bg-surface-container-low">
                          <p className="text-[8px] font-bold uppercase tracking-widest text-on-surface-variant">Common Operators</p>
                        </div>
                        <div className="max-h-64 overflow-y-auto">
                          {commonOperators.map(op => (
                            <button
                              key={op.label}
                              onClick={() => insertOperator(op.value)}
                              className="w-full text-left px-4 py-2 hover:bg-secondary/5 flex flex-col transition-colors"
                            >
                              <span className="text-xs font-bold text-primary">{op.label} <code className="text-[10px] text-secondary ml-1">{op.value}</code></span>
                              <span className="text-[8px] text-on-surface-variant uppercase">{op.description}</span>
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
              <div className="relative flex items-center group">
                <input 
                  className="w-full bg-white border-2 border-outline-variant rounded-2xl py-6 pl-14 pr-12 text-2xl font-headline focus:border-secondary focus:ring-[12px] focus:ring-secondary/5 outline-none transition-all placeholder:text-on-surface-variant/20 shadow-[inset_0_2px_4px_rgba(0,0,0,0.05)] group-hover:border-primary/30 font-medium"
                  placeholder="Search any utterance, lemma {word}, or POS [v*]..."
                  value={query || ''}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleExecuteQuery()}
                />
                <Search className="absolute left-5 w-7 h-7 text-on-surface-variant/30 group-focus-within:text-secondary transition-colors" />
                {query && (
                  <div className="absolute right-36 flex items-center gap-1">
                    <button 
                      onClick={() => {
                        setQuery('');
                        setConcordanceResults([]);
                        setExtractedUnits([]);
                        setWordSketch(null);
                      }}
                      className="p-1.5 hover:bg-surface-container-high rounded-full transition-colors"
                      title="Clear Search & Results"
                    >
                      <X className="w-5 h-5 text-on-surface-variant/40" />
                    </button>
                  </div>
                )}
                <button 
                  onClick={handleExecuteQuery}
                  disabled={isExecuting}
                  className="absolute right-3 bg-primary text-white px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-1.5 disabled:opacity-50 hover:bg-primary/90 hover:scale-[1.02] active:scale-[0.98] transition-all shadow-[0_2px_10px_rgba(var(--primary-rgb),0.3)]"
                >
                  {isExecuting ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Execute'} <ChevronRight className="w-3 h-3" />
                </button>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {commonOperators.slice(0, 4).map(op => (
                  <button 
                    key={op.label}
                    onClick={() => insertOperator(op.value)}
                    className="px-3 py-1 bg-surface-container-high text-primary text-[10px] font-bold rounded-full hover:bg-secondary/10 transition-colors flex items-center gap-1"
                  >
                    <Plus className="w-2 h-2" /> {op.label}
                  </button>
                ))}
                <div className="h-4 w-px bg-outline-variant mx-1 self-center" />
                <span className="text-[8px] font-bold text-on-surface-variant/40 uppercase self-center tracking-widest">Supports Regex & POS Tagging</span>
              </div>
            </div>

            <div className="lg:col-span-4 bg-surface-container-low rounded-xl p-6 space-y-6 border border-outline-variant">
              <h3 className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Corpus Parameters</h3>
              <div className="space-y-4">
                <div>
                  <label className="text-[10px] font-bold text-primary block mb-2">Source Repository</label>
                  <select 
                    value={selectedSource.id}
                    onChange={(e) => setSelectedSource(CORPUS_SOURCES.find(s => s.id === e.target.value)!)}
                    className="w-full bg-white border border-outline-variant text-sm rounded-lg p-2 font-bold text-primary"
                  >
                    {CORPUS_SOURCES.map(source => (
                      <option key={source.id} value={source.id}>{source.name} ({source.lang})</option>
                    ))}
                  </select>
                  <p className="mt-2 text-[10px] text-on-surface-variant italic">{selectedSource.description} • {selectedSource.size}</p>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-primary block mb-2">Register Filter</label>
                  <div className="grid grid-cols-2 gap-2">
                    {['Academic', 'Spoken', 'Fiction', 'News'].map((r) => (
                      <button 
                        key={r} 
                        onClick={() => setActiveRegister(r)}
                        className={`text-[10px] py-2 rounded font-bold uppercase transition-all ${activeRegister === r ? 'bg-secondary text-white shadow-sm' : 'bg-white text-primary border border-outline-variant hover:bg-surface-container-high'}`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="card-editorial overflow-hidden p-0">
            <div className="p-4 border-b border-outline-variant flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-surface-container-low/30">
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-3">
                  <h3 className="text-xl font-headline font-bold text-primary">Corpus Results</h3>
                  <span className="px-2 py-0.5 bg-primary/10 text-primary text-[10px] font-bold rounded-full border border-primary/20">
                    {concordanceResults.length} matches
                  </span>
                </div>
                <div className="flex bg-surface-container-high p-1 rounded-lg border border-outline-variant">
                  <button 
                    onClick={() => setActiveTab('concordance')}
                    className={`px-3 py-1 rounded text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === 'concordance' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant hover:text-primary'}`}
                  >
                    Concordance
                  </button>
                  <button 
                    onClick={() => setActiveTab('collocations')}
                    className={`px-3 py-1 rounded text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === 'collocations' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant hover:text-primary'}`}
                  >
                    Collocations
                  </button>
                  <button 
                    onClick={() => {
                      setActiveTab('sketch');
                      if (!wordSketch) handleGenerateWordSketch();
                    }}
                    className={`px-3 py-1 rounded text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === 'sketch' ? 'bg-white text-primary shadow-sm' : 'text-on-surface-variant hover:text-primary'}`}
                  >
                    Word Sketch
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {concordanceResults.length > 0 && (
                  <>
                    <button 
                      onClick={handleExtractLexicalUnits}
                      disabled={isExtracting}
                      className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-widest rounded-lg border border-primary/20 hover:bg-primary/20 transition-all disabled:opacity-50"
                    >
                      {isExtracting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />} Extract Units
                    </button>
                    <button 
                      onClick={() => {
                        concordanceResults.forEach(res => onAddToLexicon(res.k, selectedSource.lang));
                      }}
                      className="flex items-center gap-2 px-3 py-1.5 bg-secondary/10 text-secondary text-[10px] font-bold uppercase tracking-widest rounded-lg border border-secondary/20 hover:bg-secondary/20 transition-all"
                    >
                      <Plus className="w-3 h-3" /> Add All
                    </button>
                    <button 
                      onClick={handleExportCSV}
                      className="flex items-center gap-2 px-3 py-1.5 bg-surface-container-high text-on-surface-variant text-[10px] font-bold uppercase tracking-widest rounded-lg border border-outline-variant hover:bg-surface-container-highest transition-all"
                    >
                      <Download className="w-3 h-3" /> Export CSV
                    </button>
                  </>
                )}
                <span className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest opacity-50 ml-2">
                  Source: {selectedSource.name}
                </span>
              </div>
            </div>

            {extractedUnits.length > 0 && (
              <div className="p-6 bg-surface-container-low/50 border-b border-outline-variant">
                <div className="flex items-center gap-2 mb-4">
                  <Layers className="w-4 h-4 text-primary" />
                  <h4 className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">Extracted Lexical Units</h4>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                  {extractedUnits.map((unit, idx) => (
                    <div key={idx} className="bg-white p-3 rounded-xl border border-outline-variant shadow-sm hover:shadow-md transition-all group">
                      <div className="flex justify-between items-start mb-1">
                        <span className="text-[8px] font-bold px-1.5 py-0.5 bg-secondary/10 text-secondary rounded uppercase">{unit.type}</span>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button 
                            onClick={() => handleAnalyzeFrequency(unit.text)}
                            disabled={analyzingFreq === unit.text}
                            className="p-1 hover:bg-primary/10 rounded text-primary"
                            title="Analyze Frequency"
                          >
                            {analyzingFreq === unit.text ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <BarChart3 className="w-2.5 h-2.5" />}
                          </button>
                          <button 
                            onClick={() => onAddToLexicon(unit.text, selectedSource.lang)}
                            className="p-1 hover:bg-primary/10 rounded text-primary"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <p className="text-sm font-bold text-primary mb-1">{unit.text}</p>
                      {unit.ipa && <p className="text-[10px] font-mono text-on-surface-variant mb-1">/{unit.ipa}/</p>}
                      {freqResults[unit.text] && (
                        <span className={`text-[8px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded mb-1 inline-block ${
                          freqResults[unit.text] === 'High' ? 'bg-emerald-100 text-emerald-700' :
                          freqResults[unit.text] === 'Mid' ? 'bg-amber-100 text-amber-700' :
                          'bg-rose-100 text-rose-700'
                        }`}>
                          {freqResults[unit.text]} Freq
                        </span>
                      )}
                      <p className="text-[10px] text-on-surface-variant line-clamp-2 italic leading-tight">{unit.definition}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {activeTab === 'sketch' && (
              <div className="p-6 bg-white rounded-b-xl border-x border-b border-outline-variant shadow-sm">
                <div className="flex items-center gap-2 mb-6">
                  <Network className="w-5 h-5 text-primary" />
                  <h3 className="text-lg font-headline font-bold text-primary">Word Sketch: {query}</h3>
                </div>
                {isGeneratingSketch ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-4">
                    <Loader2 className="w-8 h-8 animate-spin text-secondary" />
                    <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Generating Grammatical Relations...</p>
                  </div>
                ) : wordSketch ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant">
                      <h4 className="text-[10px] font-bold uppercase tracking-widest text-secondary mb-4 border-b border-outline-variant pb-2">Modifiers</h4>
                      <div className="flex flex-wrap gap-2">
                        {wordSketch.modifiers?.map((mod, i) => (
                          <span key={i} className="px-2 py-1 bg-white border border-outline-variant rounded text-xs font-bold text-primary shadow-sm">{mod}</span>
                        ))}
                        {(!wordSketch.modifiers || wordSketch.modifiers.length === 0) && <span className="text-xs text-on-surface-variant italic">No significant modifiers found.</span>}
                      </div>
                    </div>
                    <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant">
                      <h4 className="text-[10px] font-bold uppercase tracking-widest text-emerald-600 mb-4 border-b border-outline-variant pb-2">Verbs</h4>
                      <div className="flex flex-wrap gap-2">
                        {wordSketch.verbs?.map((verb, i) => (
                          <span key={i} className="px-2 py-1 bg-white border border-outline-variant rounded text-xs font-bold text-primary shadow-sm">{verb}</span>
                        ))}
                        {(!wordSketch.verbs || wordSketch.verbs.length === 0) && <span className="text-xs text-on-surface-variant italic">No significant verbs found.</span>}
                      </div>
                    </div>
                    <div className="bg-surface-container-low p-4 rounded-xl border border-outline-variant">
                      <h4 className="text-[10px] font-bold uppercase tracking-widest text-purple-600 mb-4 border-b border-outline-variant pb-2">Prepositions</h4>
                      <div className="flex flex-wrap gap-2">
                        {wordSketch.prepositions?.map((prep, i) => (
                          <span key={i} className="px-2 py-1 bg-white border border-outline-variant rounded text-xs font-bold text-primary shadow-sm">{prep}</span>
                        ))}
                        {(!wordSketch.prepositions || wordSketch.prepositions.length === 0) && <span className="text-xs text-on-surface-variant italic">No significant prepositions found.</span>}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <p className="text-sm text-on-surface-variant">No Word Sketch available. Try generating one.</p>
                    <button 
                      onClick={handleGenerateWordSketch}
                      className="mt-4 px-4 py-2 bg-primary text-white rounded-lg text-xs font-bold uppercase tracking-widest"
                    >
                      Generate Word Sketch
                    </button>
                  </div>
                )}
              </div>
            )}
            {activeTab === 'concordance' ? (
              <div className="overflow-x-auto bg-white rounded-b-xl border-x border-b border-outline-variant shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-surface-container-low">
                    <tr>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase text-on-surface-variant">Source</th>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase text-on-surface-variant text-right">Left Context</th>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase text-on-surface-variant text-center">Keyword</th>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase text-on-surface-variant">Right Context</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {isExecuting ? (
                      <tr>
                        <td colSpan={4} className="px-6 py-12 text-center">
                          <div className="flex flex-col items-center gap-4">
                            <Loader2 className="w-8 h-8 animate-spin text-secondary" />
                            <p className="text-xs font-bold text-on-surface-variant uppercase tracking-widest">Querying Linguistic Database (Generating 100 results)...</p>
                          </div>
                        </td>
                      </tr>
                    ) : concordanceResults.length > 0 ? (
                      concordanceResults.map((row, i) => (
                        <tr key={i} className="hover:bg-surface-container-low transition-colors group/row">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <span className="text-[8px] font-bold px-2 py-1 bg-surface-container-high rounded">{row.s}</span>
                              <div className="flex items-center gap-1 opacity-0 group-hover/row:opacity-100 transition-all">
                                <button 
                                  onClick={() => handleAnalyzeFrequency(row.k)}
                                  disabled={analyzingFreq === row.k}
                                  className="p-1 hover:bg-secondary/10 rounded text-secondary"
                                  title="Analyze Frequency"
                                >
                                  {analyzingFreq === row.k ? <Loader2 className="w-3 h-3 animate-spin" /> : <BarChart3 className="w-3 h-3" />}
                                </button>
                                <button 
                                  onClick={() => onAddToLexicon(row.k, selectedSource.lang)}
                                  className="p-1 hover:bg-secondary/10 rounded text-secondary"
                                  title="Add to Lexicon"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm font-headline italic text-on-surface-variant text-right">{row.l}</td>
                          <td className="px-6 py-4 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <span className="text-sm font-headline font-bold text-secondary">{row.k}</span>
                              {freqResults[row.k] && (
                                <span className={`text-[7px] font-bold uppercase tracking-tighter px-1 rounded ${
                                  freqResults[row.k] === 'High' ? 'bg-emerald-100 text-emerald-700' :
                                  freqResults[row.k] === 'Mid' ? 'bg-amber-100 text-amber-700' :
                                  'bg-rose-100 text-rose-700'
                                }`}>
                                  {freqResults[row.k]}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm font-headline italic text-on-surface-variant">{row.r}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={4} className="px-6 py-12 text-center text-on-surface-variant italic text-sm">
                          No results found for "{query}". Try adjusting your query or filters.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="bg-white rounded-b-xl border-x border-b border-outline-variant shadow-sm p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div>
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-4 flex items-center gap-2">
                      <ArrowLeft className="w-3 h-3" /> Left Collocates (L1-L3)
                    </h4>
                    {collocates.left.length > 0 ? (
                      <div className="space-y-2">
                        {collocates.left.map((c, i) => (
                          <div key={i} className="flex items-center gap-3 group">
                            <span className="text-[10px] font-mono text-on-surface-variant/50 w-4">{i + 1}.</span>
                            <div className="flex-1 bg-surface-container-low h-6 rounded overflow-hidden relative">
                              <div 
                                className="absolute top-0 left-0 h-full bg-primary/20 transition-all" 
                                style={{ width: `${(c.count / collocates.left[0].count) * 100}%` }}
                              />
                              <span className="absolute top-1/2 -translate-y-1/2 left-2 text-xs font-bold text-primary z-10">{c.word}</span>
                            </div>
                            <span className="text-[10px] font-bold text-on-surface-variant w-8 text-right">{c.count}</span>
                            <button 
                              onClick={() => { setQuery(c.word); handleExecuteQuery(); }}
                              className="opacity-0 group-hover:opacity-100 p-1 hover:bg-secondary/10 rounded text-secondary transition-opacity"
                              title="Search this collocate"
                            >
                              <Search className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm italic text-on-surface-variant">No significant left collocates found.</p>
                    )}
                  </div>
                  <div>
                    <h4 className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant mb-4 flex items-center gap-2 justify-end">
                      Right Collocates (R1-R3) <ArrowRight className="w-3 h-3" />
                    </h4>
                    {collocates.right.length > 0 ? (
                      <div className="space-y-2">
                        {collocates.right.map((c, i) => (
                          <div key={i} className="flex items-center gap-3 group flex-row-reverse">
                            <span className="text-[10px] font-mono text-on-surface-variant/50 w-4 text-right">{i + 1}.</span>
                            <div className="flex-1 bg-surface-container-low h-6 rounded overflow-hidden relative">
                              <div 
                                className="absolute top-0 right-0 h-full bg-secondary/20 transition-all" 
                                style={{ width: `${(c.count / collocates.right[0].count) * 100}%` }}
                              />
                              <span className="absolute top-1/2 -translate-y-1/2 right-2 text-xs font-bold text-secondary z-10">{c.word}</span>
                            </div>
                            <span className="text-[10px] font-bold text-on-surface-variant w-8 text-left">{c.count}</span>
                            <button 
                              onClick={() => { setQuery(c.word); handleExecuteQuery(); }}
                              className="opacity-0 group-hover:opacity-100 p-1 hover:bg-primary/10 rounded text-primary transition-opacity"
                              title="Search this collocate"
                            >
                              <Search className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm italic text-on-surface-variant text-right">No significant right collocates found.</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="space-y-6">
          <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant overflow-x-auto max-w-full">
            {(['all', 'English', 'Spanish', 'Italian', 'French', 'German'] as (Language | 'all')[]).map(lang => (
              <button
                key={lang}
                onClick={() => setExploreFilter(lang)}
                className={`px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap ${
                  exploreFilter === lang ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredExplore.map(source => (
              <motion.div 
                layout
                key={source.id}
                className="card-editorial flex flex-col justify-between hover:shadow-lg transition-shadow border-t-4 border-secondary"
              >
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <span className="text-[8px] font-bold uppercase tracking-widest px-2 py-1 bg-secondary/10 text-secondary rounded">
                      {source.lang}
                    </span>
                    <span className="text-[8px] font-bold text-on-surface-variant uppercase">
                      {source.size}
                    </span>
                  </div>
                  <h3 className="text-2xl font-headline font-bold text-primary mb-2">{source.name}</h3>
                  <p className="text-sm text-on-surface-variant mb-4 leading-relaxed">{source.description}</p>
                  
                  <div className="space-y-2 mb-6">
                    <div className="flex justify-between text-[10px]">
                      <span className="font-bold text-on-surface-variant uppercase">Period</span>
                      <span className="italic">{source.period}</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {source.register.map(r => (
                        <span key={r} className="text-[8px] px-1.5 py-0.5 bg-surface-container-high rounded text-primary font-medium">
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2 mb-4">
                    {source.url && (
                      <a 
                        href={source.url} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-ink text-bg text-[8px] font-bold uppercase tracking-widest hover:bg-ink/90 transition-colors rounded"
                      >
                        <Globe className="w-3 h-3" />
                        Official
                      </a>
                    )}
                    {source.downloadUrl && (
                      <a 
                        href={source.downloadUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-secondary text-white text-[8px] font-bold uppercase tracking-widest hover:bg-secondary/90 transition-colors rounded shadow-sm"
                      >
                        <Download className="w-3 h-3" />
                        Download
                      </a>
                    )}
                  </div>
                </div>

                <button 
                  onClick={() => {
                    setSelectedSource(source);
                    setView('console');
                  }}
                  className="w-full py-3 bg-primary text-white rounded-lg font-bold text-[10px] uppercase tracking-widest hover:bg-primary/90 transition-colors flex items-center justify-center gap-2"
                >
                  Load into Console <ArrowRight className="w-4 h-4" />
                </button>
              </motion.div>
            ))}
          </div>

          <div className="mt-16 border-t border-outline-variant pt-16">
            <div className="flex flex-col lg:flex-row gap-12">
              <div className="lg:w-1/3">
                <p className="text-[10px] font-bold text-secondary uppercase tracking-[0.2em] mb-4">Methodology</p>
                <h3 className="text-4xl font-headline font-bold text-primary tracking-tight leading-none mb-6">
                  Building a <br />Professional <br /><span className="italic text-secondary">Corpus</span>
                </h3>
                <div className="h-1 w-12 bg-secondary" />
              </div>
              
              <div className="lg:w-2/3 grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="card-editorial bg-surface-container-low border-l-4 border-primary">
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-primary mb-4 flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                    Data Type Selection
                  </h4>
                  <p className="text-sm text-on-surface-variant leading-relaxed mb-4">
                    The primary decision in corpus construction is the balance between <span className="font-bold text-primary">Spoken</span> and <span className="font-bold text-primary">Written</span> data.
                  </p>
                  <ul className="space-y-3">
                    <li className="flex gap-3 items-start">
                      <div className="mt-1.5 w-1.5 h-1.5 rounded-full bg-secondary shrink-0" />
                      <p className="text-[11px] text-on-surface-variant"><span className="font-bold">Written:</span> Simpler to aggregate due to the vast availability of digital text online.</p>
                    </li>
                    <li className="flex gap-3 items-start">
                      <div className="mt-1.5 w-1.5 h-1.5 rounded-full bg-secondary shrink-0" />
                      <p className="text-[11px] text-on-surface-variant"><span className="font-bold">Spoken:</span> Significantly more complex; requires high-fidelity recording and labor-intensive transcription.</p>
                    </li>
                  </ul>
                </div>

                <div className="card-editorial bg-surface-container-low border-l-4 border-secondary">
                  <h4 className="text-[10px] font-bold uppercase tracking-widest text-secondary mb-4 flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-secondary" />
                    Transcription Paradigms
                  </h4>
                  <p className="text-sm text-on-surface-variant leading-relaxed mb-4">
                    Transcription quality dictates the analytical depth of the resulting corpus.
                  </p>
                  <div className="space-y-4">
                    <div className="p-3 bg-white/50 rounded border border-outline-variant">
                      <p className="text-[10px] font-bold text-primary uppercase mb-1">Broad Transcription</p>
                      <p className="text-[11px] text-on-surface-variant italic">Word-for-word accounts. Sufficient for general pedagogical and teaching purposes.</p>
                    </div>
                    <div className="p-3 bg-white/50 rounded border border-outline-variant">
                      <p className="text-[10px] font-bold text-secondary uppercase mb-1">Narrow / Fine-Textured</p>
                      <p className="text-[11px] text-on-surface-variant italic">High-granularity detail including vocal quality, pitch, emphasis, and precise phonetic pronunciation.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const LexicalPracticeSession = ({ 
  unit, 
  onClose, 
  onUpdateMastery 
}: { 
  unit: LexicalUnit, 
  onClose: () => void, 
  onUpdateMastery: (newMastery: number, exerciseType: 'fill' | 'sentence' | 'flashcard' | 'pronunciation') => void 
}) => {
  const [exerciseType, setExerciseType] = React.useState<'flashcard' | 'fill' | 'example' | 'translate' | 'pronunciation'>('flashcard');
  const [isFlipped, setIsFlipped] = React.useState(false);
  const [userInput, setUserInput] = React.useState('');
  const [feedback, setFeedback] = React.useState<{ status: 'correct' | 'incorrect' | 'neutral', message: string } | null>(null);
  const [exampleSentence, setExampleSentence] = React.useState<{ text: string, translation: string } | null>(null);
  const [translationTarget, setTranslationTarget] = React.useState<string | null>(null);
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [blankedText, setBlankedText] = React.useState<{ original: string, display: string, blank: string }>({ original: '', display: '', blank: '' });
  const [isListening, setIsListening] = React.useState(false);
  const [isRecording, setIsRecording] = React.useState(false);

  const handleStartRecording = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Speech recognition is not supported in this browser.");
      return;
    }

    const recognition = new SpeechRecognition();
    
    // Map languages to BCP 47 tags
    const langMap: Record<string, string> = {
      'English': 'en-US',
      'Spanish': 'es-ES',
      'French': 'fr-FR',
      'German': 'de-DE',
      'Italian': 'it-IT',
      'Portuguese': 'pt-PT',
      'Russian': 'ru-RU',
      'Chinese': 'zh-CN',
      'Japanese': 'ja-JP',
      'Korean': 'ko-KR'
    };
    
    recognition.lang = langMap[unit.lang] || 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsRecording(true);
      setFeedback(null);
      setUserInput('');
    };

    recognition.onresult = (event: any) => {
      const transcript = event.results[0][0].transcript;
      setUserInput(transcript);
      
      const normalizedTarget = unit.text.toLowerCase().replace(/[.,!?¿¡]/g, '').trim();
      const normalizedTranscript = transcript.toLowerCase().replace(/[.,!?¿¡]/g, '').trim();
      
      if (normalizedTranscript === normalizedTarget || normalizedTranscript.includes(normalizedTarget) || normalizedTarget.includes(normalizedTranscript)) {
        setFeedback({ status: 'correct', message: `Great! You said: "${transcript}"` });
        playFeedbackAudio(true);
        onUpdateMastery(Math.min(100, unit.mastery + 10), 'pronunciation');
      } else {
        setFeedback({ status: 'incorrect', message: `You said: "${transcript}". Try again!` });
        playFeedbackAudio(false);
        onUpdateMastery(Math.max(0, unit.mastery - 2), 'pronunciation');
      }
    };

    recognition.onerror = (event: any) => {
      console.error("Speech recognition error", event.error);
      setFeedback({ status: 'incorrect', message: `Error: ${event.error}. Please try again.` });
      setIsRecording(false);
    };

    recognition.onend = () => {
      setIsRecording(false);
    };

    recognition.start();
  };

  const playFeedbackAudio = async (isCorrect: boolean) => {
    try {
      const ai = getGeminiClient();
      const text = isCorrect ? "Correct!" : "Not quite.";
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        await playAudioData(base64Audio);
      }
    } catch (error) {
      console.error("Feedback TTS failed:", error);
    }
  };

  const handleListen = async () => {
    if (isListening) return;
    setIsListening(true);
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: unit.text }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: unit.lang === 'English' ? 'Kore' : 'Zephyr' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        await playAudioData(base64Audio);
      }
    } catch (error) {
      console.error("TTS failed:", error);
    } finally {
      setIsListening(false);
    }
  };

  React.useEffect(() => {
    if (exerciseType === 'fill') {
      const words = unit.text.split(' ');
      if (words.length > 1) {
        const blankIndex = Math.floor(Math.random() * words.length);
        const blank = words[blankIndex];
        const display = words.map((w, i) => i === blankIndex ? '_____' : w).join(' ');
        setBlankedText({ original: unit.text, display, blank });
      } else {
        // For single words, maybe hide a few characters?
        const mid = Math.floor(unit.text.length / 2);
        const blank = unit.text.slice(mid, mid + 3);
        const display = unit.text.replace(blank, '___');
        setBlankedText({ original: unit.text, display, blank });
      }
    }
  }, [exerciseType, unit.text]);

  const handleCheckFill = () => {
    if (userInput.toLowerCase().trim() === blankedText.blank.toLowerCase().trim()) {
      setFeedback({ status: 'correct', message: 'Excellent! You identified the missing part correctly.' });
      playFeedbackAudio(true);
      onUpdateMastery(Math.min(100, unit.mastery + 5), 'fill');
    } else {
      setFeedback({ status: 'incorrect', message: `Not quite. The missing part was "${blankedText.blank}".` });
      playFeedbackAudio(false);
      onUpdateMastery(Math.max(0, unit.mastery - 2), 'fill');
    }
  };

  const handleGenerateExample = async () => {
    setIsGenerating(true);
    setFeedback(null);
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `Generate a natural example sentence in ${unit.lang} using the lexical chunk/bundle: "${unit.text}".
        Provide the sentence and its English translation.
        Return as a JSON object: { "text": "...", "translation": "..." }`,
        config: { responseMimeType: "application/json" }
      });

      const data = JSON.parse(response.text || "{}");
      setExampleSentence(data);
    } catch (error) {
      console.error("Example generation failed:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCheckExample = async () => {
    if (!userInput) return;
    setIsGenerating(true);
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `Evaluate this ${unit.lang} sentence for grammatical correctness and natural usage of the chunk "${unit.text}".
        User Sentence: "${userInput}"
        
        Provide:
        - status: "correct" or "incorrect"
        - message: detailed feedback in English. If incorrect, explain why and provide a better version.
        Return as a JSON object.`,
        config: { responseMimeType: "application/json" }
      });

      const data = JSON.parse(response.text || "{}");
      setFeedback(data);
      if (data.status === 'correct') {
        playFeedbackAudio(true);
        onUpdateMastery(Math.min(100, unit.mastery + 8), 'sentence');
      } else {
        playFeedbackAudio(false);
        onUpdateMastery(Math.max(0, unit.mastery - 2), 'sentence');
      }
    } catch (error) {
      console.error("Evaluation failed:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateTranslation = async () => {
    setIsGenerating(true);
    setFeedback(null);
    setUserInput('');
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `Generate a short English sentence that would naturally be translated into ${unit.lang} using the chunk "${unit.text}".
        Return as a JSON object: { "english": "..." }`,
        config: { responseMimeType: "application/json" }
      });
      const data = JSON.parse(response.text || "{}");
      setTranslationTarget(data.english);
    } catch (error) {
      console.error("Translation generation failed:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCheckTranslation = async () => {
    if (!userInput || !translationTarget) return;
    setIsGenerating(true);
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `Evaluate this ${unit.lang} translation of the English sentence: "${translationTarget}".
        The translation MUST use the chunk "${unit.text}".
        User Translation: "${userInput}"
        
        Provide:
        - status: "correct" or "incorrect"
        - message: detailed feedback in English.
        Return as a JSON object.`,
        config: { responseMimeType: "application/json" }
      });

      const data = JSON.parse(response.text || "{}");
      setFeedback(data);
      if (data.status === 'correct') {
        playFeedbackAudio(true);
        onUpdateMastery(Math.min(100, unit.mastery + 10), 'sentence');
      } else {
        playFeedbackAudio(false);
        onUpdateMastery(Math.max(0, unit.mastery - 3), 'sentence');
      }
    } catch (error) {
      console.error("Translation check failed:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-[600px] bg-surface-container-lowest rounded-3xl border border-outline-variant overflow-hidden flex flex-col">
      <div className="p-6 border-b border-outline-variant flex justify-between items-center bg-white">
        <div className="flex items-center gap-4">
          <button 
            onClick={onClose}
            className="p-2 hover:bg-surface-container-high rounded-full transition-colors"
          >
            <ArrowLeft className="w-5 h-5 text-on-surface-variant" />
          </button>
          <div>
            <h3 className="text-xl font-headline font-bold text-primary italic">{unit.text}</h3>
            <p className="text-[10px] font-bold text-secondary uppercase tracking-widest">{unit.type} • {unit.lang}</p>
          </div>
          <button 
            onClick={handleListen}
            disabled={isListening}
            className="p-2 hover:bg-secondary/10 rounded-full transition-all text-secondary disabled:opacity-50"
            title="Listen to Pronunciation"
          >
            {isListening ? <Loader2 className="w-5 h-5 animate-spin" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
        <div className="flex items-center gap-6">
          <div className="text-right">
            <p className="text-[8px] font-bold text-on-surface-variant uppercase tracking-widest mb-1">Mastery</p>
            <div className="flex items-center gap-2">
              <div className="w-24 h-1.5 bg-surface-container-highest rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${unit.mastery}%` }}
                  className="h-full bg-secondary"
                />
              </div>
              <span className="text-xs font-bold text-primary">{unit.mastery}%</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 p-8 flex flex-col items-center justify-center max-w-3xl mx-auto w-full">
        {/* Linguistic Context */}
        {(unit.note || (unit.collocations && unit.collocations.length > 0)) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full mb-8">
            {unit.note && (
              <div className="p-4 bg-primary/5 rounded-xl border border-primary/10">
                <h4 className="text-[10px] font-bold uppercase tracking-widest text-primary mb-2 flex items-center gap-2">
                  <Info className="w-3 h-3" />
                  Philological Note
                </h4>
                <p className="text-xs text-on-surface-variant leading-relaxed italic">
                  {unit.note}
                </p>
              </div>
            )}
            {unit.collocations && unit.collocations.length > 0 && (
              <div className="p-4 bg-secondary/5 rounded-xl border border-secondary/10">
                <h4 className="text-[10px] font-bold uppercase tracking-widest text-secondary mb-2 flex items-center gap-2">
                  <Link2 className="w-3 h-3" />
                  Common Collocations
                </h4>
                <div className="flex flex-wrap gap-2">
                  {unit.collocations.map((col, i) => (
                    <span key={i} className="px-2 py-1 bg-white border border-secondary/20 rounded text-[10px] text-secondary font-medium">
                      {col}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant mb-12">
          <button 
            onClick={() => {
              setExerciseType('flashcard');
              setIsFlipped(false);
              setFeedback(null);
            }}
            className={`px-6 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${exerciseType === 'flashcard' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
          >
            Flashcards
          </button>
          <button 
            onClick={() => {
              setExerciseType('fill');
              setUserInput('');
              setFeedback(null);
            }}
            className={`px-6 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${exerciseType === 'fill' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
          >
            Fill in the Blank
          </button>
          <button 
            onClick={() => {
              setExerciseType('example');
              setUserInput('');
              setFeedback(null);
              setExampleSentence(null);
            }}
            className={`px-6 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${exerciseType === 'example' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
          >
            Sentence Generation
          </button>
          <button 
            onClick={() => {
              setExerciseType('translate');
              setUserInput('');
              setFeedback(null);
              setTranslationTarget(null);
              handleGenerateTranslation();
            }}
            className={`px-6 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${exerciseType === 'translate' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
          >
            Translation
          </button>
          <button 
            onClick={() => {
              setExerciseType('pronunciation');
              setUserInput('');
              setFeedback(null);
            }}
            className={`px-6 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${exerciseType === 'pronunciation' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
          >
            Pronunciation
          </button>
        </div>

        {exerciseType === 'flashcard' ? (
          <div className="w-full max-w-md space-y-8">
            <div className="perspective-1000 h-[300px] w-full cursor-pointer" onClick={() => setIsFlipped(!isFlipped)}>
              <motion.div 
                animate={{ rotateY: isFlipped ? 180 : 0 }}
                transition={{ duration: 0.6, type: "spring", stiffness: 260, damping: 20 }}
                className="relative w-full h-full preserve-3d"
              >
                {/* Front */}
                <div className="absolute inset-0 backface-hidden bg-white rounded-3xl border-2 border-outline-variant flex flex-col items-center justify-center p-8 shadow-sm">
                  <p className="text-[10px] font-bold text-secondary uppercase tracking-[0.2em] mb-4">Front</p>
                  <h4 className="text-4xl font-headline font-bold text-primary italic text-center leading-tight">
                    {unit.text}
                  </h4>
                  <p className="mt-8 text-[10px] font-bold text-on-surface-variant/40 uppercase tracking-widest">Click to flip</p>
                </div>
                {/* Back */}
                <div className="absolute inset-0 backface-hidden bg-white rounded-3xl border-2 border-primary/20 flex flex-col items-center justify-center p-8 shadow-sm [transform:rotateY(180deg)]">
                  <p className="text-[10px] font-bold text-primary uppercase tracking-[0.2em] mb-4">Back</p>
                  <div className="text-center space-y-4">
                    <p className="text-xl text-on-surface font-medium leading-relaxed">
                      {unit.definition}
                    </p>
                    {unit.translation && (
                      <p className="text-sm text-on-surface-variant italic">
                        {unit.translation}
                      </p>
                    )}
                  </div>
                </div>
              </motion.div>
            </div>

            {isFlipped && (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-4 justify-center"
              >
                <button 
                  onClick={() => {
                    playFeedbackAudio(false);
                    onUpdateMastery(Math.max(0, unit.mastery - 5), 'flashcard');
                    setIsFlipped(false);
                  }}
                  className="flex-1 px-6 py-3 rounded-2xl border-2 border-rose-200 text-rose-700 font-bold uppercase tracking-widest text-[10px] hover:bg-rose-50 transition-all"
                >
                  Still Learning
                </button>
                <button 
                  onClick={() => {
                    playFeedbackAudio(true);
                    onUpdateMastery(Math.min(100, unit.mastery + 10), 'flashcard');
                    setIsFlipped(false);
                  }}
                  className="flex-1 px-6 py-3 rounded-2xl bg-primary text-white font-bold uppercase tracking-widest text-[10px] hover:bg-primary/90 transition-all shadow-md"
                >
                  Got It!
                </button>
              </motion.div>
            )}
          </div>
        ) : exerciseType === 'fill' ? (
          <div className="w-full space-y-8 text-center">
            <div className="space-y-4">
              <p className="text-[10px] font-bold text-secondary uppercase tracking-[0.2em]">Complete the Phrase</p>
              <h4 className="text-4xl font-headline font-bold text-primary italic leading-tight">
                {blankedText.display}
              </h4>
              <p className="text-sm text-on-surface-variant italic">"{unit.definition}"</p>
            </div>

            <div className="max-w-md mx-auto space-y-4">
              <input 
                type="text"
                placeholder="Type the missing part..."
                value={userInput || ''}
                onChange={(e) => setUserInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !feedback && handleCheckFill()}
                disabled={!!feedback}
                className="w-full bg-white border-2 border-outline-variant rounded-2xl px-6 py-4 text-center text-xl font-medium focus:border-primary outline-none transition-all disabled:opacity-50"
              />
              
              {!feedback ? (
                <button 
                  onClick={handleCheckFill}
                  disabled={!userInput}
                  className="w-full bg-primary text-white py-4 rounded-2xl font-bold uppercase tracking-widest hover:bg-primary/90 transition-all disabled:opacity-50"
                >
                  Check Answer
                </button>
              ) : (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`p-6 rounded-2xl border ${feedback.status === 'correct' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}
                >
                  <div className="flex items-center justify-center gap-2 mb-2">
                    {feedback.status === 'correct' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                    <span className="font-bold uppercase text-xs tracking-widest">{feedback.status}</span>
                  </div>
                  <p className="text-sm">{feedback.message}</p>
                  <button 
                    onClick={() => {
                      setUserInput('');
                      setFeedback(null);
                      // Trigger new blank
                      const words = unit.text.split(' ');
                      const blankIndex = Math.floor(Math.random() * words.length);
                      const blank = words[blankIndex];
                      const display = words.map((w, i) => i === blankIndex ? '_____' : w).join(' ');
                      setBlankedText({ original: unit.text, display, blank });
                    }}
                    className="mt-4 text-[10px] font-bold uppercase tracking-widest underline"
                  >
                    Next Exercise
                  </button>
                </motion.div>
              )}
            </div>
          </div>
        ) : exerciseType === 'example' ? (
          <div className="w-full space-y-8">
            <div className="text-center space-y-4">
              <p className="text-[10px] font-bold text-secondary uppercase tracking-[0.2em]">Creative Application</p>
              <h4 className="text-3xl font-headline font-bold text-primary italic">
                Use "{unit.text}" in a sentence
              </h4>
              <div className="flex justify-center gap-4">
                <button 
                  onClick={handleGenerateExample}
                  disabled={isGenerating}
                  className="flex items-center gap-2 text-[10px] font-bold text-secondary hover:underline disabled:opacity-50"
                >
                  {isGenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                  Generate AI Example
                </button>
              </div>
            </div>

            {exampleSentence && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-6 bg-secondary/5 border border-secondary/20 rounded-2xl italic text-center"
              >
                <p className="text-lg text-primary mb-2">"{exampleSentence.text}"</p>
                <p className="text-xs text-on-surface-variant">{exampleSentence.translation}</p>
              </motion.div>
            )}

            <div className="max-w-xl mx-auto space-y-4">
              <textarea 
                placeholder={`Write a sentence in ${unit.lang} using the chunk...`}
                value={userInput || ''}
                onChange={(e) => setUserInput(e.target.value)}
                rows={3}
                disabled={!!feedback || isGenerating}
                className="w-full bg-white border-2 border-outline-variant rounded-2xl px-6 py-4 text-lg font-medium focus:border-primary outline-none transition-all disabled:opacity-50 resize-none"
              />
              
              {!feedback ? (
                <button 
                  onClick={handleCheckExample}
                  disabled={!userInput || isGenerating}
                  className="w-full bg-primary text-white py-4 rounded-2xl font-bold uppercase tracking-widest hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isGenerating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Submit Sentence
                </button>
              ) : (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`p-6 rounded-2xl border ${feedback.status === 'correct' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}
                >
                  <div className="flex items-center justify-center gap-2 mb-2">
                    {feedback.status === 'correct' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                    <span className="font-bold uppercase text-xs tracking-widest">{feedback.status}</span>
                  </div>
                  <p className="text-sm">{feedback.message}</p>
                  <button 
                    onClick={() => {
                      setUserInput('');
                      setFeedback(null);
                      setExampleSentence(null);
                    }}
                    className="mt-4 text-[10px] font-bold uppercase tracking-widest underline"
                  >
                    Try Another
                  </button>
                </motion.div>
              )}
            </div>
          </div>
        ) : exerciseType === 'translate' ? (
          <div className="w-full space-y-8">
            <div className="text-center space-y-4">
              <p className="text-[10px] font-bold text-secondary uppercase tracking-[0.2em]">Translation Challenge</p>
              <h4 className="text-3xl font-headline font-bold text-primary italic">
                Translate to {unit.lang}
              </h4>
              {translationTarget ? (
                <div className="p-6 bg-surface-container-low border border-outline-variant rounded-2xl">
                  <p className="text-xl text-primary font-medium">"{translationTarget}"</p>
                  <p className="text-[10px] font-bold text-on-surface-variant/60 uppercase mt-2 tracking-widest">Must use: {unit.text}</p>
                </div>
              ) : (
                <div className="h-24 flex items-center justify-center">
                  <Loader2 className="w-8 h-8 animate-spin text-secondary" />
                </div>
              )}
            </div>

            <div className="max-w-xl mx-auto space-y-4">
              <textarea 
                placeholder={`Type your translation here...`}
                value={userInput || ''}
                onChange={(e) => setUserInput(e.target.value)}
                rows={3}
                disabled={!!feedback || isGenerating || !translationTarget}
                className="w-full bg-white border-2 border-outline-variant rounded-2xl px-6 py-4 text-lg font-medium focus:border-primary outline-none transition-all disabled:opacity-50 resize-none"
              />
              
              {!feedback ? (
                <button 
                  onClick={handleCheckTranslation}
                  disabled={!userInput || isGenerating || !translationTarget}
                  className="w-full bg-primary text-white py-4 rounded-2xl font-bold uppercase tracking-widest hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isGenerating && <Loader2 className="w-4 h-4 animate-spin" />}
                  Check Translation
                </button>
              ) : (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`p-6 rounded-2xl border ${feedback.status === 'correct' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}
                >
                  <div className="flex items-center justify-center gap-2 mb-2">
                    {feedback.status === 'correct' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                    <span className="font-bold uppercase text-xs tracking-widest">{feedback.status}</span>
                  </div>
                  <p className="text-sm">{feedback.message}</p>
                  <button 
                    onClick={handleGenerateTranslation}
                    className="mt-4 text-[10px] font-bold uppercase tracking-widest underline"
                  >
                    Next Sentence
                  </button>
                </motion.div>
              )}
            </div>
          </div>
        ) : exerciseType === 'pronunciation' ? (
          <div className="w-full space-y-8">
            <div className="text-center space-y-4">
              <p className="text-[10px] font-bold text-secondary uppercase tracking-[0.2em]">Pronunciation Practice</p>
              <h4 className="text-3xl font-headline font-bold text-primary italic">
                Say "{unit.text}"
              </h4>
              <div className="flex justify-center gap-4">
                <button 
                  onClick={handleListen}
                  disabled={isListening}
                  className="flex items-center gap-2 text-[10px] font-bold text-secondary hover:underline disabled:opacity-50"
                >
                  {isListening ? <Loader2 className="w-3 h-3 animate-spin" /> : <Volume2 className="w-3 h-3" />}
                  Listen First
                </button>
              </div>
            </div>

            <div className="max-w-xl mx-auto space-y-4 text-center">
              {!feedback ? (
                <button 
                  onClick={handleStartRecording}
                  disabled={isRecording}
                  className={`w-32 h-32 rounded-full mx-auto flex items-center justify-center transition-all ${isRecording ? 'bg-rose-500 text-white animate-pulse shadow-xl shadow-rose-500/20' : 'bg-surface-container-high text-primary hover:bg-primary hover:text-white'}`}
                >
                  {isRecording ? <Loader2 className="w-12 h-12 animate-spin" /> : <Mic className="w-12 h-12" />}
                </button>
              ) : (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`p-6 rounded-2xl border ${feedback.status === 'correct' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}
                >
                  <div className="flex items-center justify-center gap-2 mb-2">
                    {feedback.status === 'correct' ? <CheckCircle2 className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                    <span className="font-bold uppercase text-xs tracking-widest">{feedback.status}</span>
                  </div>
                  <p className="text-sm">{feedback.message}</p>
                  <button 
                    onClick={() => {
                      setUserInput('');
                      setFeedback(null);
                    }}
                    className="mt-4 text-[10px] font-bold uppercase tracking-widest underline"
                  >
                    Try Again
                  </button>
                </motion.div>
              )}
              {isRecording && <p className="text-xs text-rose-500 font-bold uppercase tracking-widest animate-pulse">Listening...</p>}
            </div>
          </div>
        ) : null}
      </div>

      <div className="p-6 bg-surface-container-low border-t border-outline-variant flex justify-center gap-12">
        <div className="flex flex-col items-center gap-1">
          <span className="text-[8px] font-bold text-on-surface-variant/40 uppercase tracking-widest">Spaced Repetition</span>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5].map(i => (
              <div key={i} className={`w-2 h-2 rounded-full ${i <= Math.ceil(unit.mastery / 20) ? 'bg-secondary' : 'bg-surface-container-highest'}`} />
            ))}
          </div>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span className="text-[8px] font-bold text-on-surface-variant/40 uppercase tracking-widest">Next Review</span>
          <span className="text-[10px] font-bold text-primary uppercase">In 4 Days</span>
        </div>
      </div>
    </div>
  );
};

const PracticeScreen = ({
  lessons,
  setLessons,
  onAddToLexicon,
  lexicalUnits
}: {
  lessons: Partial<Record<Language, any>>,
  setLessons: React.Dispatch<React.SetStateAction<Partial<Record<Language, any>>>>,
  onAddToLexicon: (word: string, lang: Language) => void,
  lexicalUnits: LexicalUnit[]
}) => {
  const { profile, targetLang } = useFirebase();
  const [activeLang, setActiveLang] = React.useState<Language>(targetLang || 'Italian');
  const [activeTab, setActiveTab] = React.useState<'phonology' | 'lexical'>('phonology');

  React.useEffect(() => {
    if (targetLang) {
      setActiveLang(targetLang);
    }
  }, [targetLang]);

  const [lexicalSearch, setLexicalSearch] = React.useState('');
  const [isGenerating, setIsGenerating] = React.useState(false);
  const [isGeneratingLexical, setIsGeneratingLexical] = React.useState(false);
  const [isListening, setIsListening] = React.useState(false);
  const [isRecording, setIsRecording] = React.useState(false);
  const [matchScore, setMatchScore] = React.useState<number | null>(null);
  const [isAnalyzing, setIsAnalyzing] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [customUtterance, setCustomUtterance] = React.useState('');
  const [practicingUnit, setPracticingUnit] = React.useState<LexicalUnit | null>(null);
  const [practiceMode, setPracticeMode] = React.useState<'list' | 'exercise' | 'quiz'>('list');
  const [quizUnits, setQuizUnits] = React.useState<LexicalUnit[]>([]);
  const [currentQuizIdx, setCurrentQuizIdx] = React.useState(0);

  const mediaRecorderRef = React.useRef<MediaRecorder | null>(null);
  const audioChunksRef = React.useRef<Blob[]>([]);

  const { addLexicalUnit, updateMastery } = useFirebase();

  const handleToggleRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      setIsAnalyzing(true);
      
      // Simulate analysis
      setTimeout(() => {
        setIsAnalyzing(false);
        const score = Math.floor(Math.random() * (98 - 72 + 1)) + 72;
        setMatchScore(score);
        
        if (score >= 90) setFeedback("Excellent! Your pronunciation is spot on.");
        else if (score >= 80) setFeedback("Great job! Just a few minor adjustments needed.");
        else setFeedback("Good attempt. Focus on the vowel sounds and try again.");
      }, 2000);
    } else {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        audioChunksRef.current = [];

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };

        recorder.start();
        setIsRecording(true);
        setMatchScore(null);
        setFeedback(null);
      } catch (err) {
        console.error("Error accessing microphone:", err);
        alert("Could not access microphone. Please check permissions.");
      }
    }
  };

  const handleReset = () => {
    setMatchScore(null);
    setIsRecording(false);
    setIsAnalyzing(false);
    setFeedback(null);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleStartQuiz = () => {
    const langUnits = lexicalUnits.filter(u => u.lang === activeLang);
    if (langUnits.length < 3) {
      alert(`Add at least 3 units for ${activeLang} to start a quiz!`);
      return;
    }
    const shuffled = [...langUnits].sort(() => 0.5 - Math.random()).slice(0, 5);
    setQuizUnits(shuffled);
    setCurrentQuizIdx(0);
    setPracticeMode('quiz');
  };

  const handleListen = async () => {
    if (isListening) return;
    setIsListening(true);
    try {
      const ai = getGeminiClient();
      const textToSpeak = currentLesson.utterance.replace(/"/g, '');
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: textToSpeak }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: activeLang === 'English' ? 'Kore' : 'Zephyr' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        await playAudioData(base64Audio);
      }
    } catch (error) {
      console.error("TTS failed:", error);
    } finally {
      setIsListening(false);
    }
  };

  const handleGenerateLexicalUnits = async () => {
    setIsGeneratingLexical(true);
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Generate 20 high-frequency lexical chunks or lexical bundles for ${activeLang}.
        
        For each, provide:
        - text: the phrase
        - type: "Chunk" or "Bundle"
        - lang: "${activeLang}"
        - mastery: a random number between 0 and 30
        - definition: a brief English definition
        - ipa: the IPA transcription of the phrase
        Return as a JSON array of objects.`,
        config: { 
          responseMimeType: "application/json",
          
        }
      });

      const newUnits = JSON.parse(response.text || "[]");
      for (const unit of newUnits) {
        await addLexicalUnit({ 
          text: unit.text, 
          lang: unit.lang as Language, 
          type: unit.type as any,
          mastery: unit.mastery,
          definition: unit.definition,
          ipa: unit.ipa
        });
      }
    } catch (error) {
      console.error("Lexical generation failed:", error);
    } finally {
      setIsGeneratingLexical(false);
    }
  };

  const handleGeneratePhonology = async () => {
    if (!customUtterance) return;
    setIsGenerating(true);
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Analyze the phonology of this ${activeLang} utterance: "${customUtterance}".
        
        Provide:
        - translation: English translation
        - ipa: an array of IPA transcriptions for each word
        - phonemes: an array of objects { p: "phoneme", label: "description", status: "Correct|Interference", color: "secondary|tertiary", tip: "optional tip" }
        Return as a JSON object.`,
        config: { 
          responseMimeType: "application/json",
          
        }
      });

      const data = JSON.parse(response.text || "{}");
      setLessons(prev => ({
        ...prev,
        [activeLang]: {
          ...data,
          utterance: `"${customUtterance}"`
        }
      }));
      setCustomUtterance('');
    } catch (error) {
      console.error("Phonology generation failed:", error);
    } finally {
      setIsGenerating(false);
    }
  };

  const currentLesson = lessons[activeLang];

  if (activeTab === 'lexical' && practiceMode === 'exercise' && practicingUnit) {
    return (
      <LexicalPracticeSession 
        unit={practicingUnit} 
        onClose={() => {
          setPracticeMode('list');
          setPracticingUnit(null);
        }}
        onUpdateMastery={async (newMastery, type) => {
          if (practicingUnit.id) {
            await updateMastery(practicingUnit.id, newMastery, type);
          }
        }}
      />
    );
  }

  if (activeTab === 'lexical' && practiceMode === 'quiz' && quizUnits.length > 0) {
    const currentUnit = quizUnits[currentQuizIdx];
    return (
      <LexicalPracticeSession 
        unit={currentUnit} 
        onClose={() => {
          if (currentQuizIdx < quizUnits.length - 1) {
            setCurrentQuizIdx(prev => prev + 1);
          } else {
            setPracticeMode('list');
          }
        }}
        onUpdateMastery={async (newMastery, type) => {
          if (currentUnit.id) {
            await updateMastery(currentUnit.id, newMastery, type);
          }
        }}
      />
    );
  }

  return (
    <div className="space-y-8 pb-32">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-headline text-5xl font-bold text-primary mb-4">Practice Hub</h2>
          <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant w-fit mb-4">
            <button 
              onClick={() => setActiveTab('phonology')}
              className={`px-6 py-2.5 rounded-lg text-[10px] font-bold uppercase tracking-[0.2em] transition-all relative overflow-hidden ${
                activeTab === 'phonology' 
                  ? 'bg-primary text-white shadow-[0_0_20px_rgba(0,0,0,0.2)] scale-105 z-10' 
                  : 'text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              {activeTab === 'phonology' && (
                <motion.div 
                  layoutId="activeTabGlow"
                  className="absolute inset-0 bg-gradient-to-r from-secondary/20 to-transparent pointer-events-none"
                />
              )}
              Phonology Hub
            </button>
            <button 
              onClick={() => setActiveTab('lexical')}
              className={`px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === 'lexical' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              Lexical Study
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className="bg-secondary-container text-on-secondary-container px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest">{activeLang}</span>
            <span className="text-on-surface-variant text-xs">{activeTab === 'phonology' ? 'Advanced Phonetics' : 'Lexical Chunks & Bundles'}</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          {activeTab === 'lexical' && (
            <button 
              onClick={handleStartQuiz}
              className="bg-tertiary text-white px-6 py-2.5 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-tertiary/90 transition-all flex items-center gap-2 shadow-lg shadow-tertiary/20"
            >
              <Zap className="w-4 h-4" />
              Quick Quiz
            </button>
          )}
          <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant overflow-x-auto max-w-full">
            {(['English', 'Spanish', 'Italian', 'French', 'German'] as Language[]).map(lang => (
              <button
                key={lang}
                onClick={() => setActiveLang(lang)}
                className={`px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap ${
                  activeLang === lang ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>
      </header>

      {activeTab === 'phonology' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 space-y-6">
            <div className="card-editorial">
              <div className="flex justify-between items-center mb-6">
                <label className="text-secondary text-[10px] font-bold tracking-widest uppercase">Target Utterance</label>
                <div className="flex gap-2">
                  <div className="relative">
                    <input 
                      type="text"
                      placeholder="Type custom utterance..."
                      value={customUtterance || ''}
                      onChange={(e) => setCustomUtterance(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleGeneratePhonology()}
                      className="bg-surface-container-low border border-outline-variant rounded pl-3 pr-8 py-1 text-[10px] focus:ring-1 focus:ring-secondary outline-none w-48"
                    />
                    {customUtterance && (
                      <button 
                        onClick={() => setCustomUtterance('')}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 hover:bg-surface-container-high rounded-full transition-colors"
                      >
                        <X className="w-2.5 h-2.5 text-on-surface-variant/60" />
                      </button>
                    )}
                  </div>
                  <button 
                    onClick={handleGeneratePhonology}
                    disabled={isGenerating || !customUtterance}
                    className="bg-secondary text-white px-3 py-1 rounded text-[10px] font-bold uppercase disabled:opacity-50 hover:bg-secondary/90 transition-colors"
                  >
                    {isGenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Analyze'}
                  </button>
                </div>
              </div>
              <div className="mb-6 flex flex-wrap gap-2">
                <span className="text-[8px] font-bold text-on-surface-variant/40 uppercase self-center mr-2">Quick Examples:</span>
                {[
                  { English: 'The quick brown fox', Italian: 'Il gatto è sul tavolo', Spanish: 'Hola, ¿cómo estás?', French: 'C\'est la vie', German: 'Guten Tag' }[activeLang]
                ].map((ex, i) => (
                  <button 
                    key={i}
                    onClick={() => setCustomUtterance(ex || '')}
                    className="text-[8px] font-bold text-secondary hover:underline transition-all"
                  >
                    "{ex}"
                  </button>
                ))}
              </div>
              <div className="space-y-4 group/utterance relative">
                <div className="flex items-center justify-between">
                  <p className="font-headline text-4xl italic text-primary leading-tight">{currentLesson.utterance}</p>
                  <button 
                    onClick={() => onAddToLexicon(currentLesson.utterance.replace(/"/g, ''), activeLang)}
                    className="opacity-0 group-hover/utterance:opacity-100 p-2 hover:bg-secondary/10 rounded-full transition-all text-secondary"
                    title="Add to Lexicon"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
                <p className="font-body text-on-surface-variant italic">{currentLesson.translation}</p>
              </div>
              <div className="mt-8 flex flex-wrap gap-2">
                {currentLesson.ipa.map((p, i) => (
                  <span key={i} className={`px-3 py-1 rounded-md text-xs font-medium border ${i === 1 ? 'bg-tertiary/10 border-tertiary/20 text-tertiary' : 'bg-surface-container-low border-outline-variant text-primary'}`}>
                    {p}
                  </span>
                ))}
              </div>
            </div>

            <div className="bg-[#151619] rounded-2xl p-8 text-white relative overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.3)] border border-white/5">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-secondary/50 to-transparent opacity-50" />
              <div className="flex items-end justify-between h-32 gap-1 mb-12 relative">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,rgba(242,125,38,0.1),transparent)] pointer-events-none" />
                {[20, 40, 60, 90, 70, 100, 80, 50, 30, 20, 60, 85, 40].map((h, i) => (
                  <motion.div 
                    key={i}
                    initial={{ height: 0 }}
                    animate={{ height: `${h}%` }}
                    className={`w-full rounded-t-sm relative ${i > 3 && i < 7 ? 'bg-tertiary shadow-[0_0_10px_rgba(255,68,68,0.3)]' : 'bg-secondary/60'}`}
                  >
                    {i === 5 && <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-1 h-1 bg-white rounded-full animate-pulse" />}
                  </motion.div>
                ))}
              </div>
              <div className="flex justify-center items-center gap-12 relative z-10">
                <button 
                  onClick={handleListen}
                  disabled={isListening}
                  className="flex flex-col items-center gap-3 group disabled:opacity-50"
                >
                  <div className={`w-14 h-14 rounded-full border border-white/10 flex items-center justify-center transition-all duration-500 ${isListening ? 'bg-secondary/20 border-secondary shadow-[0_0_20px_rgba(242,125,38,0.2)]' : 'hover:bg-white/5 hover:border-white/30'}`}>
                    {isListening ? <Loader2 className="w-6 h-6 animate-spin text-secondary" /> : <Play className="w-6 h-6 text-secondary" />}
                  </div>
                  <span className="text-[9px] uppercase font-bold tracking-[0.2em] text-white/40 group-hover:text-white/70 transition-colors">Monitor</span>
                </button>
                <button 
                  onClick={handleToggleRecording}
                  className={`w-24 h-24 rounded-full flex items-center justify-center shadow-[0_0_40px_rgba(255,255,255,0.15)] hover:scale-105 active:scale-95 transition-all group relative ${isRecording ? 'bg-destructive text-white' : 'bg-white text-primary'}`}
                >
                  <div className={`absolute inset-0 rounded-full border-4 transition-colors ${isRecording ? 'border-white/20 animate-pulse' : 'border-primary/5 group-hover:border-primary/10'}`} />
                  {isRecording ? <div className="w-8 h-8 bg-white rounded-sm" /> : <Mic className="w-10 h-10" />}
                </button>
                <button 
                  onClick={handleReset}
                  className="flex flex-col items-center gap-3 group"
                >
                  <div className="w-14 h-14 rounded-full border border-white/10 flex items-center justify-center hover:bg-white/5 hover:border-white/30 transition-all">
                    <RefreshCcw className="w-6 h-6 text-white/60" />
                  </div>
                  <span className="text-[9px] uppercase font-bold tracking-[0.2em] text-white/40 group-hover:text-white/70 transition-colors">Reset</span>
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="bg-surface-container-low rounded-xl p-6 border-l-4 border-secondary">
              <div className="flex justify-between items-baseline mb-2">
                <h3 className="text-[10px] font-bold tracking-widest text-secondary uppercase">Acoustic Match</h3>
                <div className="flex items-baseline gap-1">
                  {isAnalyzing ? (
                    <div className="flex gap-1 items-center h-10">
                      {[0, 150, 300, 450].map((delay) => (
                        <div key={delay} className="w-1 h-6 bg-secondary animate-bounce" style={{ animationDelay: `${delay}ms` }} />
                      ))}
                    </div>
                  ) : isRecording ? (
                    <div className="flex gap-1 items-center h-10">
                      {[0, 100, 200, 300, 400, 500].map((i) => (
                        <motion.div 
                          key={i}
                          animate={{ height: [8, 24, 8] }}
                          transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.1 }}
                          className="w-1 bg-primary/40 rounded-full"
                        />
                      ))}
                    </div>
                  ) : (
                    <span className={`font-headline text-4xl transition-colors duration-500 ${
                      !matchScore ? 'text-primary' : 
                      matchScore >= 90 ? 'text-green-400' : 
                      matchScore >= 80 ? 'text-yellow-400' : 
                      'text-orange-400'
                    }`}>
                      {matchScore ? `${matchScore}%` : '--%'}
                    </span>
                  )}
                </div>
              </div>
              <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                <div 
                  className="h-full transition-all duration-1000" 
                  style={{ 
                    width: `${matchScore || 0}%`,
                    backgroundColor: !matchScore ? '#F27D26' : matchScore >= 90 ? '#4ade80' : matchScore >= 80 ? '#facc15' : '#fb923c'
                  }} 
                />
              </div>
              {feedback && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4 p-3 rounded-lg bg-secondary/5 border border-secondary/20"
                >
                  <p className="text-xs font-medium text-secondary italic">"{feedback}"</p>
                </motion.div>
              )}
            </div>

            <div className="card-editorial space-y-6">
              <h3 className="text-[10px] font-bold tracking-widest text-on-surface-variant uppercase border-b border-outline-variant pb-4">Phoneme Analysis</h3>
              {currentLesson.phonemes.map((item) => (
                <div key={item.p} className="flex items-start gap-4">
                  <div className={`w-10 h-10 rounded-full bg-${item.color}/10 flex items-center justify-center shrink-0`}>
                    <span className={`font-bold text-${item.color} text-lg`}>{item.p}</span>
                  </div>
                  <div className="flex-1">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-sm font-bold text-primary">{item.label}</span>
                      <span className={`text-[8px] font-bold text-${item.color} uppercase tracking-wider`}>{item.status}</span>
                    </div>
                    {item.tip && (
                      <div className="mt-2 p-3 bg-tertiary/5 rounded-lg border-l-2 border-tertiary italic text-[10px] text-on-surface-variant">
                        {item.tip}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
              <h3 className="text-[10px] font-bold tracking-widest text-on-surface-variant uppercase">Lexical Units for {activeLang}</h3>
              <p className="text-[8px] text-on-surface-variant/60 mt-1 uppercase tracking-tighter">Total: {lexicalUnits.filter(u => u.lang === activeLang).length} units</p>
            </div>
            <div className="flex items-center gap-4 w-full md:w-auto">
              <div className="relative flex-1 md:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant/40" />
                <input 
                  type="text"
                  placeholder="Search units..."
                  value={lexicalSearch || ''}
                  onChange={(e) => setLexicalSearch(e.target.value)}
                  className="w-full bg-surface-container-low border border-outline-variant rounded-lg pl-10 pr-4 py-2 text-xs focus:ring-1 focus:ring-secondary outline-none"
                />
              </div>
              <button 
                onClick={handleGenerateLexicalUnits}
                disabled={isGeneratingLexical}
                className="bg-secondary text-white px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-secondary/90 transition-all flex items-center gap-2 disabled:opacity-50"
              >
                {isGeneratingLexical ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                Generate More
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {lexicalUnits.filter(u => u.lang === activeLang && (u.text.toLowerCase().includes(lexicalSearch.toLowerCase()) || u.definition.toLowerCase().includes(lexicalSearch.toLowerCase()))).length > 0 ? (
              lexicalUnits.filter(u => u.lang === activeLang && (u.text.toLowerCase().includes(lexicalSearch.toLowerCase()) || u.definition.toLowerCase().includes(lexicalSearch.toLowerCase()))).map((unit, i) => (
                <motion.div 
                  key={unit.text}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1 }}
                  className="card-editorial border-t-4 border-secondary"
                >
                  <div className="flex justify-between items-start mb-4">
                    <span className="text-[8px] font-bold uppercase tracking-widest text-secondary bg-secondary/5 px-2 py-0.5 rounded border border-secondary/10">
                      {unit.type}
                    </span>
                    <span className="text-[10px] font-bold text-primary">{unit.mastery}%</span>
                  </div>
                  <h4 className="text-2xl font-headline font-bold text-primary italic mb-2">{unit.text}</h4>
                  <div className="flex items-center gap-2 mb-4">
                    <span className="text-[10px] font-mono text-secondary/60">{unit.ipa || '/.../'}</span>
                    {unit.freq && (
                      <span className={`text-[8px] font-bold uppercase px-1.5 py-0.5 rounded ${
                        unit.freq === 'High' ? 'bg-emerald-100 text-emerald-700' : 
                        unit.freq === 'Mid' ? 'bg-amber-100 text-amber-700' : 
                        'bg-slate-100 text-slate-700'
                      }`}>
                        {unit.freq} Freq
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-on-surface-variant italic mb-4">{unit.definition}</p>
                  
                  {/* Linguistic DNA */}
                  <div className="mb-6 space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-[8px] font-bold text-on-surface-variant/40 uppercase tracking-widest">Linguistic DNA</span>
                      <span className="text-[8px] font-bold text-secondary uppercase tracking-widest">Mastery: {unit.mastery}%</span>
                    </div>
                    <div className="flex gap-1 h-1.5">
                      {['Phonology', 'Morphology', 'Syntax', 'Semantics', 'Pragmatics'].map((aspect, idx) => {
                        const value = Math.min(100, unit.mastery + (idx * 5)); // Mocked distribution
                        return (
                          <div 
                            key={aspect} 
                            className="flex-1 bg-surface-container-highest rounded-full overflow-hidden relative group"
                            title={`${aspect}: ${value}%`}
                          >
                            <div 
                              className="absolute inset-0 bg-secondary/40 transition-all duration-500" 
                              style={{ width: `${value}%` }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {unit.note && (
                    <div className="mb-4 p-3 bg-tertiary/5 rounded-lg border-l-2 border-tertiary italic text-[10px] text-on-surface-variant">
                      <span className="font-bold uppercase text-[8px] block mb-1 opacity-60">Philological Note</span>
                      {unit.note}
                    </div>
                  )}

                  {unit.collocations && unit.collocations.length > 0 && (
                    <div className="mb-6">
                      <span className="text-[8px] font-bold text-on-surface-variant/40 uppercase tracking-widest block mb-2">Common Collocations</span>
                      <div className="flex flex-wrap gap-1">
                        {unit.collocations.map(col => (
                          <span key={col} className="text-[9px] bg-surface-container-low border border-outline-variant px-2 py-0.5 rounded-full text-primary italic">
                            {col}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex gap-2">
                    <button 
                      onClick={() => {
                        setPracticingUnit(unit);
                        setPracticeMode('exercise');
                      }}
                      className="flex-1 bg-primary text-white py-2 rounded text-[10px] font-bold uppercase tracking-widest hover:bg-primary/90 transition-colors"
                    >
                      Practice
                    </button>
                    <button className="p-2 border border-outline-variant rounded hover:bg-surface-container-low transition-colors">
                      <Volume2 className="w-4 h-4 text-secondary" />
                    </button>
                  </div>
                </motion.div>
              ))
            ) : (
              <div className="col-span-full p-12 text-center bg-surface-container-low rounded-xl border border-dashed border-outline-variant">
                <p className="text-on-surface-variant italic text-sm">No lexical units found for {activeLang}. Add some from the Corpus or Lexicon!</p>
              </div>
            )}
          </div>

          <div className="card-editorial">
            <h3 className="text-[10px] font-bold tracking-widest text-on-surface-variant uppercase mb-6">Lexical Bundle Analysis</h3>
            <div className="space-y-6">
              <div className="p-6 bg-surface-container-low rounded-xl border border-outline-variant">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-12 h-12 rounded-full bg-secondary/10 flex items-center justify-center">
                    <BookOpen className="w-6 h-6 text-secondary" />
                  </div>
                  <div>
                    <h4 className="text-lg font-bold text-primary italic">"In the long run"</h4>
                    <p className="text-[10px] text-on-surface-variant uppercase font-bold tracking-widest">Prepositional Phrase Bundle</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <p className="text-sm text-on-surface-variant leading-relaxed">
                      This bundle is highly frequent in academic and professional registers. It functions as a temporal discourse marker, signaling a shift to a broader perspective.
                    </p>
                    <div className="flex gap-2">
                      <span className="px-2 py-1 bg-white border border-outline-variant rounded text-[8px] font-bold uppercase text-primary">Academic</span>
                      <span className="px-2 py-1 bg-white border border-outline-variant rounded text-[8px] font-bold uppercase text-primary">Formal</span>
                    </div>
                  </div>
                  <div className="space-y-3">
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      <span>Collocational Strength</span>
                      <span>92%</span>
                    </div>
                    <div className="w-full bg-surface-container-highest h-1 rounded-full overflow-hidden">
                      <div className="bg-secondary h-full w-[92%]" />
                    </div>
                    <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">
                      <span>Register Appropriateness</span>
                      <span>High</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};


const LexiconScreen = ({ 
  lexicon,
  onAnalyze,
  onPractice,
  autoFocusSearch = false 
}: { 
  lexicon: LexicalUnit[],
  onAnalyze: (item: LexicalUnit) => void,
  onPractice: (item: LexicalUnit) => void,
  autoFocusSearch?: boolean 
}) => {
  const [activeTab, setActiveTab] = React.useState<'lemmas' | 'chunks' | 'terms'>('lemmas');
  const [searchQuery, setSearchQuery] = React.useState('');
  const searchInputRef = React.useRef<HTMLInputElement>(null);

  const { updateLexicalUnit, addLexicalUnit } = useFirebase();

  React.useEffect(() => {
    if (autoFocusSearch && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [autoFocusSearch]);
  const [masteryFilter, setMasteryFilter] = React.useState<'all' | 'low' | 'mid' | 'high'>('all');
  const [freqFilter, setFreqFilter] = React.useState<'all' | 'High' | 'Mid' | 'Low'>('all');
  const [langFilter, setLangFilter] = React.useState<'all' | Language>('all');
  const [tagFilter, setTagFilter] = React.useState<string[]>([]);
  const [alertOnly, setAlertOnly] = React.useState(false);
  const [showFilters, setShowFilters] = React.useState(false);
  const [playingWord, setPlayingWord] = React.useState<string | null>(null);
  const [addingTagTo, setAddingTagTo] = React.useState<string | null>(null);
  const [editingGoalFor, setEditingGoalFor] = React.useState<string | null>(null);
  const [searchingAudioFor, setSearchingAudioFor] = React.useState<string | null>(null);
  const [newTagText, setNewTagText] = React.useState('');
  const [tempGoal, setTempGoal] = React.useState<number>(100);
  const [isDeepSearching, setIsDeepSearching] = React.useState(false);
  const [isGeneratingIPA, setIsGeneratingIPA] = React.useState<string | null>(null);
  const [isBulkAdding, setIsBulkAdding] = React.useState(false);
  const [bulkText, setBulkText] = React.useState('');
  const [isProcessingBulk, setIsProcessingBulk] = React.useState(false);
  const [analyzingFrequency, setAnalyzingFrequency] = React.useState<string | null>(null);
  const [analyzingPronunciation, setAnalyzingPronunciation] = React.useState<string | null>(null);
  const [pronunciationAnalysis, setPronunciationAnalysis] = React.useState<any>(null);
  const [showIPAReference, setShowIPAReference] = React.useState(false);

  const ipaCategories = [
    {
      name: 'Vowels',
      symbols: [
        { s: 'i', n: 'Close front unrounded' }, { s: 'y', n: 'Close front rounded (Fr/Ger)' },
        { s: 'ɪ', n: 'Near-close front unrounded (Eng/Ger)' }, { s: 'ʏ', n: 'Near-close front rounded (Ger)' },
        { s: 'e', n: 'Close-mid front unrounded' }, { s: 'ø', n: 'Close-mid front rounded (Fr/Ger)' },
        { s: 'ɛ', n: 'Open-mid front unrounded' }, { s: 'œ', n: 'Open-mid front rounded (Fr/Ger)' },
        { s: 'æ', n: 'Near-open front unrounded (Eng)' }, { s: 'a', n: 'Open front unrounded' },
        { s: 'ɑ', n: 'Open back unrounded' }, { s: 'ɒ', n: 'Open back rounded (Eng)' },
        { s: 'ɔ', n: 'Open-mid back rounded' }, { s: 'o', n: 'Close-mid back rounded' },
        { s: 'ʊ', n: 'Near-close back rounded (Eng/Ger)' }, { s: 'u', n: 'Close back rounded' },
        { s: 'ə', n: 'Schwa' }, { s: 'ɜ', n: 'Open-mid central unrounded (Eng)' },
        { s: 'ɐ', n: 'Near-open central (Ger)' }, { s: 'ʌ', n: 'Open-mid back unrounded (Eng)' }
      ]
    },
    {
      name: 'Nasal Vowels',
      symbols: [
        { s: 'ɛ̃', n: 'Nasal open-mid front unrounded (Fr)' }, { s: 'ɑ̃', n: 'Nasal open back unrounded (Fr)' },
        { s: 'ɔ̃', n: 'Nasal open-mid back rounded (Fr)' }, { s: 'œ̃', n: 'Nasal open-mid front rounded (Fr)' }
      ]
    },
    {
      name: 'Consonants',
      symbols: [
        { s: 'p', n: 'Voiceless bilabial plosive' }, { s: 'b', n: 'Voiced bilabial plosive' },
        { s: 't', n: 'Voiceless alveolar plosive' }, { s: 'd', n: 'Voiced alveolar plosive' },
        { s: 'k', n: 'Voiceless velar plosive' }, { s: 'g', n: 'Voiced velar plosive' },
        { s: 'ʔ', n: 'Glottal stop' },
        { s: 'm', n: 'Bilabial nasal' }, { s: 'n', n: 'Alveolar nasal' },
        { s: 'ɲ', n: 'Palatal nasal (Sp/It/Fr)' }, { s: 'ŋ', n: 'Velar nasal' },
        { s: 'f', n: 'Voiceless labiodental fricative' }, { s: 'v', n: 'Voiced labiodental fricative' },
        { s: 'θ', n: 'Voiceless dental fricative (Eng/Sp)' }, { s: 'ð', n: 'Voiced dental fricative (Eng/Sp)' },
        { s: 's', n: 'Voiceless alveolar fricative' }, { s: 'z', n: 'Voiced alveolar fricative' },
        { s: 'ʃ', n: 'Voiceless postalveolar fricative' }, { s: 'ʒ', n: 'Voiced postalveolar fricative' },
        { s: 'ç', n: 'Voiceless palatal fricative (Ger)' }, { s: 'x', n: 'Voiceless velar fricative (Sp/Ger)' },
        { s: 'ʁ', n: 'Voiced uvular fricative/trill (Fr/Ger)' }, { s: 'h', n: 'Voiceless glottal fricative' },
        { s: 'β', n: 'Voiced bilabial fricative (Sp)' }, { s: 'ɣ', n: 'Voiced velar fricative (Sp)' },
        { s: 'ɹ', n: 'Alveolar approximant (Eng)' },
        { s: 'j', n: 'Palatal approximant' }, { s: 'w', n: 'Voiced labio-velar approximant' },
        { s: 'ɥ', n: 'Labio-palatal approximant (Fr)' },
        { s: 'l', n: 'Alveolar lateral approximant' }, { s: 'ʎ', n: 'Palatal lateral approximant (Sp/It)' },
        { s: 'ɾ', n: 'Alveolar tap (Sp/It)' }, { s: 'r', n: 'Alveolar trill (Sp/It)' }
      ]
    },
    {
      name: 'Affricates & Diacritics',
      symbols: [
        { s: 'ts', n: 'Voiceless alveolar affricate (It/Ger)' }, { s: 'dz', n: 'Voiced alveolar affricate (It)' },
        { s: 'tʃ', n: 'Voiceless postalveolar affricate' }, { s: 'dʒ', n: 'Voiced postalveolar affricate' },
        { s: 'pf', n: 'Voiceless labiodental affricate (Ger)' },
        { s: 'ˈ', n: 'Primary stress' }, { s: 'ˌ', n: 'Secondary stress' }, { s: 'ː', n: 'Long' }
      ]
    }
  ];

  const handleAnalyzePronunciation = async (item: LexicalUnit) => {
    const word = item.text;
    if (analyzingPronunciation === word) {
      setAnalyzingPronunciation(null);
      return;
    }
    
    setAnalyzingPronunciation(word);
    setPronunciationAnalysis(null);
    
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `Analyze the pronunciation of the ${item.lang} word/phrase: "${word}".
        Provide:
        - ipa: phonetic transcription
        - breakdown: an array of objects { part: "phoneme/syllable", note: "brief phonetic note" }
        - difficulty: "Low|Medium|High"
        - tip: "A brief tip for learners"
        Return as a JSON object.`,
        config: { responseMimeType: "application/json" }
      });

      const data = JSON.parse(response.text || "{}");
      setPronunciationAnalysis(data);
      
      // Also update the item's IPA if missing
      if (!item.ipa && data.ipa && item.id) {
        await updateLexicalUnit(item.id, { ipa: data.ipa });
      }
    } catch (error) {
      console.error("Pronunciation analysis failed:", error);
    }
  };

  const handleGenerateIPA = async (item: LexicalUnit) => {
    const word = item.text;
    setIsGeneratingIPA(word);
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `Provide the IPA phonetic transcription for the ${item.lang} word/phrase: "${word}". 
        Return only the IPA string enclosed in slashes (e.g., /word/).`,
      });

      const ipa = response.text.trim();
      if (item.id) {
        await updateLexicalUnit(item.id, { ipa });
      }
    } catch (error) {
      console.error("IPA generation failed:", error);
    } finally {
      setIsGeneratingIPA(null);
    }
  };

  const handleAnalyzeFrequency = async (item: LexicalUnit) => {
    const word = item.text;
    setAnalyzingFrequency(word);
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Analyze the frequency of the ${item.lang} word/phrase: "${word}" in general usage and specialized corpora.
        
        Return a JSON object with a single field "freq" which must be one of: "High", "Mid", or "Low".`,
        config: { 
          responseMimeType: "application/json",
          
        }
      });

      const data = JSON.parse(response.text || "{}");
      if (data.freq && item.id) {
        await updateLexicalUnit(item.id, { freq: data.freq });
      }
    } catch (error) {
      console.error("Frequency analysis failed:", error);
    } finally {
      setAnalyzingFrequency(null);
    }
  };

  const handleDeepSearch = async () => {
    if (!searchQuery) return;
    setIsDeepSearching(true);
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Provide comprehensive linguistic information for the lemma: "${searchQuery}".
        
        If the language is not obvious, assume it's one of: English, Spanish, Italian, French, German.
        Return a JSON object matching this structure:
        {
          "word": "The Lemma",
          "ipa": "/ipa/",
          "mastery": 0,
          "masteryGoal": 100,
          "freq": "High|Mid|Low",
          "alert": boolean,
          "tags": ["tag1", "tag2"],
          "lang": "LanguageName",
          "definition": "Comprehensive definition",
          "etymology": "Brief etymology"
        }`,
        config: { 
          responseMimeType: "application/json",
          
        }
      });

      const newItem = JSON.parse(response.text || "{}");
      if (newItem.word) {
        // Check if it already exists
        const exists = lexicon.find(item => item.text.toLowerCase() === newItem.word.toLowerCase());
        if (!exists) {
          await addLexicalUnit({ 
            text: newItem.word, 
            lang: newItem.lang as Language, 
            type: 'Lemma',
            definition: newItem.definition,
            ipa: newItem.ipa,
            freq: newItem.freq,
            etymology: newItem.etymology
          });
        } else if (exists.id) {
          // Update existing with more info if needed
          await updateLexicalUnit(exists.id, { 
            definition: newItem.definition, 
            etymology: newItem.etymology,
            ipa: newItem.ipa,
            freq: newItem.freq
          });
        }
      }
    } catch (error) {
      console.error("Deep search failed:", error);
    } finally {
      setIsDeepSearching(false);
    }
  };

  const handleSearchRealAudio = async (item: LexicalUnit) => {
    if (item.audioUrl) {
      window.open(item.audioUrl, '_blank');
      return;
    }
    const word = item.text;
    setSearchingAudioFor(word);
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Find a direct link to a high-quality audio pronunciation or a reliable dictionary page (like Merriam-Webster, Oxford, Cambridge, RAE, Treccani, etc.) with audio for the ${item.lang} word/phrase: "${word}".
        
        Focus on finding a source that provides a clear, human-recorded pronunciation.
        Return the URL as a JSON object: { "url": "https://..." }`,
        config: { 
          responseMimeType: "application/json" 
        }
      });
 
      const data = JSON.parse(response.text || "{}");
      if (data.url && item.id) {
        await updateLexicalUnit(item.id, { audioUrl: data.url });
        window.open(data.url, '_blank');
      }
    } catch (error) {
      console.error("External audio search failed:", error);
    } finally {
      setSearchingAudioFor(null);
    }
  };

  const handleBulkAdd = async () => {
    const lines = bulkText.split('\n').filter(l => l.trim());
    if (lines.length === 0) return;
    
    setIsProcessingBulk(true);
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `Analyze these words/phrases for ${langFilter === 'all' ? 'English' : langFilter} and provide linguistic data.
        Words: ${lines.join(', ')}
        
        For each, provide:
        - text: the word/phrase
        - type: "Lemma", "Chunk", or "Bundle"
        - lang: "${langFilter === 'all' ? 'English' : langFilter}"
        - definition: brief English definition
        - ipa: IPA transcription
        - freq: "High", "Mid", or "Low"
        - tags: array of relevant linguistic tags
        
        Return as a JSON array of objects.`,
        config: { responseMimeType: "application/json" }
      });

      const newItems = JSON.parse(response.text || "[]");
      for (const item of newItems) {
        await addLexicalUnit({
          text: item.text,
          lang: item.lang as Language,
          type: item.type as any,
          definition: item.definition,
          ipa: item.ipa,
          freq: item.freq,
          tags: item.tags
        });
      }
      setBulkText('');
      setIsBulkAdding(false);
    } catch (error) {
      console.error("Bulk add failed:", error);
    } finally {
      setIsProcessingBulk(false);
    }
  };

  const handleSeedResearchTerms = async () => {
    setIsProcessingBulk(true);
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `Generate 10 advanced linguistic research terms or specialized lemmas for ${langFilter === 'all' ? 'English' : langFilter}.
        Focus on philological, morphological, or syntactic concepts specific to this language.
        
        For each, provide:
        - text: the word/phrase
        - type: "Lemma"
        - lang: "${langFilter === 'all' ? 'English' : langFilter}"
        - definition: scholarly definition
        - ipa: IPA transcription
        - freq: "Low"
        - tags: ["research", "linguistics"]
        - note: A brief scholarly note on its origin or usage.
        
        Return as a JSON array of objects.`,
        config: { responseMimeType: "application/json" }
      });

      const newItems = JSON.parse(response.text || "[]");
      for (const item of newItems) {
        await addLexicalUnit({
          text: item.text,
          lang: item.lang as Language,
          type: item.type as any,
          definition: item.definition,
          ipa: item.ipa,
          freq: item.freq,
          tags: item.tags,
          note: item.note
        });
      }
    } catch (error) {
      console.error("Seeding failed:", error);
    } finally {
      setIsProcessingBulk(false);
    }
  };

  const handleExport = () => {
    const dataStr = JSON.stringify(filteredData, null, 2);
    const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
    const exportFileDefaultName = `lexicon_export_${new Date().toISOString().split('T')[0]}.json`;
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };

  const allAvailableTags: string[] = Array.from(new Set<string>(lexicon.flatMap(item => item.tags || []))).sort();

  const handleUpdateGoal = async (id: string, goal: number) => {
    await updateLexicalUnit(id, { masteryGoal: Math.min(100, Math.max(0, goal)) });
    setEditingGoalFor(null);
  };

  const handleAddTag = async (item: LexicalUnit, tag?: string) => {
    const tagToAdd = (tag || newTagText).trim().toLowerCase();
    if (!tagToAdd || !item.id) return;
    const currentTags = item.tags || [];
    if (!currentTags.includes(tagToAdd)) {
      await updateLexicalUnit(item.id, { tags: [...currentTags, tagToAdd] });
    }
    setNewTagText('');
    setAddingTagTo(null);
  };

  const handleRemoveTag = async (item: LexicalUnit, tagToRemove: string) => {
    if (!item.id) return;
    const currentTags = item.tags || [];
    await updateLexicalUnit(item.id, { tags: currentTags.filter(t => t !== tagToRemove) });
  };

  const toggleTagFilter = (tag: string) => {
    setTagFilter(prev => 
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );
  };

  const playPronunciation = async (item: LexicalUnit) => {
    const word = item.text;
    if (playingWord) return;
    setPlayingWord(word);
    
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: word }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { 
                voiceName: item.lang === 'English' ? 'Kore' : 'Zephyr' 
              },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (base64Audio) {
        await playAudioData(base64Audio);
      }
    } catch (error) {
      console.error("TTS Error:", error);
    } finally {
      setPlayingWord(null);
    }
  };



  const filteredData = lexicon.filter(item => {
    const matchesTab = activeTab === 'lemmas' 
      ? item.type === 'Lemma' 
      : activeTab === 'chunks' 
        ? (item.type === 'Chunk' || item.type === 'Bundle' || item.type === 'Collocation')
        : item.type === 'Term';
    const matchesSearch = item.text.toLowerCase().includes(searchQuery.toLowerCase());
    
    let matchesMastery = true;
    if (masteryFilter === 'low') matchesMastery = item.mastery < 50;
    else if (masteryFilter === 'mid') matchesMastery = item.mastery >= 50 && item.mastery <= 80;
    else if (masteryFilter === 'high') matchesMastery = item.mastery > 80;

    const matchesFreq = freqFilter === 'all' || item.freq === freqFilter;
    const matchesLang = langFilter === 'all' || item.lang === langFilter;
    const matchesAlert = !alertOnly || item.alert;
    const matchesTags = tagFilter.length === 0 || tagFilter.every(t => (item.tags || []).includes(t));

    return matchesTab && matchesSearch && matchesMastery && matchesFreq && matchesLang && matchesAlert && matchesTags;
  });

  const activeFiltersCount = (masteryFilter !== 'all' ? 1 : 0) + (freqFilter !== 'all' ? 1 : 0) + (langFilter !== 'all' ? 1 : 0) + (alertOnly ? 1 : 0) + tagFilter.length;

  return (
    <div className="space-y-8 pb-32">
      <header className="flex justify-between items-end">
        <div>
          <p className="text-secondary font-bold tracking-widest uppercase text-[10px] mb-2">Personal Repository</p>
          <h2 className="text-5xl font-headline font-bold text-primary tracking-tight">My Lexicon</h2>
          <div className="flex bg-surface-container-low p-1 rounded-xl border border-outline-variant w-fit mt-4">
            <button 
              onClick={() => setActiveTab('lemmas')}
              className={`px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === 'lemmas' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              Lemmas
            </button>
            <button 
              onClick={() => setActiveTab('chunks')}
              className={`px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === 'chunks' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              Chunks & Bundles
            </button>
            <button 
              onClick={() => setActiveTab('terms')}
              className={`px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${activeTab === 'terms' ? 'bg-primary text-white shadow-sm' : 'text-on-surface-variant hover:bg-surface-container-high'}`}
            >
              Terms
            </button>
          </div>
        </div>
        <div className="hidden sm:flex gap-4 items-center">
          <button 
            onClick={() => setShowIPAReference(!showIPAReference)}
            className="flex items-center gap-2 px-3 py-1.5 bg-surface-container-high text-on-surface-variant rounded-lg text-[8px] font-bold uppercase tracking-widest hover:bg-surface-container-highest transition-all border border-outline-variant"
          >
            <Volume2 className="w-3 h-3" />
            IPA Ref
          </button>
          <button 
            onClick={() => setIsBulkAdding(true)}
            className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 text-primary rounded-lg text-[8px] font-bold uppercase tracking-widest hover:bg-primary/20 transition-all border border-primary/20"
          >
            <PlusCircle className="w-3 h-3" />
            Bulk Add
          </button>
          <button 
            onClick={handleExport}
            className="flex items-center gap-2 px-3 py-1.5 bg-surface-container-high text-on-surface-variant rounded-lg text-[8px] font-bold uppercase tracking-widest hover:bg-surface-container-highest transition-all border border-outline-variant"
          >
            <Download className="w-3 h-3" />
            Export
          </button>
          <button 
            onClick={handleSeedResearchTerms}
            className="flex items-center gap-2 px-3 py-1.5 bg-secondary/10 text-secondary rounded-lg text-[8px] font-bold uppercase tracking-widest hover:bg-secondary/20 transition-all border border-secondary/20"
          >
            <Plus className="w-3 h-3" />
            Seed Research
          </button>
          <div className="text-right">
            <div className="text-2xl font-headline font-bold text-primary">{lexicon.filter(u => u.type === 'Lemma').length}</div>
            <div className="text-[8px] font-bold text-on-surface-variant uppercase">Total Lemmas</div>
          </div>
          <div className="text-right">
            <div className="text-2xl font-headline font-bold text-secondary">
              {lexicon.filter(d => d.mastery > 80).length}
            </div>
            <div className="text-[8px] font-bold text-on-surface-variant uppercase">Mastered</div>
          </div>
        </div>
      </header>

      {isBulkAdding && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-outline-variant"
          >
            <div className="p-6 border-b border-outline-variant flex justify-between items-center">
              <h3 className="text-lg font-headline font-bold text-primary">Bulk Add Lexical Units</h3>
              <button onClick={() => setIsBulkAdding(false)} className="p-2 hover:bg-surface-container-high rounded-full">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-on-surface-variant">Enter one word or phrase per line. AI will automatically generate linguistic data for each.</p>
              <textarea 
                className="w-full h-48 bg-surface-container-low border border-outline-variant rounded-xl p-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none resize-none"
                placeholder="e.g.&#10;desarrollar&#10;hacer falta&#10;a lo mejor"
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
              />
              <div className="flex gap-4">
                <button 
                  onClick={handleBulkAdd}
                  disabled={isProcessingBulk || !bulkText.trim()}
                  className="flex-1 bg-primary text-white py-3 rounded-xl font-bold uppercase tracking-widest hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isProcessingBulk ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Process with AI
                </button>
                <button 
                  onClick={() => setIsBulkAdding(false)}
                  className="px-6 py-3 border border-outline-variant rounded-xl font-bold uppercase tracking-widest text-[10px] hover:bg-surface-container-high transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      <div className="space-y-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <input 
              ref={searchInputRef}
              className="w-full bg-surface-container-low border-none rounded-xl py-4 pl-12 pr-4 focus:ring-2 focus:ring-secondary/20 outline-none transition-all"
              placeholder="Search saved etymologies or deep search new ones..."
              value={searchQuery || ''}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleDeepSearch()}
            />
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-on-surface-variant/40" />
            {searchQuery && (
              <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
                <button 
                  onClick={handleDeepSearch}
                  disabled={isDeepSearching}
                  className="p-2 hover:bg-secondary/10 rounded-full text-secondary transition-colors disabled:opacity-50"
                  title="Deep Search with AI"
                >
                  {isDeepSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
                </button>
                <button 
                  onClick={() => setSearchQuery('')}
                  className="p-1 hover:bg-surface-container-high rounded-full"
                >
                  <X className="w-4 h-4 text-on-surface-variant/60" />
                </button>
              </div>
            )}
          </div>
          <button 
            onClick={() => setShowFilters(!showFilters)}
            className={`px-4 rounded-xl flex items-center gap-2 font-bold text-[10px] uppercase tracking-widest transition-all border ${
              showFilters || activeFiltersCount > 0 
                ? 'bg-secondary text-white border-secondary' 
                : 'bg-surface-container-low text-primary border-outline-variant hover:bg-surface-container-high'
            }`}
          >
            <Filter className="w-4 h-4" />
            <span className="hidden sm:inline">Filters</span>
            {activeFiltersCount > 0 && (
              <span className="bg-white text-secondary w-4 h-4 rounded-full flex items-center justify-center text-[8px]">
                {activeFiltersCount}
              </span>
            )}
          </button>
        </div>

        <AnimatePresence>
          {showFilters && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-surface-container-low rounded-xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6 border border-outline-variant">
                <div className="space-y-3">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Mastery Level</label>
                  <div className="flex flex-wrap gap-2">
                    {['all', 'low', 'mid', 'high'].map(m => (
                      <button
                        key={m}
                        onClick={() => setMasteryFilter(m as any)}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border ${
                          masteryFilter === m 
                            ? 'bg-primary text-white border-primary' 
                            : 'bg-white text-primary border-outline-variant hover:border-primary'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Language</label>
                  <div className="flex flex-wrap gap-2">
                    {['all', 'English', 'Spanish', 'Italian', 'French', 'German'].map(l => (
                      <button
                        key={l}
                        onClick={() => setLangFilter(l as any)}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border ${
                          langFilter === l 
                            ? 'bg-primary text-white border-primary' 
                            : 'bg-white text-primary border-outline-variant hover:border-primary'
                        }`}
                      >
                        {l}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Frequency</label>
                  <div className="flex flex-wrap gap-2">
                    {['all', 'High', 'Mid', 'Low'].map(f => (
                      <button
                        key={f}
                        onClick={() => setFreqFilter(f as any)}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border ${
                          freqFilter === f 
                            ? 'bg-primary text-white border-primary' 
                            : 'bg-white text-primary border-outline-variant hover:border-primary'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Status</label>
                  <button
                    onClick={() => setAlertOnly(!alertOnly)}
                    className={`w-full flex items-center justify-between px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border ${
                      alertOnly 
                        ? 'bg-tertiary/10 text-tertiary border-tertiary' 
                        : 'bg-white text-primary border-outline-variant hover:border-tertiary'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4" />
                      Alerts Only
                    </div>
                    <div className={`w-8 h-4 rounded-full relative transition-colors ${alertOnly ? 'bg-tertiary' : 'bg-outline-variant'}`}>
                      <div className={`absolute top-1 w-2 h-2 bg-white rounded-full transition-all ${alertOnly ? 'left-5' : 'left-1'}`} />
                    </div>
                  </button>
                </div>

                <div className="md:col-span-3 space-y-3 pt-4 border-t border-outline-variant">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">Filter by Tags</label>
                  <div className="flex flex-wrap gap-2">
                    {allAvailableTags.length > 0 ? (
                      allAvailableTags.map(tag => (
                        <button
                          key={tag}
                          onClick={() => toggleTagFilter(tag)}
                          className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border flex items-center gap-2 ${
                            tagFilter.includes(tag)
                              ? 'bg-secondary text-white border-secondary'
                              : 'bg-white text-primary border-outline-variant hover:border-secondary'
                          }`}
                        >
                          <Tag className="w-3 h-3" />
                          {tag}
                        </button>
                      ))
                    ) : (
                      <p className="text-[10px] text-on-surface-variant italic">No tags available yet.</p>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
       <div className="space-y-4">
        {filteredData.length > 0 ? (
          filteredData.map((item) => (
            <motion.div 
              layout
              key={item.id || item.text} 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="card-editorial flex flex-col gap-6 hover:shadow-md transition-shadow"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <div className="flex flex-col">
                      <h3 className="text-3xl font-headline font-bold text-primary italic leading-none">{item.text}</h3>
                      {item.ipa && (
                        <span className="text-secondary/60 text-sm font-medium mt-1">{item.ipa}</span>
                      )}
                    </div>
                    <span className="text-[8px] font-bold uppercase tracking-widest px-2 py-0.5 bg-primary/5 text-primary rounded border border-primary/10 self-start mt-1">{item.lang}</span>
                    <div className="flex items-center gap-2 self-start mt-1">
                      {!item.ipa && (
                        <button 
                          onClick={() => handleGenerateIPA(item)}
                          disabled={isGeneratingIPA === item.text}
                          className="text-[8px] font-bold uppercase tracking-widest text-secondary bg-secondary/5 px-2 py-0.5 rounded border border-secondary/10 hover:bg-secondary/10 transition-colors disabled:opacity-50"
                        >
                          {isGeneratingIPA === item.text ? <Loader2 className="w-2 h-2 animate-spin" /> : 'Generate IPA'}
                        </button>
                      )}
                      <button 
                        onClick={() => handleAnalyzeFrequency(item)}
                        disabled={analyzingFrequency === item.text}
                        className="text-[8px] font-bold uppercase tracking-widest text-primary bg-primary/5 px-2 py-0.5 rounded border border-primary/10 hover:bg-primary/10 transition-colors disabled:opacity-50"
                        title="Analyze Frequency"
                      >
                        {analyzingFrequency === item.text ? <Loader2 className="w-2 h-2 animate-spin" /> : 'Analyze Freq'}
                      </button>
                      <button 
                        onClick={() => handleAnalyzePronunciation(item)}
                        className={`p-1.5 rounded-full transition-all ${analyzingPronunciation === item.text ? 'bg-secondary text-white shadow-[0_0_15px_rgba(242,125,38,0.4)] scale-110' : 'hover:bg-secondary/10 text-secondary'}`}
                        title="Analyze pronunciation"
                      >
                        {playingWord === item.text ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Volume2 className={`w-4 h-4 transition-transform ${analyzingPronunciation === item.text ? 'scale-110' : ''}`} />
                        )}
                      </button>
                      <button 
                        onClick={() => handleSearchRealAudio(item)}
                        disabled={searchingAudioFor === item.text}
                        className="p-1.5 hover:bg-secondary/10 rounded-full transition-colors text-secondary disabled:opacity-50"
                        title={item.audioUrl ? "Open external audio" : "Search real audio on web"}
                      >
                        {searchingAudioFor === item.text ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ExternalLink className={`w-4 h-4 ${item.audioUrl ? 'text-emerald-500' : ''}`} />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {item.type === 'Lemma' && <span className="text-[8px] uppercase tracking-wider font-bold text-on-surface-variant bg-surface-container-high px-2 py-0.5 rounded">{item.freq} Frequency</span>}
                    {item.type !== 'Lemma' && <span className="text-[8px] uppercase tracking-wider font-bold text-tertiary bg-tertiary/5 px-2 py-0.5 rounded border border-tertiary/10">{item.type}</span>}
                    <span className="text-xs font-headline italic text-on-surface-variant/80">{item.definition}</span>
                  </div>
                  
                  {item.note && (
                    <div className="mt-2 p-3 bg-surface-container-low rounded-lg border-l-2 border-secondary/30">
                      <p className="text-[8px] font-bold uppercase text-secondary mb-1">Philological Note</p>
                      <p className="text-xs italic text-on-surface-variant leading-relaxed">{item.note}</p>
                    </div>
                  )}
                  
                  {item.collocations && item.collocations.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2 items-center">
                      <p className="text-[8px] font-bold uppercase text-on-surface-variant/40">Collocations:</p>
                      {item.collocations.map((c, idx) => (
                        <span key={idx} className="text-[10px] font-mono text-secondary bg-secondary/5 px-2 py-0.5 rounded border border-secondary/10">
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                  
                  <div className="flex items-center gap-2 mt-2">
                    {item.etymology && (
                      <div className="flex items-center gap-1 text-[8px] font-bold text-secondary uppercase bg-secondary/5 px-2 py-0.5 rounded border border-secondary/10">
                        <Lightbulb className="w-2 h-2" />
                        Etymology: {item.etymology}
                      </div>
                    )}
                    {item.alert && <AlertCircle className="w-4 h-4 text-tertiary" />}
                  </div>
                </div>
                <div className="flex-1 max-w-xs">
                  <div className="flex justify-between items-center mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[8px] font-bold uppercase tracking-widest text-on-surface-variant">Linguistic DNA</span>
                      <button 
                        onClick={() => {
                          setEditingGoalFor(item.id || item.text);
                          setTempGoal(item.masteryGoal);
                        }}
                        className="text-[8px] font-bold text-secondary hover:underline uppercase"
                      >
                        Goal: {item.masteryGoal}%
                      </button>
                    </div>
                    <span className="text-xs font-bold text-secondary">{item.mastery}% Mastery</span>
                  </div>
                  
                  {editingGoalFor === (item.id || item.text) ? (
                    <div className="flex items-center gap-2 mb-2">
                      <input 
                        type="range" 
                        min="0" 
                        max="100" 
                        value={tempGoal ?? 100}
                        onChange={(e) => setTempGoal(parseInt(e.target.value))}
                        className="flex-1 h-1 bg-surface-container-high rounded-full appearance-none cursor-pointer accent-secondary"
                      />
                      <span className="text-[10px] font-bold text-primary w-8">{tempGoal}%</span>
                      <button 
                        onClick={() => item.id && handleUpdateGoal(item.id, tempGoal)}
                        className="p-1 bg-secondary text-white rounded hover:bg-secondary/90"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="relative h-1.5 w-full bg-surface-container-high rounded-full overflow-hidden">
                      {/* Goal Marker */}
                      <div 
                        className="absolute top-0 bottom-0 w-0.5 bg-secondary/30 z-10" 
                        style={{ left: `${item.masteryGoal}%` }}
                      />
                      {/* Progress Bar */}
                      <div 
                        className={`h-full transition-all duration-500 relative ${item.mastery >= item.masteryGoal ? 'bg-emerald-500' : item.mastery < 50 ? 'bg-tertiary' : 'bg-secondary'}`} 
                        style={{ width: `${item.mastery}%` }} 
                      >
                        {item.mastery >= item.masteryGoal && (
                          <div className="absolute inset-0 bg-white/20 animate-pulse" />
                        )}
                      </div>
                    </div>
                  )}
                  
                  {item.mastery >= item.masteryGoal && !editingGoalFor && (
                    <motion.p 
                      initial={{ opacity: 0, y: -5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-[8px] font-bold text-emerald-600 uppercase mt-1 flex items-center gap-1"
                    >
                      <RefreshCcw className="w-2 h-2" /> Goal Achieved
                    </motion.p>
                  )}
                </div>
              </div>

              <AnimatePresence>
                {analyzingPronunciation === item.text && (
                  <motion.div 
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-2 p-6 bg-[#151619] rounded-2xl text-white shadow-inner relative border border-white/5">
                      <div className="absolute top-0 right-0 p-4 flex gap-2">
                        <button 
                          onClick={() => playPronunciation(item)}
                          disabled={playingWord === item.text}
                          className="flex items-center gap-2 bg-secondary text-white px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-secondary/90 transition-all shadow-[0_0_20px_rgba(242,125,38,0.3)]"
                        >
                          {playingWord === item.text ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                          Listen
                        </button>
                        <button 
                          onClick={() => handleSearchRealAudio(item)}
                          disabled={searchingAudioFor === item.text}
                          className="flex items-center gap-2 bg-white/10 text-white px-4 py-2 rounded-full text-[10px] font-bold uppercase tracking-widest hover:bg-white/20 transition-all border border-white/10"
                        >
                          {searchingAudioFor === item.text ? <Loader2 className="w-3 h-3 animate-spin" /> : <ExternalLink className="w-3 h-3" />}
                          {item.audioUrl ? 'Open External' : 'Find External'}
                        </button>
                      </div>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div>
                          <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-white/40 mb-4">Phonetic Analysis</p>
                          {!pronunciationAnalysis ? (
                            <div className="flex items-center gap-3 py-4">
                              <Loader2 className="w-4 h-4 animate-spin text-secondary" />
                              <span className="text-[10px] font-bold uppercase tracking-widest text-white/60">Generating Analysis...</span>
                            </div>
                          ) : (
                            <div className="space-y-6">
                              <div className="flex items-baseline gap-4">
                                <span className="text-4xl font-headline font-bold text-secondary">{pronunciationAnalysis.ipa}</span>
                                <span className={`text-[8px] font-bold uppercase px-2 py-0.5 rounded ${
                                  pronunciationAnalysis.difficulty === 'Low' ? 'bg-emerald-500/20 text-emerald-400' :
                                  pronunciationAnalysis.difficulty === 'Medium' ? 'bg-amber-500/20 text-amber-400' :
                                  'bg-rose-500/20 text-rose-400'
                                }`}>
                                  {pronunciationAnalysis.difficulty} Difficulty
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-3">
                                {pronunciationAnalysis.breakdown?.map((b: any, idx: number) => (
                                  <div key={idx} className="flex flex-col items-center">
                                    <span className="text-xl font-headline font-bold text-white mb-1">{b.part}</span>
                                    <span className="text-[8px] text-white/40 uppercase font-bold">{b.note}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col justify-center border-l border-white/10 pl-8">
                          <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-white/40 mb-2">Learning Tip</p>
                          {pronunciationAnalysis ? (
                            <p className="text-sm italic text-white/80 leading-relaxed">"{pronunciationAnalysis.tip}"</p>
                          ) : (
                            <div className="h-4 w-32 bg-white/5 rounded animate-pulse" />
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex gap-3">
                  <button 
                    onClick={() => onAnalyze(item)}
                    className="px-6 py-2 rounded-md border border-secondary text-secondary font-bold text-[10px] uppercase tracking-widest hover:bg-secondary/5 transition-colors"
                  >
                    Analyze
                  </button>
                  <button 
                    onClick={() => onPractice(item)}
                    className="px-6 py-2 rounded-md bg-primary text-white font-bold text-[10px] uppercase tracking-widest shadow-sm active:scale-95 transition-transform"
                  >
                    Practice
                  </button>
                </div>

              <div className="pt-4 border-t border-outline-variant flex flex-wrap items-center gap-2">
                <Tag className="w-3 h-3 text-on-surface-variant/40 mr-1" />
                {(item.tags || []).map(tag => (
                  <span 
                    key={tag} 
                    className="group flex items-center gap-1.5 px-2 py-1 bg-surface-container-high text-on-surface-variant text-[10px] font-bold rounded hover:bg-secondary/10 hover:text-secondary transition-colors"
                  >
                    {tag}
                    <button 
                      onClick={() => handleRemoveTag(item, tag)}
                      className="opacity-0 group-hover:opacity-100 hover:text-tertiary transition-opacity"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                
                {addingTagTo === (item.id || item.text) ? (
                  <div className="relative flex items-center gap-2">
                    <div className="relative">
                      <input 
                        autoFocus
                        className="bg-white border border-secondary/30 rounded px-2 py-1 text-[10px] outline-none focus:ring-1 focus:ring-secondary/50 min-w-[120px]"
                        value={newTagText || ''}
                        onChange={(e) => setNewTagText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddTag(item);
                          if (e.key === 'Escape') setAddingTagTo(null);
                        }}
                        placeholder="tag name..."
                      />
                      {newTagText && (
                        <div className="absolute top-full left-0 mt-1 w-full bg-white border border-outline-variant rounded-md shadow-lg z-20 max-h-32 overflow-y-auto">
                          {allAvailableTags
                            .filter(t => t.includes(newTagText.toLowerCase()) && !(item.tags || []).includes(t))
                            .map(suggestion => (
                              <button
                                key={suggestion}
                                onClick={() => handleAddTag(item, suggestion)}
                                className="w-full text-left px-2 py-1.5 text-[10px] hover:bg-secondary/5 text-primary transition-colors"
                              >
                                {suggestion}
                              </button>
                            ))
                          }
                        </div>
                      )}
                    </div>
                    <button onClick={() => handleAddTag(item)} className="text-secondary hover:text-secondary/70">
                      <Plus className="w-4 h-4" />
                    </button>
                    <button onClick={() => setAddingTagTo(null)} className="text-on-surface-variant/40 hover:text-tertiary">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button 
                    onClick={() => setAddingTagTo(item.id || item.text)}
                    className="flex items-center gap-1 px-2 py-1 border border-dashed border-outline-variant text-on-surface-variant/60 text-[10px] font-bold rounded hover:border-secondary hover:text-secondary transition-colors"
                  >
                    <Plus className="w-3 h-3" />
                    Add Tag
                  </button>
                )}
              </div>
            </motion.div>
          ))
        ) : (
          <div className="py-20 text-center space-y-4">
            <div className="w-16 h-16 bg-surface-container-low rounded-full flex items-center justify-center mx-auto">
              <Search className="w-8 h-8 text-on-surface-variant/20" />
            </div>
            <p className="text-on-surface-variant font-headline italic">No units match your current filters.</p>
            <button 
              onClick={() => {
                setSearchQuery('');
                setMasteryFilter('all');
                setFreqFilter('all');
                setLangFilter('all');
                setTagFilter([]);
                setAlertOnly(false);
              }}
              className="text-secondary font-bold text-[10px] uppercase tracking-widest hover:underline"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>
      </div>

      {showIPAReference && (
        <div className="fixed bottom-24 right-6 z-[100] w-80 max-h-[60vh] overflow-y-auto bg-bg border-2 border-ink shadow-[8px_8px_0px_0px_rgba(0,0,0,0.1)] p-4 custom-scrollbar">
          <div className="flex justify-between items-center mb-4 sticky top-0 bg-bg z-20 pb-2 border-b border-outline-variant">
            <h4 className="text-[10px] font-mono uppercase tracking-widest font-bold">IPA Reference</h4>
            <button onClick={() => setShowIPAReference(false)} className="hover:bg-surface-container-low p-1 rounded transition-colors"><X className="w-3 h-3" /></button>
          </div>
          <div className="space-y-5">
            {ipaCategories.map(category => (
              <div key={category.name}>
                <h5 className="text-[8px] font-bold uppercase tracking-widest text-on-surface-variant mb-2">{category.name}</h5>
                <div className="grid grid-cols-5 gap-2">
                  {category.symbols.map(sym => (
                    <div key={sym.s} className="group relative">
                      <button 
                        onClick={() => {
                          navigator.clipboard.writeText(sym.s);
                        }}
                        className="w-full aspect-square flex items-center justify-center bg-surface-container-low border border-outline-variant hover:bg-primary hover:text-white text-xs font-bold transition-colors rounded"
                      >
                        {sym.s}
                      </button>
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-ink text-bg text-[8px] rounded opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-10">
                        {sym.n}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 pt-3 border-t border-outline-variant text-[7px] text-on-surface-variant/60 uppercase text-center">Click to copy symbol</p>
        </div>
      )}
    </div>
  );
};

// --- Main App ---

// --- CAT Tool Screen ---

interface CATSegment {
  source: string;
  target: string;
  isTranslating: boolean;
  suggestions: string[];
  analysis?: string;
  isAnalyzing: boolean;
}

const CATToolScreen = ({ 
  lexicon, 
  sourceText, 
  setSourceText, 
  segments, 
  setSegments, 
  sourceLang, 
  setSourceLang, 
  targetLang, 
  setTargetLang,
  onSaveToLexicon
}: { 
  lexicon: LexicalUnit[],
  sourceText: string,
  setSourceText: (t: string) => void,
  segments: CATSegment[],
  setSegments: (s: CATSegment[]) => void,
  sourceLang: Language,
  setSourceLang: (l: Language) => void,
  targetLang: Language,
  setTargetLang: (l: Language) => void,
  onSaveToLexicon: (text: string, lang: Language, type: LexicalUnit['type'], definition?: string) => Promise<void>
}) => {

  const [analyzingFreq, setAnalyzingFreq] = React.useState<string | null>(null);
  const [freqResults, setFreqResults] = React.useState<Record<string, 'High' | 'Mid' | 'Low'>>({});

  const handleAnalyzeFrequency = async (word: string, lang: Language) => {
    setAnalyzingFreq(word);
    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Analyze the frequency of the ${lang} word/phrase: "${word}" in general usage and specialized corpora.
        
        Return a JSON object with a single field "freq" which must be one of: "High", "Mid", or "Low".`,
        config: { 
          responseMimeType: "application/json",
          
        }
      });

      const data = JSON.parse(response.text || "{}");
      if (data.freq) {
        setFreqResults(prev => ({ ...prev, [word]: data.freq }));
      }
    } catch (error) {
      console.error("Frequency analysis failed:", error);
    } finally {
      setAnalyzingFreq(null);
    }
  };

  const handleImportTMX = async () => {
    const tmxContent = prompt("Paste your TMX XML content here:");
    if (!tmxContent) return;

    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(tmxContent, "text/xml");
      const units = xmlDoc.getElementsByTagName("tu");
      
      let importedCount = 0;
      for (let i = 0; i < units.length; i++) {
        const tu = units[i];
        const tuvs = tu.getElementsByTagName("tuv");
        
        let sourceVal = "";
        let targetVal = "";
        let sourceL = "";
        let targetL = "";

        for (let j = 0; j < tuvs.length; j++) {
          const tuv = tuvs[j];
          const lang = tuv.getAttribute("xml:lang") || tuv.getAttribute("lang");
          const seg = tuv.getElementsByTagName("seg")[0]?.textContent || "";
          
          if (lang?.startsWith("en")) {
            sourceVal = seg;
            sourceL = "English";
          } else if (lang?.startsWith("es")) {
            targetVal = seg;
            targetL = "Spanish";
          } else if (lang?.startsWith("it")) {
            targetVal = seg;
            targetL = "Italian";
          } else if (lang?.startsWith("fr")) {
            targetVal = seg;
            targetL = "French";
          } else if (lang?.startsWith("de")) {
            targetVal = seg;
            targetL = "German";
          }
        }

        if (sourceVal && targetVal) {
          // Save as a Chunk in the Lexicon
          await onSaveToLexicon(sourceVal, sourceL as Language, 'Chunk', `TMX Import: ${targetVal}`);
          importedCount++;
        }
      }
      alert(`Successfully imported ${importedCount} translation units to your Lexicon.`);
    } catch (error) {
      console.error("TMX Import Error:", error);
      alert("Failed to parse TMX. Please ensure it is valid XML.");
    }
  };

  const handleSegment = () => {
    const rawSegments = sourceText.split(/[.!?]\s+/).filter(s => s.trim().length > 0);
    setSegments(rawSegments.map(s => ({ source: s.trim(), target: '', isTranslating: false, isAnalyzing: false, suggestions: [] })));
  };

  const translateSegment = async (index: number) => {
    const segment = segments[index];
    if (!segment || segment.isTranslating) return;

    const newSegments = [...segments];
    newSegments[index].isTranslating = true;
    setSegments(newSegments);

    try {
      const ai = getGeminiClient();
      
      // Find relevant lexicon matches to act as "local corpus" context
      const localMatches = lexicon
        .filter(l => segment.source.toLowerCase().includes(l.text.toLowerCase()) && l.lang === sourceLang)
        .map(l => `${l.text} -> ${l.definition}`)
        .join(', ');

      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview", // Using Flash for efficiency
        contents: `You are a Corpus-Based Machine Translation engine. 
        Translate this segment from ${sourceLang} to ${targetLang} using corpus-attested patterns and frequency-based linguistic data.
        
        Segment: "${segment.source}"
        
        Contextual Constraints:
        - Prioritize collocations and bundles found via Google Search.
        - Ensure the translation matches the register of the source (Academic, Fiction, Spoken, or News).
        ${localMatches ? `- Use these specific lexical mappings from the user's research corpus: ${localMatches}` : ''}
        
        Provide 3 translation suggestions:
        1. "Corpus-Attested": The most statistically frequent translation in general corpora.
        2. "Register-Specific": Optimized for the specific genre/register of the text.
        3. "Idiomatic/Bundle": Using common lexical bundles and idiomatic chunks.
        
        Return JSON: {"suggestions": ["string", "string", "string"]}`,
        config: { 
          responseMimeType: "application/json",
          
        }
      });

      const data = JSON.parse(response.text || '{"suggestions": []}');
      const updatedSegments = [...segments];
      updatedSegments[index].suggestions = data.suggestions;
      updatedSegments[index].target = data.suggestions[0] || '';
      updatedSegments[index].isTranslating = false;
      setSegments(updatedSegments);
    } catch (error) {
      console.error("Translation Error:", error);
      const updatedSegments = [...segments];
      updatedSegments[index].isTranslating = false;
      setSegments(updatedSegments);
    }
  };

  const translateAll = async () => {
    for (let i = 0; i < segments.length; i++) {
      if (!segments[i].target) {
        await translateSegment(i);
      }
    }
  };

  const analyzeSegment = async (index: number) => {
    const segment = segments[index];
    if (!segment || segment.isAnalyzing) return;

    const newSegments = [...segments];
    newSegments[index].isAnalyzing = true;
    setSegments(newSegments);

    try {
      const ai = getGeminiClient();
      const response = await safeGenerateContent(ai, {
        model: "gemini-3.1-flash-lite-preview",
        contents: `Perform a deep linguistic analysis of this ${sourceLang} segment: "${segment.source}".
        
        Include:
        1. Syntactic Structure (Tree-like breakdown)
        2. Morphological Analysis (Key lemmas and their forms)
        3. Philological/Historical Notes (Etymology or usage history of key terms)
        4. Pragmatic Context (Register, tone, and implied meaning)
        
        Format as a concise Markdown summary.`,
        config: { }
      });

      const updatedSegments = [...segments];
      updatedSegments[index].analysis = response.text;
      updatedSegments[index].isAnalyzing = false;
      setSegments(updatedSegments);
    } catch (error) {
      console.error("Analysis Error:", error);
      const updatedSegments = [...segments];
      updatedSegments[index].isAnalyzing = false;
      setSegments(updatedSegments);
    }
  };

  const highlightGlossary = (text: string) => {
    const words = text.split(/\b/);
    return words.map((word, i) => {
      const match = lexicon.find(l => l.text.toLowerCase() === word.toLowerCase() && l.lang === sourceLang);
      if (match) {
        return (
          <span key={i} className="bg-secondary/10 text-secondary border-b border-secondary/30 cursor-help group relative">
            {word}
            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-32 p-2 bg-ink text-bg text-[8px] rounded opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
              {match.definition}
            </span>
          </span>
        );
      }
      return word;
    });
  };

  const findTMMatches = (source: string) => {
    // Simple TM: search lexicon for exact or partial matches
    return lexicon.filter(l => l.text.toLowerCase().includes(source.toLowerCase()) && l.lang === sourceLang);
  };

  const handleSaveSegment = async (index: number) => {
    const seg = segments[index];
    if (!seg.target) return;
    await onSaveToLexicon(seg.source, sourceLang, 'Chunk', `Translation to ${targetLang}: ${seg.target}`);
  };

  return (
    <div className="space-y-8 pb-32">
      <header className="flex justify-between items-end">
        <div>
          <p className="text-primary font-bold tracking-widest uppercase text-[10px] mb-2">Translation Environment</p>
          <h2 className="text-5xl font-headline font-bold text-primary tracking-tight">CAT Tool</h2>
          <p className="text-on-surface-variant mt-2 text-sm italic">Corpus-Based Machine Translation with Gemini Intelligence</p>
        </div>
        <div className="flex items-center gap-4 bg-surface-container-low p-2 rounded-xl border border-outline-variant">
          <select 
            value={sourceLang} 
            onChange={(e) => setSourceLang(e.target.value as Language)}
            className="bg-white border-none text-[10px] font-bold uppercase tracking-widest text-primary focus:ring-0"
          >
            {(['English', 'Spanish', 'Italian', 'French', 'German'] as Language[]).map(l => <option key={l} value={l}>{l}</option>)}
          </select>
          <ArrowRightLeft className="w-4 h-4 text-on-surface-variant/40" />
          <select 
            value={targetLang} 
            onChange={(e) => setTargetLang(e.target.value as Language)}
            className="bg-white border-none text-[10px] font-bold uppercase tracking-widest text-secondary focus:ring-0"
          >
            {(['English', 'Spanish', 'Italian', 'French', 'German'] as Language[]).map(l => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 space-y-4">
          <div className="card-editorial p-6 space-y-4">
            <h3 className="text-xs font-mono uppercase tracking-widest text-primary border-b border-outline-variant pb-2">Source Input</h3>
            <textarea 
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              placeholder="Paste your source text here..."
              className="w-full h-64 bg-surface-container-low border-none focus:ring-0 text-sm font-sans resize-none p-4 rounded-xl"
            />
            <button 
              onClick={handleSegment}
              className="w-full bg-ink text-bg py-3 rounded-none text-[10px] font-mono uppercase tracking-widest hover:bg-ink/90 transition-all flex items-center justify-center gap-2"
            >
              <GitBranch className="w-4 h-4" />
              Segment Text
            </button>
          </div>

          <div className="card-editorial p-6 space-y-4">
            <h3 className="text-xs font-mono uppercase tracking-widest text-secondary border-b border-outline-variant pb-2">Translation Memory</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[9px] font-mono uppercase text-on-surface-variant/40">
                <span>Active TM: Lexicon Corpus</span>
                <History className="w-3 h-3" />
              </div>
              <div className="max-h-48 overflow-y-auto space-y-2">
                {lexicon.filter(l => l.lang === sourceLang).slice(0, 5).map((l, i) => (
                  <div key={i} className="p-2 bg-surface-container-low rounded border border-outline-variant/30 text-[9px]">
                    <div className="font-bold text-primary">{l.text}</div>
                    <div className="text-on-surface-variant italic">{l.definition}</div>
                  </div>
                ))}
                {lexicon.filter(l => l.lang === sourceLang).length === 0 && (
                  <div className="p-3 bg-surface-container-low rounded-lg border border-outline-variant/50 text-[10px] italic text-on-surface-variant">
                    No exact matches found in local memory. MT suggestions will be used.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-mono uppercase tracking-widest text-primary">Translation Grid</h3>
            <div className="flex gap-2">
              <button 
                onClick={() => {
                  setSourceText('');
                  setSegments([]);
                }}
                className="px-3 py-1.5 bg-error/10 text-error text-[9px] font-mono uppercase tracking-wider rounded-sm hover:bg-error/20 transition-all flex items-center gap-2"
              >
                <X className="w-3 h-3" />
                Clear All
              </button>
              <button 
                onClick={() => {
                  const fullText = segments.map(s => s.target).join(' ');
                  navigator.clipboard.writeText(fullText);
                }}
                className="px-3 py-1.5 bg-primary/10 text-primary text-[9px] font-mono uppercase tracking-wider rounded-sm hover:bg-primary/20 transition-all flex items-center gap-2"
              >
                <RefreshCw className="w-3 h-3" />
                Copy All
              </button>
              <button 
                onClick={translateAll}
                className="px-3 py-1.5 bg-secondary text-white text-[9px] font-mono uppercase tracking-wider rounded-sm hover:bg-secondary/90 transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] flex items-center gap-2"
              >
                <Zap className="w-3 h-3" />
                Auto-Translate All
              </button>
              <button 
                onClick={() => {
                  const xliff = `<?xml version="1.0" encoding="UTF-8"?>
<xliff version="1.2">
  <file source-language="${sourceLang}" target-language="${targetLang}" datatype="plaintext">
    <body>
      ${segments.map((s, i) => `
      <trans-unit id="${i+1}">
        <source>${s.source}</source>
        <target>${s.target}</target>
      </trans-unit>`).join('')}
    </body>
  </file>
</xliff>`;
                  const blob = new Blob([xliff], { type: 'application/x-xliff+xml' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `translation_${sourceLang}_${targetLang}.xliff`;
                  a.click();
                }}
                className="px-3 py-1.5 bg-ink text-bg text-[9px] font-mono uppercase tracking-wider rounded-sm hover:bg-ink/90 transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)] flex items-center gap-2"
              >
                <Save className="w-3 h-3" />
                Export XLIFF
              </button>
              <button 
                onClick={handleImportTMX}
                className="px-3 py-1.5 bg-secondary/10 text-secondary text-[9px] font-mono uppercase tracking-wider rounded-sm hover:bg-secondary/20 transition-all shadow-[2px_2px_0px_0px_rgba(0,0,0,0.1)] flex items-center gap-2 border border-secondary/20"
              >
                <FileUp className="w-3 h-3" />
                Import TMX
              </button>
            </div>
          </div>

          <div className="space-y-1">
            {segments.map((seg, idx) => (
              <div key={idx} className="grid grid-cols-2 gap-px bg-outline-variant border border-outline-variant group">
                <div className="bg-white p-4 text-sm font-headline leading-relaxed text-primary relative">
                  <div className="absolute top-2 left-2 text-[8px] font-mono text-on-surface-variant/20">{idx + 1}</div>
                  <div className="pl-4">
                    {highlightGlossary(seg.source)}
                    {seg.analysis && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        className="mt-4 p-3 bg-primary/5 border-l-2 border-primary rounded-r-lg text-[10px] font-sans leading-relaxed overflow-hidden"
                      >
                        <div className="flex items-center gap-2 mb-2 text-primary font-bold uppercase tracking-widest text-[8px]">
                          <BrainCircuit className="w-3 h-3" />
                          Linguistic DNA Analysis
                        </div>
                        <div className="prose prose-sm prose-primary max-w-none">
                          <Markdown>{seg.analysis}</Markdown>
                        </div>
                      </motion.div>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    {findTMMatches(seg.source).length > 0 && (
                      <div className="flex items-center gap-1 text-[8px] font-mono text-secondary uppercase">
                        <History className="w-2 h-2" />
                        TM Match Available
                      </div>
                    )}
                    <button 
                      onClick={() => handleAnalyzeFrequency(seg.source, sourceLang)}
                      disabled={analyzingFreq === seg.source}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:bg-secondary/10 rounded text-secondary transition-all"
                      title="Analyze Frequency"
                    >
                      {analyzingFreq === seg.source ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <BarChart3 className="w-2.5 h-2.5" />}
                    </button>
                    <button 
                      onClick={() => analyzeSegment(idx)}
                      disabled={seg.isAnalyzing}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:bg-primary/10 rounded text-primary transition-all"
                      title="Linguistic Analysis"
                    >
                      {seg.isAnalyzing ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <BrainCircuit className="w-2.5 h-2.5" />}
                    </button>
                    {freqResults[seg.source] && (
                      <span className={`text-[7px] font-bold uppercase tracking-tighter px-1 rounded ${
                        freqResults[seg.source] === 'High' ? 'bg-emerald-100 text-emerald-700' :
                        freqResults[seg.source] === 'Mid' ? 'bg-amber-100 text-amber-700' :
                        'bg-rose-100 text-rose-700'
                      }`}>
                        {freqResults[seg.source]}
                      </span>
                    )}
                  </div>
                </div>
                <div className="bg-surface-container-lowest p-4 text-sm font-headline leading-relaxed text-secondary relative group-hover:bg-white transition-colors">
                  {seg.isTranslating ? (
                    <div className="flex items-center gap-2 text-on-surface-variant/40 italic">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Synthesizing...
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <textarea 
                        value={seg.target}
                        onChange={(e) => {
                          const newSegments = [...segments];
                          newSegments[idx].target = e.target.value;
                          setSegments(newSegments);
                        }}
                        className="w-full bg-transparent border-none focus:ring-0 p-0 text-sm font-headline italic resize-none"
                        rows={2}
                      />
                      <div className="flex items-center justify-between pt-2 border-t border-outline-variant/30">
                        <div className="flex flex-wrap gap-2">
                          {seg.suggestions.map((s, si) => (
                            <button 
                              key={si}
                              onClick={() => {
                                const newSegments = [...segments];
                                newSegments[idx].target = s;
                                setSegments(newSegments);
                              }}
                              className="text-[8px] font-mono uppercase bg-secondary/5 text-secondary px-2 py-1 rounded hover:bg-secondary/10 transition-colors"
                            >
                              Alt {si + 1}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1">
                          {freqResults[seg.target] && (
                            <span className={`text-[7px] font-bold uppercase tracking-tighter px-1 rounded ${
                              freqResults[seg.target] === 'High' ? 'bg-emerald-100 text-emerald-700' :
                              freqResults[seg.target] === 'Mid' ? 'bg-amber-100 text-amber-700' :
                              'bg-rose-100 text-rose-700'
                            }`}>
                              {freqResults[seg.target]}
                            </span>
                          )}
                          <button 
                            onClick={() => handleAnalyzeFrequency(seg.target, targetLang)}
                            disabled={analyzingFreq === seg.target}
                            className="p-1 hover:bg-secondary/10 rounded text-secondary transition-all"
                            title="Analyze Frequency"
                          >
                            {analyzingFreq === seg.target ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <BarChart3 className="w-2.5 h-2.5" />}
                          </button>
                          <button 
                            onClick={() => handleSaveSegment(idx)}
                            disabled={!seg.target}
                            className="p-1.5 hover:bg-primary/10 text-primary rounded-full transition-all disabled:opacity-20"
                            title="Save to Lexicon"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                  {!seg.target && !seg.isTranslating && (
                    <button 
                      onClick={() => translateSegment(idx)}
                      className="absolute bottom-2 right-2 p-1.5 bg-secondary/10 text-secondary rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <Zap className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            {segments.length === 0 && (
              <div className="py-32 text-center bg-surface-container-low/30 border-2 border-dashed border-outline-variant rounded-xl">
                <FileText className="w-12 h-12 text-on-surface-variant/10 mx-auto mb-4" />
                <p className="text-on-surface-variant font-headline italic">No segments loaded. Paste text and click "Segment Text" to begin.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const LandingScreen = ({ onStart, onExplore }: { onStart: () => void, onExplore: () => void }) => {
  const { user, login } = useFirebase();
  
  return (
    <div className="min-h-screen bg-primary flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
      <div className="absolute inset-0 opacity-10 pointer-events-none">
        <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-secondary via-transparent to-transparent" />
        <div className="grid grid-cols-12 gap-4 w-full h-full p-12">
          {Array.from({ length: 48 }).map((_, i) => (
            <div key={i} className="text-[8px] font-serif italic text-white/40 select-none">
              {['philology', 'syntax', 'lexis', 'lore', 'corpus', 'lemma'][i % 6]}
            </div>
          ))}
        </div>
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-xl space-y-12 relative z-10"
      >
        <div className="space-y-4">
          <div className="w-20 h-20 bg-secondary rounded-full mx-auto flex items-center justify-center shadow-2xl">
            <BookOpen className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-6xl font-headline font-bold text-white tracking-tighter italic">Lexis & Lore</h1>
          <p className="text-secondary-container font-bold tracking-[0.2em] uppercase text-xs">The Philological Academy</p>
        </div>

        <div className="space-y-6">
          <h2 className="text-3xl font-headline text-white/90 leading-tight">Master the architecture of human thought through comparative linguistics.</h2>
          <div className="flex flex-col gap-4">
            {user ? (
              <button 
                onClick={onStart}
                className="w-full bg-secondary hover:bg-secondary/90 text-white py-4 rounded-xl font-bold text-sm uppercase tracking-widest transition-all shadow-lg active:scale-95"
              >
                Enter Workspace
              </button>
            ) : (
              <button 
                onClick={login}
                className="w-full bg-white text-primary py-4 rounded-xl font-bold text-sm uppercase tracking-widest transition-all shadow-lg active:scale-95 flex items-center justify-center gap-3"
              >
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5" alt="Google" />
                Sign In with Google
              </button>
            )}
            <button 
              onClick={onExplore}
              className="w-full border border-white/20 hover:bg-white/5 text-white/60 py-4 rounded-xl font-bold text-sm uppercase tracking-widest transition-all"
            >
              Explore Corpora
            </button>
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-[10px] text-white/30 uppercase tracking-widest font-medium">
            Established MMXXIV • Open Access Research
          </p>
          <p className="text-[10px] text-white/50 font-bold uppercase tracking-[0.2em]">
            Curated by Mariano D'Agruma
          </p>
        </div>
      </motion.div>
    </div>
  );
};

const INITIAL_LEXICAL_UNITS: LexicalUnit[] = [
  // English
  { text: 'In the long run', type: 'Bundle', lang: 'English', mastery: 80, masteryGoal: 100, definition: 'Over a long period of time', ipa: '/ɪn ðə lɔŋ rʌn/' },
  { text: 'As a matter of fact', type: 'Bundle', lang: 'English', mastery: 95, masteryGoal: 100, definition: 'Used to add emphasis to what you are saying', ipa: '/æz ə ˈmætər əv fækt/' },
  { text: 'On the other hand', type: 'Bundle', lang: 'English', mastery: 85, masteryGoal: 100, definition: 'Used to introduce a contrasting point', ipa: '/ɑn ðə ˈʌðər hænd/' },
  { text: 'At the end of the day', type: 'Bundle', lang: 'English', mastery: 90, masteryGoal: 100, definition: 'Ultimately / When everything is considered', ipa: '/æt ðə ɛnd əv ðə deɪ/' },
  { text: 'For the most part', type: 'Bundle', lang: 'English', mastery: 75, masteryGoal: 100, definition: 'Mostly / In general', ipa: '/fɔr ðə moʊst pɑrt/' },
  { text: 'In terms of', type: 'Chunk', lang: 'English', mastery: 92, masteryGoal: 100, definition: 'Regarding / Concerning', ipa: '/ɪn tɜrmz əv/' },
  { text: 'With respect to', type: 'Chunk', lang: 'English', mastery: 70, masteryGoal: 100, definition: 'In relation to', ipa: '/wɪð rɪˈspɛkt tu/' },
  { text: 'As far as I am concerned', type: 'Bundle', lang: 'English', mastery: 65, masteryGoal: 100, definition: 'In my opinion', ipa: '/æz fɑr æz aɪ æm kənˈsɜrnd/' },
  { text: 'Take into account', type: 'Chunk', lang: 'English', mastery: 88, masteryGoal: 100, definition: 'Consider something', ipa: '/teɪk ˈɪntu əˈkaʊnt/' },
  { text: 'Bear in mind', type: 'Chunk', lang: 'English', mastery: 82, masteryGoal: 100, definition: 'Remember / Keep in mind', ipa: '/bɛr ɪn maɪnd/' },

  // Italian
  { 
    text: 'Fare una passeggiata', 
    type: 'Chunk', 
    lang: 'Italian', 
    mastery: 60, 
    masteryGoal: 100, 
    definition: 'To take a walk', 
    ipa: '/ˈfare ˈuna passeˈdʒata/',
    freq: 'High',
    tags: ['leisure', 'movement'],
    collocations: ['fare una passeggiata in centro', 'fare una passeggiata al parco'],
    note: 'The verb "fare" is highly productive in Italian for creating lexical chunks where English might use a single verb or "take".'
  },
  { 
    text: 'A dir la verità', 
    type: 'Chunk', 
    lang: 'Italian', 
    mastery: 75, 
    masteryGoal: 100, 
    definition: 'To tell the truth', 
    ipa: '/a dir la veriˈta/',
    freq: 'High',
    tags: ['discourse marker', 'honesty'],
    note: 'A common discourse marker used to introduce a sincere or perhaps slightly controversial opinion.'
  },
  { text: 'Darsi da fare', type: 'Chunk', lang: 'Italian', mastery: 55, masteryGoal: 100, definition: 'To get busy / To work hard', ipa: '/ˈdarsi da ˈfare/', freq: 'Mid', tags: ['effort'] },
  { text: 'Mettersi in gioco', type: 'Chunk', lang: 'Italian', mastery: 40, masteryGoal: 100, definition: 'To get involved / To challenge oneself', ipa: '/ˈmettersi in ˈdʒɔko/', freq: 'Mid', tags: ['challenge'] },
  { text: 'Non vedo l\'ora', type: 'Bundle', lang: 'Italian', mastery: 90, masteryGoal: 100, definition: 'I can\'t wait', ipa: '/non ˈvedo ˈlora/', freq: 'High', tags: ['anticipation'] },
  { text: 'Tutto sommato', type: 'Chunk', lang: 'Italian', mastery: 65, masteryGoal: 100, definition: 'All in all', ipa: '/ˈtutto somˈmato/', freq: 'High', tags: ['conclusion'] },
  { text: 'In fin dei conti', type: 'Bundle', lang: 'Italian', mastery: 50, masteryGoal: 100, definition: 'At the end of the day', ipa: '/in fin deɪ ˈkonti/', freq: 'Mid', tags: ['conclusion'] },
  { text: 'A dire il vero', type: 'Chunk', lang: 'Italian', mastery: 70, masteryGoal: 100, definition: 'To be honest', ipa: '/a ˈdire il ˈvero/', freq: 'High', tags: ['discourse marker'] },
  { text: 'Prendere in giro', type: 'Chunk', lang: 'Italian', mastery: 80, masteryGoal: 100, definition: 'To tease / To make fun of', ipa: '/ˈprendere in ˈdʒiro/', freq: 'High', tags: ['social'] },
  { text: 'Fare finta di', type: 'Chunk', lang: 'Italian', mastery: 72, masteryGoal: 100, definition: 'To pretend to', ipa: '/ˈfare ˈfinta di/', freq: 'High', tags: ['action'] },
  { text: 'Avere', type: 'Lemma', lang: 'Italian', mastery: 85, masteryGoal: 100, definition: 'To have', ipa: '/aˈve.re/', freq: 'High', tags: ['verb', 'essential'] },
  { text: 'Essere', type: 'Lemma', lang: 'Italian', mastery: 90, masteryGoal: 100, definition: 'To be', ipa: '/ˈɛs.se.re/', freq: 'High', tags: ['verb', 'essential'] },
  { 
    text: 'Magari', 
    type: 'Lemma', 
    lang: 'Italian', 
    mastery: 35, 
    masteryGoal: 100, 
    definition: 'Maybe / I wish / If only', 
    ipa: '/maˈɡari/', 
    freq: 'High', 
    tags: ['adverb', 'desire'],
    note: 'One of the most versatile Italian words, expressing hope, possibility, or regret depending on intonation and context.'
  },

  // Spanish
  { text: 'en realidad', type: 'Chunk', lang: 'Spanish', mastery: 45, masteryGoal: 100, definition: 'actually / in reality', ipa: '/en re.aliˈðað/', freq: 'High', tags: ['discourse marker'] },
  { text: 'por supuesto', type: 'Chunk', lang: 'Spanish', mastery: 85, masteryGoal: 100, definition: 'of course', ipa: '/por suˈpwesto/', freq: 'High', tags: ['agreement'] },
  { text: 'tener ganas de', type: 'Chunk', lang: 'Spanish', mastery: 30, masteryGoal: 100, definition: 'to feel like (doing something)', ipa: '/teˈner ˈɡanas ðe/', freq: 'High', tags: ['desire'] },
  { text: 'darse cuenta de', type: 'Chunk', lang: 'Spanish', mastery: 20, masteryGoal: 100, definition: 'to realize', ipa: '/ˈdarse ˈkwenta ðe/', freq: 'High', tags: ['cognition'] },
  { text: 'echar de menos', type: 'Chunk', lang: 'Spanish', mastery: 60, masteryGoal: 100, definition: 'to miss (someone/something)', ipa: '/eˈtʃar ðe ˈmenos/', freq: 'Mid', tags: ['emotion'] },
  { text: 'valer la pena', type: 'Chunk', lang: 'Spanish', mastery: 75, masteryGoal: 100, definition: 'to be worth it', ipa: '/baˈler la ˈpena/', freq: 'High', tags: ['evaluation'] },
  { text: 'hacer falta', type: 'Chunk', lang: 'Spanish', mastery: 40, masteryGoal: 100, definition: 'to be necessary / to need', ipa: '/aˈθer ˈfalta/', freq: 'High', tags: ['necessity'] },
  { text: 'sobre todo', type: 'Chunk', lang: 'Spanish', mastery: 90, masteryGoal: 100, definition: 'especially / above all', ipa: '/ˈsoβre ˈtoðo/', freq: 'High', tags: ['emphasis'] },
  { text: 'de vez en cuando', type: 'Chunk', lang: 'Spanish', mastery: 55, masteryGoal: 100, definition: 'from time to time', ipa: '/de βeθ en ˈkwanðo/', freq: 'High', tags: ['frequency'] },
  { text: 'a lo mejor', type: 'Chunk', lang: 'Spanish', mastery: 70, masteryGoal: 100, definition: 'maybe / perhaps', ipa: '/a lo meˈxor/', freq: 'High', tags: ['probability'] },
  { text: 'desarrollar', type: 'Lemma', lang: 'Spanish', mastery: 15, masteryGoal: 100, definition: 'to develop', ipa: '/desaroˈʝar/', freq: 'High', tags: ['verb'] },
  { text: 'herramienta', type: 'Lemma', lang: 'Spanish', mastery: 25, masteryGoal: 100, definition: 'tool', ipa: '/eraˈmjenta/', freq: 'High', tags: ['noun'] },
  { text: 'conocimiento', type: 'Lemma', lang: 'Spanish', mastery: 10, masteryGoal: 100, definition: 'knowledge', ipa: '/konoθiˈmjento/', freq: 'High', tags: ['noun'] },
  { text: 'aprendizaje', type: 'Lemma', lang: 'Spanish', mastery: 35, masteryGoal: 100, definition: 'learning', ipa: '/aprenðiˈθaxe/', freq: 'High', tags: ['noun'] },
  { text: 'desafío', type: 'Lemma', lang: 'Spanish', mastery: 5, masteryGoal: 100, definition: 'challenge', ipa: '/desaˈfi.o/', freq: 'Mid', tags: ['noun'] },

  // French
  { 
    text: 'Au fur et à mesure', 
    type: 'Bundle', 
    lang: 'French', 
    mastery: 45, 
    masteryGoal: 100, 
    definition: 'Gradually / As one goes along',
    ipa: '/o fyʁ e a mə.zyʁ/',
    freq: 'High',
    tags: ['progression'],
    note: 'An idiomatic expression used to describe a process that happens step by step.'
  },
  { text: 'D\'ailleurs', type: 'Chunk', lang: 'French', mastery: 65, masteryGoal: 100, definition: 'Moreover / Besides', ipa: '/da.jœʁ/', freq: 'High', tags: ['discourse marker'] },
  { text: 'En fin de compte', type: 'Bundle', lang: 'French', mastery: 55, masteryGoal: 100, definition: 'Ultimately / In the end', ipa: '/ɑ̃ fɛ̃ də kɔ̃t/', freq: 'Mid', tags: ['conclusion'] },
  { text: 'Tout à fait', type: 'Chunk', lang: 'French', mastery: 90, masteryGoal: 100, definition: 'Exactly / Absolutely', ipa: '/tu.t‿a fɛ/', freq: 'High', tags: ['agreement'] },
  { text: 'De toute façon', type: 'Bundle', lang: 'French', mastery: 85, masteryGoal: 100, definition: 'Anyway / In any case', ipa: '/də tut fa.sɔ̃/', freq: 'High', tags: ['discourse marker'] },
  { text: 'Par contre', type: 'Chunk', lang: 'French', mastery: 78, masteryGoal: 100, definition: 'On the other hand', ipa: '/paʁ kɔ̃tʁ/', freq: 'High', tags: ['contrast'] },
  { text: 'En fait', type: 'Chunk', lang: 'French', mastery: 95, masteryGoal: 100, definition: 'In fact / Actually', ipa: '/ɑ̃ fɛ/', freq: 'High', tags: ['clarification'] },
  { text: 'À cause de', type: 'Chunk', lang: 'French', mastery: 82, masteryGoal: 100, definition: 'Because of', ipa: '/a koz də/', freq: 'High', tags: ['causality'] },
  { text: 'Grâce à', type: 'Chunk', lang: 'French', mastery: 88, masteryGoal: 100, definition: 'Thanks to', ipa: '/ɡʁas a/', freq: 'High', tags: ['causality'] },
  { text: 'Bien entendu', type: 'Chunk', lang: 'French', mastery: 70, masteryGoal: 100, definition: 'Of course', ipa: '/bjɛ̃.n‿ɑ̃.tɑ̃.dy/', freq: 'High', tags: ['agreement'] },
  { 
    text: 'Épanouissement', 
    type: 'Lemma', 
    lang: 'French', 
    mastery: 10, 
    masteryGoal: 100, 
    definition: 'Fulfillment / Blossoming', 
    ipa: '/e.pa.nu.is.mɑ̃/', 
    freq: 'Mid', 
    tags: ['noun', 'emotion'],
    note: 'A beautiful French word describing personal growth and the state of being fully realized.'
  },

  // German
  { 
    text: 'Im Grunde genommen', 
    type: 'Bundle', 
    lang: 'German', 
    mastery: 50, 
    masteryGoal: 100, 
    definition: 'Basically / Fundamentally',
    ipa: '/ɪm ˈɡʁʊndə ɡəˈnɔmən/',
    freq: 'High',
    tags: ['discourse marker'],
    note: 'Literally "taken in the ground", used to summarize the core of an argument.'
  },
  { text: 'Auf der anderen Seite', type: 'Bundle', lang: 'German', mastery: 75, masteryGoal: 100, definition: 'On the other hand', ipa: '/aʊf deːɐ̯ ˈandəʁən ˈzaɪ̯tə/', freq: 'High', tags: ['contrast'] },
  { text: 'In der Regel', type: 'Chunk', lang: 'German', mastery: 85, masteryGoal: 100, definition: 'As a rule / Usually', ipa: '/ɪn deːɐ̯ ˈʁeːɡl̩/', freq: 'High', tags: ['frequency'] },
  { text: 'Meiner Meinung nach', type: 'Bundle', lang: 'German', mastery: 90, masteryGoal: 100, definition: 'In my opinion', ipa: '/ˈmaɪ̯nɐ ˈmaɪ̯nʊŋ naːx/', freq: 'High', tags: ['opinion'] },
  { text: 'Es kommt darauf an', type: 'Bundle', lang: 'German', mastery: 80, masteryGoal: 100, definition: 'It depends', ipa: '/ɛs kɔmt daˈʁaʊf an/', freq: 'High', tags: ['condition'] },
  { text: 'Vielen Dank', type: 'Chunk', lang: 'German', mastery: 100, masteryGoal: 100, definition: 'Thank you very much', ipa: '/ˈfiːlən daŋk/', freq: 'High', tags: ['politeness'] },
  { text: 'Guten Tag', type: 'Chunk', lang: 'German', mastery: 100, masteryGoal: 100, definition: 'Good day', ipa: '/ˈɡuːtn̩ taːk/', freq: 'High', tags: ['greeting'] },
  { text: 'Wie geht es dir?', type: 'Bundle', lang: 'German', mastery: 95, masteryGoal: 100, definition: 'How are you?', ipa: '/viː ɡeːt ɛs diːɐ̯/', freq: 'High', tags: ['social'] },
  { text: 'Ich freue mich', type: 'Chunk', lang: 'German', mastery: 88, masteryGoal: 100, definition: 'I am happy', ipa: '/ɪç ˈfʁɔʏə mɪç/', freq: 'High', tags: ['emotion'] },
  { text: 'Alles klar', type: 'Chunk', lang: 'German', mastery: 92, masteryGoal: 100, definition: 'All right / Clear', ipa: '/ˈaləs klaːɐ̯/', freq: 'High', tags: ['agreement'] },
  { text: 'Haben', type: 'Lemma', lang: 'German', mastery: 85, masteryGoal: 100, definition: 'To have', ipa: "/ˈhaːbn̩/", freq: 'High', tags: ['verb', 'essential'] },
  { text: 'Sein', type: 'Lemma', lang: 'German', mastery: 90, masteryGoal: 100, definition: 'To be', ipa: "/zaɪ̯n/", freq: 'High', tags: ['verb', 'essential'] },
  { 
    text: 'Zeitgeist', 
    type: 'Lemma', 
    lang: 'German', 
    mastery: 20, 
    masteryGoal: 100, 
    definition: 'Spirit of the times', 
    ipa: '/ˈtsaɪ̯tˌɡaɪ̯st/', 
    freq: 'Mid', 
    tags: ['noun', 'culture'],
    note: 'A loanword in many languages, it captures the intellectual and cultural climate of an era.'
  },
];

function MainApp() {
  const { user, isAuthReady, lexicon: lexicalUnits, login, logout, addLexicalUnit, updateMastery } = useFirebase();
  const [isStarted, setIsStarted] = React.useState(false);
  const [currentScreen, setCurrentScreen] = React.useState<Screen>('dashboard');
  const [isConsultantOpen, setIsConsultantOpen] = React.useState(false);
  const [initialCorpusView, setInitialCorpusView] = React.useState<'console' | 'explore'>('console');
  const [lexiconSearchFocus, setLexiconSearchFocus] = React.useState(0);
  const [spendingCapExceeded, setSpendingCapExceeded] = React.useState(false);

  React.useEffect(() => {
    const handleSpendingCap = () => setSpendingCapExceeded(true);
    window.addEventListener('spending-cap-exceeded', handleSpendingCap);
    
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const errorMsg = event.reason?.message || (typeof event.reason === 'object' ? JSON.stringify(event.reason) : String(event.reason));
      if (errorMsg.includes('spending cap')) {
        setSpendingCapExceeded(true);
      }
    };
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('spending-cap-exceeded', handleSpendingCap);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, []);

  // Persistent State
  const [engineStructures, setEngineStructures] = React.useState(INITIAL_STRUCTURES);
  const [catSourceText, setCatSourceText] = React.useState('');
  const [catSegments, setCatSegments] = React.useState<{ source: string, target: string, isTranslating: boolean, suggestions: string[], analysis?: string, isAnalyzing: boolean }[]>([]);
  const [catSourceLang, setCatSourceLang] = React.useState<Language>('English');
  const [catTargetLang, setCatTargetLang] = React.useState<Language>('Italian');
  const [phonologyLessons, setPhonologyLessons] = React.useState<Partial<Record<Language, any>>>({
    English: {
      utterance: '"The quick brown fox jumps over the lazy dog."',
      translation: '"El veloz zorro marrón salta sobre el perro perezoso."',
      ipa: ['[ðə]', '[kwɪk]', '[braʊn]', '[fɒks]', '[dʒʌmps]', '[ˈoʊ.vər]', '[ðə]', '[ˈleɪ.zi]', '[dɒɡ]'],
      phonemes: [
        { p: 'ð', label: 'Voiced Dental Fricative', status: 'Correct', color: 'secondary' },
        { p: 'ʌ', label: 'Open-mid Back Unrounded Vowel', status: 'Interference', color: 'tertiary', tip: 'Try lowering your tongue slightly' },
        { p: 'ɪ', label: 'Near-close Near-front Unrounded Vowel', status: 'Correct', color: 'secondary' },
      ]
    },
    Spanish: {
      utterance: '"El veloz zorro marrón salta sobre el perro perezoso."',
      translation: '"The quick brown fox jumps over the lazy dog."',
      ipa: ['[el]', '[be.ˈloθ]', '[ˈθo.rro]', '[ma.ˈrron]', '[ˈsal.ta]', '[ˈso.βre]', '[el]', '[ˈpe.rro]', '[pe.re.ˈθo.so]'],
      phonemes: [
        { p: 'rr', label: 'Alveolar Trill', status: 'Interference', color: 'tertiary', tip: 'Focus on the tip of your tongue' },
        { p: 'θ', label: 'Voiceless Dental Fricative', status: 'Correct', color: 'secondary' },
        { p: 'β', label: 'Voiced Bilabial Fricative', status: 'Correct', color: 'secondary' },
      ]
    },
    Italian: {
      utterance: '"La nebbia a gl\'irti colli piovigginando sale."',
      translation: '"The fog rises to the bristling hills, drizzling."',
      ipa: ['[la ˈnebbja]', '[aʎ ˈirti]', '[ˈkɔlli]', '[pjo.vid.dʒi.ˈnando]', '[ˈsa.le]'],
      phonemes: [
        { p: 'ʎ', label: 'Palatal Lateral Approximant', status: 'Interference', color: 'tertiary', tip: 'Press the middle of your tongue against the palate' },
        { p: 'ddʒ', label: 'Voiced Postalveolar Affricate (Geminate)', status: 'Correct', color: 'secondary' },
        { p: 'r', label: 'Alveolar Tap', status: 'Correct', color: 'secondary' },
      ]
    },
    French: {
      utterance: '"Le garçon court rapidement."',
      translation: '"The boy runs quickly."',
      ipa: ['[lə ɡaʁ.sɔ̃]', '[kuʁ]', '[ra.pid.mɑ̃]'],
      phonemes: [
        { p: 'ʁ', label: 'Voiced Uvular Fricative', status: 'Correct', color: 'secondary' },
        { p: 'ɔ̃', label: 'Open-mid Back Rounded Nasal Vowel', status: 'Correct', color: 'secondary' },
        { p: 'd', label: 'Voiced Alveolar Plosive', status: 'Correct', color: 'secondary' },
      ]
    },
    German: {
      utterance: '"Der Junge läuft schnell."',
      translation: '"The boy runs quickly."',
      ipa: ['[deːɐ̯ ˈjʊŋə]', '[lɔʏft]', '[ʃnɛl]'],
      phonemes: [
        { p: 'j', label: 'Palatal Approximant', status: 'Correct', color: 'secondary' },
        { p: 'ɔʏ', label: 'Diphthong', status: 'Correct', color: 'secondary' },
        { p: 'ʃ', label: 'Voiceless Postalveolar Fricative', status: 'Correct', color: 'secondary' },
      ]
    }
  });

  // Auto-seed starter pack if lexicon is empty and user is logged in
  React.useEffect(() => {
    if (isAuthReady && user && lexicalUnits.length === 0) {
      const seed = async () => {
        for (const unit of INITIAL_LEXICAL_UNITS) {
          await addLexicalUnit({
            text: unit.text,
            lang: unit.lang as Language,
            type: unit.type as any,
            mastery: unit.mastery,
            masteryGoal: unit.masteryGoal,
            definition: unit.definition,
            ipa: unit.ipa,
            freq: unit.freq as any,
            tags: unit.tags,
            collocations: unit.collocations,
            note: unit.note
          });
        }
      };
      seed();
    }
  }, [isAuthReady, user, lexicalUnits.length]);

  const handleAddToLexicon = async (word: string, lang: Language = 'English') => {
    if (!user) return;
    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.1-flash-lite-preview",
        contents: `Provide linguistic info for "${word}" in ${lang}.`,
        config: { 
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              word: { type: Type.STRING },
              ipa: { type: Type.STRING },
              freq: { type: Type.STRING, enum: ["High", "Mid", "Low"] },
              definition: { type: Type.STRING },
              etymology: { type: Type.STRING },
              type: { type: Type.STRING, enum: ["Lemma", "Chunk", "Bundle", "Collocation"] }
            },
            required: ["word", "ipa", "freq", "definition", "type"]
          }
        }
      });
      const newItem = JSON.parse(response.text || "{}");
      if (newItem.word) {
        await addLexicalUnit({
          text: newItem.word,
          lang: lang,
          type: newItem.type || 'Chunk',
          ipa: newItem.ipa,
          freq: newItem.freq,
          definition: newItem.definition,
          etymology: newItem.etymology,
          tags: ['corpus-discovery']
        });
      }
    } catch (e) {
      console.error("Failed to add to lexicon:", e);
    }
  };

  const handleNavigate = (screen: Screen) => {
    setCurrentScreen(screen);
    if (screen !== 'corpus') {
      setInitialCorpusView('console');
    }
  };

  const handleGlobalSearch = () => {
    handleNavigate('lexicon');
    setLexiconSearchFocus(prev => prev + 1);
  };

  const handleAnalyzeWord = (item: any) => {
    setEngineStructures(prev => ({
      ...prev,
      [item.lang]: {
        sentence: item.word || item.text,
        analysis: [{ t: 'W', l: 'WORD' }]
      }
    }));
    setCurrentScreen('engine');
  };

  const handlePracticeWord = (item: any) => {
    setPhonologyLessons(prev => ({
      ...prev,
      [item.lang]: {
        utterance: `"${item.word || item.text}"`,
        translation: item.definition,
        ipa: [item.ipa],
        phonemes: []
      }
    }));
    setCurrentScreen('practice');
  };

  // The spending cap exceeded banner is rendered inside the main layout instead of blocking the app.

  if (!isStarted) {
    return (
      <LandingScreen 
        onStart={() => {
          setIsStarted(true);
          setInitialCorpusView('console');
        }} 
        onExplore={() => {
          setIsStarted(true);
          setCurrentScreen('corpus');
          setInitialCorpusView('explore');
        }} 
      />
    );
  }

  const renderScreen = () => {
    switch (currentScreen) {
      case 'dashboard': return <DashboardScreen />;
      case 'engine': return (
        <EngineScreen 
          structures={engineStructures} 
          setStructures={setEngineStructures} 
          onAddToLexicon={handleAddToLexicon}
        />
      );
      case 'corpus': return (
        <CorpusScreen 
          initialView={initialCorpusView} 
          onAddToLexicon={handleAddToLexicon}
        />
      );
      case 'practice': return (
        <PracticeScreen 
          lessons={phonologyLessons} 
          setLessons={setPhonologyLessons} 
          onAddToLexicon={handleAddToLexicon}
          lexicalUnits={lexicalUnits}
        />
      );
      case 'lexicon': return (
        <LexiconScreen 
          lexicon={lexicalUnits}
          onAnalyze={handleAnalyzeWord}
          onPractice={handlePracticeWord}
          autoFocusSearch={lexiconSearchFocus > 0} 
        />
      );
      case 'cat': return (
        <CATToolScreen 
          lexicon={lexicalUnits} 
          sourceText={catSourceText}
          setSourceText={setCatSourceText}
          segments={catSegments}
          setSegments={setCatSegments}
          sourceLang={catSourceLang}
          setSourceLang={setCatSourceLang}
          targetLang={catTargetLang}
          setTargetLang={setCatTargetLang}
          onSaveToLexicon={(text, lang, type, definition) => addLexicalUnit({ text, lang, type, definition })}
        />
      );
      default: return <DashboardScreen />;
    }
  };

  return (
    <div className="min-h-screen bg-surface">
      {spendingCapExceeded && (
        <div className="bg-red-500 text-white px-4 py-2 text-center text-sm font-medium sticky top-0 z-50 flex items-center justify-center gap-2">
          <AlertCircle className="w-4 h-4" />
          API Quota Exceeded: You have reached your Gemini API spending cap. AI features are temporarily disabled.
        </div>
      )}
      <TopAppBar 
        title="Lexis and Core" 
        onSearch={handleGlobalSearch}
        onToggleConsultant={() => setIsConsultantOpen(!isConsultantOpen)}
        isConsultantOpen={isConsultantOpen}
      />
      
      <main className="max-w-7xl mx-auto px-6 pt-8 pb-32 min-h-screen bg-background/50 backdrop-blur-[2px]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentScreen}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {renderScreen()}
          </motion.div>
        </AnimatePresence>
      </main>

      <BottomNavBar active={currentScreen} onNavigate={handleNavigate} />
      <LinguisticConsultant isOpen={isConsultantOpen} onToggle={() => setIsConsultantOpen(!isConsultantOpen)} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FirebaseProvider>
        <MainApp />
      </FirebaseProvider>
    </ErrorBoundary>
  );
}
