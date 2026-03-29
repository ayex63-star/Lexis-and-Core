import * as React from 'react';
import { 
  Send, 
  Bot, 
  User, 
  Loader2, 
  Zap, 
  Search, 
  BrainCircuit,
  X,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Globe
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, ThinkingLevel } from "@google/genai";

interface Message {
  role: 'user' | 'model';
  text: string;
  isThinking?: boolean;
  sources?: { uri: string; title: string }[];
}

export const LinguisticConsultant: React.FC<{ isOpen: boolean, onToggle: () => void }> = ({ isOpen, onToggle }) => {
  const [messages, setMessages] = React.useState<Message[]>([
    { role: 'model', text: "Hello! I am your Linguistic Consultant. How can I assist you with your language analysis today?" }
  ]);
  const [input, setInput] = React.useState('');
  const [isTyping, setIsTyping] = React.useState(false);
  const [deepResearch, setDeepResearch] = React.useState(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const handleSend = async () => {
    if (!input.trim() || isTyping) return;

    const userMessage: Message = { role: 'user', text: input };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsTyping(true);

    try {
      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error("Gemini API Key is not configured. Please check your environment variables.");
      }

      const ai = new GoogleGenAI({ apiKey });
      
      const modelName = deepResearch ? "gemini-3.1-pro-preview" : "gemini-3-flash-preview";
      
      const chat = ai.chats.create({
        model: modelName,
        config: {
          systemInstruction: "You are an expert Linguistic Consultant. You help users analyze syntax, morphology, phonology, and sociolinguistics. Be precise, academic yet accessible, and provide clear examples. If Deep Research is enabled, use Google Search to find real-world linguistic data and recent research.",
          ...(deepResearch ? {
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
            tools: [{ googleSearch: {} }]
          } : {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
          })
        },
        history: messages.map(m => ({
          role: m.role,
          parts: [{ text: m.text }]
        }))
      });

      // Implement retry logic for robustness
      let response;
      let lastError;
      for (let i = 0; i < 3; i++) {
        try {
          response = await chat.sendMessage({ message: input });
          break;
        } catch (err: any) {
          lastError = err;
          const errorMsg = err.message || String(err);
          const isSpendingCap = errorMsg.includes('spending cap');
          if (isSpendingCap) {
            window.dispatchEvent(new CustomEvent('spending-cap-exceeded'));
            throw err;
          }
          const isRetryable = errorMsg.includes('429') || errorMsg.includes('RESOURCE_EXHAUSTED') || errorMsg.includes('500') || errorMsg.includes('Rpc failed');
          if (isRetryable && i < 2) {
            const delay = Math.pow(2, i) * 1000 + Math.random() * 1000;
            await new Promise(resolve => setTimeout(resolve, delay));
            continue;
          }
          throw err;
        }
      }

      if (!response) throw lastError || new Error("No response received from AI.");
      
      const sources = response.candidates?.[0]?.groundingMetadata?.groundingChunks
        ?.filter(chunk => chunk.web)
        .map(chunk => ({ uri: chunk.web!.uri, title: chunk.web!.title || chunk.web!.uri }));

      const modelMessage: Message = { 
        role: 'model', 
        text: response.text || "I'm sorry, I couldn't process that.",
        sources: sources
      };

      setMessages(prev => [...prev, modelMessage]);
    } catch (error: any) {
      console.error("Chat Error:", error);
      const errorMessage = error.message || "An error occurred while processing your request.";
      setMessages(prev => [...prev, { role: 'model', text: `Error: ${errorMessage}. Please try again.` }]);
    } finally {
      setIsTyping(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-[100] flex flex-col items-end">
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="w-[400px] h-[600px] bg-bg border-2 border-ink shadow-[12px_12px_0px_0px_rgba(20,20,20,0.1)] rounded-none flex flex-col mb-4 overflow-hidden"
          >
            {/* Header */}
            <div className="bg-ink text-bg p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-secondary rounded-full flex items-center justify-center">
                  <Bot className="w-5 h-5 text-bg" />
                </div>
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-widest">Linguistic Consultant</h3>
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                    <span className="text-[9px] font-mono opacity-60 uppercase">System Online</span>
                  </div>
                </div>
              </div>
              <button 
                onClick={onToggle}
                className="p-1 hover:bg-white/10 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Controls */}
            <div className="bg-surface-container-low border-b border-outline-variant p-2 flex items-center justify-between gap-2">
              <button 
                onClick={() => setDeepResearch(!deepResearch)}
                className={`flex-1 flex items-center justify-center gap-2 py-1.5 rounded-sm text-[9px] font-mono uppercase tracking-wider transition-all border ${
                  deepResearch 
                    ? 'bg-primary text-white border-primary shadow-[2px_2px_0px_0px_rgba(0,0,0,0.2)]' 
                    : 'bg-white text-on-surface-variant border-outline-variant hover:bg-surface-container-high'
                }`}
              >
                {deepResearch ? <BrainCircuit className="w-3 h-3" /> : <Zap className="w-3 h-3" />}
                {deepResearch ? 'Deep Research Active' : 'Quick Chat Mode'}
              </button>
            </div>

            {/* Messages */}
            <div 
              ref={scrollRef}
              className="flex-1 overflow-y-auto p-4 space-y-4 bg-surface-container-lowest/30"
            >
              {messages.map((msg, i) => (
                <div 
                  key={i} 
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`max-w-[85%] space-y-2 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={`p-3 text-xs leading-relaxed ${
                      msg.role === 'user' 
                        ? 'bg-primary text-white rounded-2xl rounded-tr-none' 
                        : 'bg-white border border-outline-variant text-on-surface rounded-2xl rounded-tl-none shadow-sm'
                    }`}>
                      {msg.text}
                    </div>
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-2">
                        {msg.sources.map((source, si) => (
                          <a 
                            key={si}
                            href={source.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 px-2 py-1 bg-secondary/10 text-secondary text-[8px] font-bold rounded uppercase hover:bg-secondary/20 transition-colors"
                          >
                            <Globe className="w-2 h-2" />
                            {source.title.length > 20 ? source.title.substring(0, 20) + '...' : source.title}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {isTyping && (
                <div className="flex justify-start">
                  <div className="bg-white border border-outline-variant p-3 rounded-2xl rounded-tl-none shadow-sm">
                    <Loader2 className="w-4 h-4 animate-spin text-secondary" />
                  </div>
                </div>
              )}
            </div>

            {/* Input */}
            <div className="p-4 bg-white border-t border-outline-variant">
              <div className="relative">
                <input 
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder="Ask about syntax, morphology..."
                  className="w-full bg-surface-container-low border-2 border-outline-variant focus:border-primary focus:ring-0 rounded-none py-3 pl-4 pr-12 text-xs font-sans placeholder:text-on-surface-variant/40"
                />
                <button 
                  onClick={handleSend}
                  disabled={!input.trim() || isTyping}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 bg-ink text-bg rounded-none hover:bg-ink/90 disabled:opacity-50 transition-all"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              <p className="mt-2 text-[8px] font-mono text-on-surface-variant/40 uppercase text-center">
                Powered by Gemini 3.1 Pro & Flash Lite
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
