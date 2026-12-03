'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Cursor, Prompt, TerminalWindow } from '@/components/terminal';
import { ArrowDown } from 'lucide-react';

type Line =
  | { kind: 'cmd'; text: string }
  | { kind: 'ok'; text: string }
  | { kind: 'out'; text: string };

const SCRIPT: Line[] = [
  { kind: 'ok', text: 'Started moepi-ai.service' },
  { kind: 'ok', text: 'Reached target portfolio.target' },
  { kind: 'cmd', text: 'whoami' },
  { kind: 'out', text: 'moepi, developer and AI tinkerer' },
  { kind: 'cmd', text: 'cat about.txt' },
  { kind: 'out', text: 'A developer exploring the intersection of web, systems,' },
  { kind: 'out', text: 'mobile development, and artificial intelligence.' },
  { kind: 'out', text: 'Welcome to my digital playground.' },
  { kind: 'cmd', text: 'ls ./projects' },
];

const TYPE_MS = 45;
const LINE_MS = 220;

const SR_SUMMARY =
  'A developer exploring the intersection of web, systems, mobile development, and artificial intelligence. Welcome to my digital playground.';

/** Plays SCRIPT: commands are typed one character at a time, output appears line by line. */
function useTerminalScript(script: Line[]) {
  const [lineIndex, setLineIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      setLineIndex(script.length);
      return;
    }
    if (lineIndex >= script.length) return;

    const line = script[lineIndex];
    let timer: ReturnType<typeof setTimeout>;
    if (line.kind === 'cmd' && charIndex < line.text.length) {
      timer = setTimeout(() => setCharIndex((c) => c + 1), TYPE_MS);
    } else {
      timer = setTimeout(
        () => {
          setLineIndex((i) => i + 1);
          setCharIndex(0);
        },
        line.kind === 'cmd' ? 350 : LINE_MS
      );
    }
    return () => clearTimeout(timer);
  }, [script, lineIndex, charIndex]);

  return { lineIndex, charIndex, done: lineIndex >= script.length };
}

export default function HeroSection() {
  const { lineIndex, charIndex, done } = useTerminalScript(SCRIPT);

  const scrollToProjects = () => {
    document.getElementById('projects')?.scrollIntoView({ behavior: 'smooth' });
  };

  const visible = SCRIPT.slice(0, lineIndex);
  const current = SCRIPT[lineIndex];

  return (
    <section className="relative flex min-h-screen w-full flex-col items-center justify-center gap-8 overflow-hidden px-4 py-16">
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(hsl(var(--primary)) 1px, transparent 1px), linear-gradient(to right, hsl(var(--primary)) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-3xl animate-fade-in-up">
        <h1 className="mb-6 text-center text-3xl font-bold tracking-tight text-primary text-glow sm:text-5xl md:text-6xl">
          Moepi AI Portfolio
          <Cursor className="ml-2" />
        </h1>

        <TerminalWindow title="moepi@portfolio: ~" bodyClassName="min-h-[19rem] font-code">
          <p className="sr-only">{SR_SUMMARY}</p>
          <div aria-hidden="true" className="space-y-0.5 break-words">
            {visible.map((line, i) => (
              <TerminalLine key={i} line={line} />
            ))}
            {!done && current && (
              <TerminalLine line={current} partial={charIndex} showCursor />
            )}
            {done && (
              <div>
                <Prompt user="moepi" host="portfolio" path="~" /> <Cursor />
              </div>
            )}
          </div>
        </TerminalWindow>
      </div>

      <div className="relative z-10 animate-fade-in-up animation-delay-400">
        <Button
          variant="ghost"
          size="lg"
          onClick={scrollToProjects}
          className="group flex flex-col items-center gap-1 text-muted-foreground hover:bg-transparent hover:text-primary"
          aria-label="Scroll to projects"
        >
          <span className="tracking-widest">$ cd ./projects</span>
          <ArrowDown className="h-5 w-5 transition-transform group-hover:translate-y-1" />
        </Button>
      </div>
    </section>
  );
}

function TerminalLine({ line, partial, showCursor }: { line: Line; partial?: number; showCursor?: boolean }) {
  if (line.kind === 'cmd') {
    const text = partial === undefined ? line.text : line.text.slice(0, partial);
    return (
      <div>
        <Prompt user="moepi" host="portfolio" path="~" /> <span className="text-foreground">{text}</span>
        {showCursor && <Cursor />}
      </div>
    );
  }
  if (line.kind === 'ok') {
    return (
      <div>
        [ <span className="font-bold text-primary">OK</span> ] {line.text}
      </div>
    );
  }
  return <div className="text-muted-foreground">{line.text}</div>;
}
