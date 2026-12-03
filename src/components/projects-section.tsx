import ProjectExplorer, { type ExplorerProject } from './project-explorer';
import { Cursor, Prompt, TerminalWindow } from './terminal';

interface ProjectsSectionProps {
  projects: ExplorerProject[];
}

export default function ProjectsSection({ projects }: ProjectsSectionProps) {
  return (
    <section id="projects" className="w-full border-t border-border/60 py-20 md:py-28">
      <div className="container mx-auto px-4">
        <div className="mb-12">
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            <Prompt user="moepi" host="portfolio" path="~" className="text-base font-normal sm:text-xl" />{' '}
            <span className="text-glow">ls -la ./projects</span>
          </h2>
          <p className="mt-3 text-muted-foreground">
            total {projects.length}
            <br />
            # Projects I&apos;ve been working on. Each one is a journey in learning and creating.
          </p>
        </div>

        {projects.length === 0 ? (
          <TerminalWindow title="bash" className="max-w-2xl">
            <p>
              <Prompt user="moepi" host="portfolio" path="~" /> ls ./projects
            </p>
            <p className="text-destructive">ls: cannot access &apos;./projects&apos;: Connection refused</p>
            <p className="mt-2 text-muted-foreground">Could not reach GitHub. Try again in a minute.</p>
          </TerminalWindow>
        ) : (
          <ProjectExplorer projects={projects} />
        )}
      </div>
    </section>
  );
}

ProjectsSection.Skeleton = function ProjectsSectionSkeleton() {
  return (
    <section id="projects" className="w-full border-t border-border/60 py-20 md:py-28">
      <div className="container mx-auto px-4">
        <TerminalWindow title="bash: ./projects" className="max-w-2xl" bodyClassName="space-y-1">
          <p>
            <Prompt user="moepi" host="portfolio" path="~" /> ls -la ./projects
          </p>
          <p className="text-muted-foreground">Fetching repositories from github.com...</p>
          <p className="text-muted-foreground">
            Summarizing READMEs with AI. This can take a few seconds.
            <Cursor />
          </p>
        </TerminalWindow>
      </div>
    </section>
  );
};
