'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Cursor, Prompt } from '@/components/terminal';
import { Terminal } from 'lucide-react';
import type { ChatMessage } from '@/lib/types';
import { getAiChatResponse } from '@/app/actions';
import { cn } from '@/lib/utils';

interface ChatAssistantProps {
  portfolioDescription: string;
  projectDescriptions: string;
}

type Entry = ChatMessage & { error?: boolean };

const GREETING =
  'hello!! It\u2019s your digital buddy, Achuzi. Got questions about my portfolio or projects? Ask, don\u2019t be shy \uD83E\uDD17';

const HELP = [
  'Ask me anything about the projects on this page.',
  '',
  '  help     show this message',
  '  clear    clear the screen',
  '  exit     close the terminal',
  '',
  'Tip: press ArrowUp to recall a previous question.',
].join('\n');

// The server action returns these strings instead of throwing.
const isErrorResponse = (text: string) =>
  text.startsWith('Sorry') || text.startsWith('AI service currently unavailable');

export default function ChatAssistant({ portfolioDescription, projectDescriptions }: ChatAssistantProps) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [input, setInput] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [historyPos, setHistoryPos] = useState<number | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [entries, isPending, isOpen]);

  const focusInput = useCallback(() => inputRef.current?.focus(), []);

  const submit = useCallback(async () => {
    const command = input.trim();
    if (!command || isPending) return;

    setInput('');
    setHistory((h) => [...h, command]);
    setHistoryPos(null);

    // Built-in commands run locally.
    const lower = command.toLowerCase();
    if (lower === 'clear') {
      setEntries([]);
      return;
    }
    if (lower === 'exit') {
      setIsOpen(false);
      return;
    }
    if (lower === 'help') {
      setEntries((prev) => [...prev, { role: 'user', content: command }, { role: 'assistant', content: HELP }]);
      return;
    }

    setEntries((prev) => [...prev, { role: 'user', content: command }]);
    setIsPending(true);
    try {
      const response = await getAiChatResponse(command, portfolioDescription, projectDescriptions);
      setEntries((prev) => [...prev, { role: 'assistant', content: response, error: isErrorResponse(response) }]);
    } catch {
      setEntries((prev) => [
        ...prev,
        { role: 'assistant', content: 'connection lost. Please try again.', error: true },
      ]);
    } finally {
      setIsPending(false);
      focusInput();
    }
  }, [input, isPending, portfolioDescription, projectDescriptions, focusInput]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submit();
    } else if (e.key === 'ArrowUp' && history.length > 0) {
      e.preventDefault();
      const pos = historyPos === null ? history.length - 1 : Math.max(0, historyPos - 1);
      setHistoryPos(pos);
      setInput(history[pos]);
    } else if (e.key === 'ArrowDown' && historyPos !== null) {
      e.preventDefault();
      const pos = historyPos + 1;
      if (pos >= history.length) {
        setHistoryPos(null);
        setInput('');
      } else {
        setHistoryPos(pos);
        setInput(history[pos]);
      }
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      setEntries([]);
    }
  };

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="group fixed bottom-6 right-6 z-50 flex h-14 items-center gap-2 border border-primary bg-background px-4 text-primary shadow-[0_0_20px_-4px_hsl(var(--primary)/0.6)] transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          aria-label="Open chat assistant"
        >
          <Terminal className="h-5 w-5" />
          <span className="hidden text-sm font-bold sm:inline">./chat_with_achuzi.sh</span>
        </button>
      </SheetTrigger>

      <SheetContent
        className="flex w-full flex-col gap-0 border-l border-primary/50 bg-background p-0 sm:max-w-xl"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          focusInput();
        }}
      >
        <SheetHeader className="space-y-0 border-b border-border bg-secondary px-3 py-2 pr-12">
          <div className="flex items-center gap-3">
            <div className="flex gap-1.5" aria-hidden="true">
              <span className="h-3 w-3 rounded-full bg-[#ff5f56]" />
              <span className="h-3 w-3 rounded-full bg-[#ffbd2e]" />
              <span className="h-3 w-3 rounded-full bg-[#27c93f]" />
            </div>
            <SheetTitle className="truncate text-xs font-normal text-muted-foreground">
              achuzi@portfolio: ~/chat
            </SheetTitle>
          </div>
          <SheetDescription className="sr-only">Chat with Achuzi about the portfolio and its projects.</SheetDescription>
        </SheetHeader>

        {/* Clicking anywhere in the terminal focuses the prompt, like a real one. */}
        <div
          className="flex-1 cursor-text overflow-y-auto p-4 text-sm leading-relaxed"
          onClick={() => {
            if (!window.getSelection()?.toString()) focusInput();
          }}
        >
          <div className="space-y-3">
            <div>
              <Prompt user="achuzi" host="portfolio" path="~/chat" /> ./greet.sh
            </div>
            <p className="whitespace-pre-wrap break-words text-foreground/90">{GREETING}</p>
            <p className="text-muted-foreground">Type a question and press Enter. Type &quot;help&quot; for commands.</p>

            {entries.map((entry, index) =>
              entry.role === 'user' ? (
                <div key={index} className="break-words">
                  <Prompt /> <span>{entry.content}</span>
                </div>
              ) : (
                <p
                  key={index}
                  className={cn(
                    'whitespace-pre-wrap break-words border-l-2 pl-3',
                    entry.error ? 'border-destructive text-destructive' : 'border-accent text-foreground/90'
                  )}
                >
                  {entry.content}
                </p>
              )
            )}

            {isPending && (
              <p className="border-l-2 border-accent pl-3 text-muted-foreground" role="status">
                achuzi is thinking
                <Cursor />
              </p>
            )}
          </div>
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="flex items-center gap-2 border-t border-border bg-card/90 px-4 py-3 text-sm"
        >
          <Prompt />
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            disabled={isPending}
            placeholder={isPending ? '' : 'ask about a project...'}
            aria-label="Message to Achuzi"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={1000}
            className="min-w-0 flex-1 bg-transparent text-foreground caret-primary outline-none placeholder:text-muted-foreground/60 disabled:opacity-50"
          />
        </form>
      </SheetContent>
    </Sheet>
  );
}
