import { cn } from '@/lib/utils';

interface TerminalWindowProps {
  title: string;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  style?: React.CSSProperties;
}

/** A window with a title bar and traffic-light dots, like a terminal emulator. */
export function TerminalWindow({ title, children, className, bodyClassName, style }: TerminalWindowProps) {
  return (
    <div
      className={cn(
        'flex flex-col overflow-hidden border border-border bg-card/90 shadow-[0_0_24px_-8px_hsl(var(--primary)/0.35)]',
        className
      )}
      style={style}
    >
      <div className="flex items-center gap-3 border-b border-border bg-secondary px-3 py-2">
        <div className="flex gap-1.5" aria-hidden="true">
          <span className="h-3 w-3 rounded-full bg-[#ff5f56]" />
          <span className="h-3 w-3 rounded-full bg-[#ffbd2e]" />
          <span className="h-3 w-3 rounded-full bg-[#27c93f]" />
        </div>
        <span className="min-w-0 flex-1 truncate text-center text-xs text-muted-foreground">{title}</span>
        {/* Spacer so the title stays centered next to the dots. */}
        <span className="w-[52px]" aria-hidden="true" />
      </div>
      <div className={cn('flex-1 p-4 text-sm leading-relaxed', bodyClassName)}>{children}</div>
    </div>
  );
}

interface PromptProps {
  user?: string;
  host?: string;
  path?: string;
  className?: string;
}

/** `user@host:path$` in the usual green / cyan colors. */
export function Prompt({ user = 'guest', host = 'moepi', path = '~', className }: PromptProps) {
  return (
    <span className={cn('select-none whitespace-nowrap', className)}>
      <span className="font-bold text-primary">
        {user}@{host}
      </span>
      <span className="text-foreground">:</span>
      <span className="font-bold text-accent">{path}</span>
      <span className="text-foreground">$</span>
    </span>
  );
}

export function Cursor({ className }: { className?: string }) {
  return <span className={cn('cursor', className)} aria-hidden="true" />;
}
