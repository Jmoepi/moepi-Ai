'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Github, GitFork, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Cursor, Prompt, TerminalWindow } from '@/components/terminal';
import type { Project } from '@/lib/types';
import { cn } from '@/lib/utils';

export type ExplorerProject = Omit<Project, 'readmeContent'>;

const MAX_TAGS = 12;

const formatDate = (iso?: string | null) =>
  iso
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(iso)
      )
    : '--- -- ----';

/** Reveals `text` a few characters at a time. Remount it (via `key`) to replay. */
function Typewriter({ text }: { text: string }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCount(text.length);
      return;
    }
    const id = setInterval(() => {
      setCount((c) => {
        if (c >= text.length) {
          clearInterval(id);
          return c;
        }
        return c + 2;
      });
    }, 14);
    return () => clearInterval(id);
  }, [text]);

  const typing = count < text.length;
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {text.slice(0, count)}
        {typing && <Cursor />}
      </span>
    </>
  );
}

export default function ProjectExplorer({ projects }: { projects: ExplorerProject[] }) {
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);
  const [copied, setCopied] = useState(false);

  const listRef = useRef<HTMLUListElement>(null);
  const filterRef = useRef<HTMLInputElement>(null);
  const keyboardMove = useRef(false);

  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    projects.forEach((p) => p.tags.forEach((t) => counts.set(t, (counts.get(t) ?? 0) + 1)));
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, MAX_TAGS)
      .map(([tag]) => tag);
  }, [projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (activeTag && !p.tags.includes(activeTag)) return false;
      if (!q) return true;
      return [p.name, p.description ?? '', p.language ?? '', ...p.tags].some((s) => s.toLowerCase().includes(q));
    });
  }, [projects, query, activeTag]);

  // Keep the selection inside the filtered list.
  useEffect(() => {
    setSelected((s) => Math.min(s, Math.max(filtered.length - 1, 0)));
  }, [filtered.length]);

  const current = filtered[selected];

  useEffect(() => setCopied(false), [current?.id]);

  // Scroll the highlighted row into view, but only for keyboard moves so that clicks never jump the page.
  useEffect(() => {
    if (!keyboardMove.current) return;
    keyboardMove.current = false;
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const move = useCallback(
    (to: number) => {
      if (filtered.length === 0) return;
      keyboardMove.current = true;
      setSelected(Math.min(Math.max(to, 0), filtered.length - 1));
    },
    [filtered.length]
  );

  const clearFilters = () => {
    setQuery('');
    setActiveTag(null);
    setSelected(0);
  };

  const copyClone = async () => {
    if (!current) return;
    try {
      await navigator.clipboard.writeText(`git clone ${current.html_url}.git`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked (insecure context, permissions). Nothing useful to do.
    }
  };

  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key) {
      case 'ArrowDown':
      case 'j':
        e.preventDefault();
        move(selected + 1);
        break;
      case 'ArrowUp':
      case 'k':
        e.preventDefault();
        move(selected - 1);
        break;
      case 'Home':
      case 'g':
        e.preventDefault();
        move(0);
        break;
      case 'End':
      case 'G':
        e.preventDefault();
        move(filtered.length - 1);
        break;
      case 'Enter':
      case 'o':
        if (current) {
          e.preventDefault();
          window.open(current.html_url, '_blank', 'noopener,noreferrer');
        }
        break;
      case 'c':
        e.preventDefault();
        void copyClone();
        break;
      case '/':
        e.preventDefault();
        filterRef.current?.focus();
        break;
      case 'Escape':
        if (query || activeTag) clearFilters();
        break;
    }
  };

  const onFilterKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      listRef.current?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (query) setQuery('');
      else listRef.current?.focus();
    }
  };

  return (
    <div className="animate-fade-in-up space-y-4">
      {/* grep-style filter */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border border-border bg-card/90 px-3 py-2 text-sm">
        <Prompt user="moepi" host="portfolio" path="~/projects" />
        <label htmlFor="project-filter" className="whitespace-nowrap text-foreground">
          ls | grep -i
        </label>
        <input
          id="project-filter"
          ref={filterRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected(0);
          }}
          onKeyDown={onFilterKeyDown}
          placeholder="type to filter, or press /"
          autoComplete="off"
          spellCheck={false}
          className="min-w-[10rem] flex-1 bg-transparent text-foreground caret-primary outline-none placeholder:text-muted-foreground/60"
        />
      </div>

      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2 text-sm" role="group" aria-label="Filter by tag">
          <span className="mr-1 text-muted-foreground">--tag</span>
          {[null, ...tags].map((tag) => {
            const on = activeTag === tag;
            return (
              <button
                key={tag ?? 'all'}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setActiveTag(tag);
                  setSelected(0);
                }}
                className={cn(
                  'px-1.5 py-0.5 transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  on ? 'bg-accent text-accent-foreground' : 'text-accent hover:bg-accent/15'
                )}
              >
                [{tag ?? 'all'}]
              </button>
            );
          })}
        </div>
      )}

      {filtered.length === 0 ? (
        <TerminalWindow title="bash" className="max-w-2xl">
          <p>
            <Prompt user="moepi" host="portfolio" path="~/projects" /> ls | grep -i &apos;{query || activeTag}&apos;
          </p>
          <p className="mt-1 text-destructive">No matches.</p>
          <Button variant="outline" size="sm" className="mt-3 border-primary/50 text-primary" onClick={clearFilters}>
            clear filters
          </Button>
        </TerminalWindow>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {/* File listing */}
          <TerminalWindow title="~/projects: ls -la" bodyClassName="p-0">
            <ul
              ref={listRef}
              role="listbox"
              aria-label="Projects"
              aria-activedescendant={current ? `project-${current.id}` : undefined}
              tabIndex={0}
              onKeyDown={onListKeyDown}
              className="max-h-[26rem] overflow-y-auto py-1 outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <li className="px-3 py-1 text-xs text-muted-foreground" aria-hidden="true">
                total {filtered.length}
              </li>
              {filtered.map((p, i) => {
                const isSelected = i === selected;
                return (
                  <li
                    key={p.id}
                    id={`project-${p.id}`}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => setSelected(i)}
                    onDoubleClick={() => window.open(p.html_url, '_blank', 'noopener,noreferrer')}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 px-3 py-1.5 text-sm',
                      isSelected ? 'bg-primary text-primary-foreground' : 'hover:bg-primary/10'
                    )}
                  >
                    <span className="hidden shrink-0 sm:inline" aria-hidden="true">
                      drwxr-xr-x
                    </span>
                    <span className="w-14 shrink-0 text-right tabular-nums">
                      {p.stargazers_count ?? 0} <span aria-label="stars">★</span>
                    </span>
                    <span className="hidden w-24 shrink-0 truncate md:inline">{p.language ?? '-'}</span>
                    <span className="hidden shrink-0 text-xs opacity-70 xl:inline">{formatDate(p.pushed_at)}</span>
                    <span className={cn('min-w-0 flex-1 truncate font-bold', !isSelected && 'text-accent')}>
                      {p.name}/
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-border bg-secondary px-3 py-1.5 text-xs text-muted-foreground">
              <span>
                {filtered.length ? selected + 1 : 0}/{filtered.length}
              </span>
              <span className="hidden sm:inline">
                <kbd>j/k</kbd> move · <kbd>/</kbd> filter · <kbd>enter</kbd> open · <kbd>c</kbd> copy clone · <kbd>esc</kbd> reset
              </span>
              <span className="sm:hidden">tap a row to inspect</span>
            </div>
          </TerminalWindow>

          {/* Detail pane */}
          {current && (
            <TerminalWindow
              key={current.id}
              title={`~/projects/${current.name}`}
              className="lg:sticky lg:top-6"
              bodyClassName="flex flex-col gap-4"
            >
              <div>
                <Prompt user="moepi" host="portfolio" path={`~/projects/${current.name}`} />{' '}
                <span>cat README.md | tldr</span>
              </div>

              <h3 className="break-words text-xl font-bold text-primary text-glow">{current.name}</h3>
              {current.description && <p className="text-muted-foreground"># {current.description}</p>}

              {current.tldr && (
                <p className="border-l-2 border-accent pl-3 text-foreground/90">
                  <Typewriter text={current.tldr} />
                </p>
              )}

              <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                {current.language && (
                  <div className="flex gap-1">
                    <dt>lang:</dt>
                    <dd className="text-foreground">{current.language}</dd>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <dt className="sr-only">stars</dt>
                  <Star className="h-3 w-3" aria-hidden="true" />
                  <dd className="text-foreground">{current.stargazers_count ?? 0}</dd>
                </div>
                <div className="flex items-center gap-1">
                  <dt className="sr-only">forks</dt>
                  <GitFork className="h-3 w-3" aria-hidden="true" />
                  <dd className="text-foreground">{current.forks_count ?? 0}</dd>
                </div>
                <div className="flex gap-1">
                  <dt>pushed:</dt>
                  <dd className="text-foreground">{formatDate(current.pushed_at)}</dd>
                </div>
              </dl>

              {current.tags.length > 0 && (
                <ul className="flex flex-wrap gap-x-1 gap-y-1 text-sm">
                  {current.tags.map((tag) => (
                    <li key={tag}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTag(tag);
                          setSelected(0);
                        }}
                        title={`Show only ${tag}`}
                        className="px-1.5 py-0.5 text-accent transition-colors hover:bg-accent/15 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        [{tag}]
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <Button asChild size="sm">
                  <a href={current.html_url} target="_blank" rel="noopener noreferrer">
                    <Github />
                    <span>open repo</span>
                  </a>
                </Button>
                {current.homepage && (
                  <Button asChild variant="outline" size="sm" className="border-accent/60 text-accent">
                    <a href={current.homepage} target="_blank" rel="noopener noreferrer">
                      <ExternalLink />
                      <span>./run --live</span>
                    </a>
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={copyClone}
                  className="border-primary/50 text-primary"
                  aria-live="polite"
                >
                  {copied ? <Check /> : <Copy />}
                  <span>{copied ? 'copied!' : 'git clone'}</span>
                </Button>
              </div>
            </TerminalWindow>
          )}
        </div>
      )}
    </div>
  );
}
