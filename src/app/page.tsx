import { generateTLDR } from '@/ai/flows/generate-tldr';
import ChatAssistant from '@/components/chat-assistant';
import HeroSection from '@/components/hero-section';
import ProjectsSection from '@/components/projects-section';
import { fetchGitHubProjects } from '@/lib/github';
import type { Project } from '@/lib/types';
import { generateTags } from '@/lib/utils';
import { Suspense } from 'react';

// Render on request. The page needs GitHub and the AI provider, and a build
// must not fail (or burn quota) because either one is unreachable.
export const dynamic = 'force-dynamic';

const GITHUB_USERNAME = 'Jmoepi';
const MAX_PROJECTS = 9;
const TLDR_CONCURRENCY = 3;

/** Run `fn` over `items` with at most `limit` calls in flight, keeping order. */
async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function loadRepos() {
  const repos = await fetchGitHubProjects(GITHUB_USERNAME, MAX_PROJECTS).catch((error) => {
    console.error('Failed to load GitHub projects:', error instanceof Error ? error.message : error);
    return [];
  });
  return repos.slice(0, MAX_PROJECTS);
}

async function Projects() {
  const repos = await loadRepos();

  const projectsWithTldr: Project[] = await mapWithConcurrency(repos, TLDR_CONCURRENCY, async (project) => {
    let tldr = '';
    if (project.readmeContent && project.readmeContent.trim().length >= 20) {
      try {
        tldr = (await generateTLDR({ projectDescription: project.readmeContent })).tldrSummary;
      } catch (error) {
        console.error(`Failed to generate TLDR for ${project.name}:`, error instanceof Error ? error.message : error);
        tldr = ''; // the UI shows the repo description alone
      }
    }
    return { ...project, tldr, tags: generateTags(project.readmeContent || '', project.topics ?? []) };
  });

  const portfolioDescription = `This is the portfolio of ${GITHUB_USERNAME}, a creative developer passionate about building modern applications/software with AI. This portfolio showcases a variety of projects, from full-stack web apps to AI-powered tools.`;

  const projectDescriptions = projectsWithTldr
    .map(p => `Project: ${p.name}\nDescription: ${p.description}\nTL;DR: ${p.tldr}\nTags: ${p.tags.join(', ')}`)
    .join('\n\n');

  // README text can be large and the client does not need it.
  const clientProjects = projectsWithTldr.map(({ readmeContent: _readme, ...rest }) => rest);

  return (
    <>
      <ProjectsSection projects={clientProjects} />
      <ChatAssistant portfolioDescription={portfolioDescription} projectDescriptions={projectDescriptions} />
    </>
  );
}

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col">
      <HeroSection />
      <Suspense fallback={<ProjectsSection.Skeleton />}>
        <Projects />
      </Suspense>
      <footer className="border-t border-border/60 px-4 py-6 text-center text-xs text-muted-foreground">
        <span className="text-primary">moepi@portfolio</span>:<span className="text-accent">~</span>$ exit
        <span className="ml-2 opacity-60">// built with next.js + genkit</span>
      </footer>
    </main>
  );
}
