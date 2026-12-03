import type { GitHubRepo } from './types';

const GITHUB_API_URL = 'https://api.github.com';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN;

const baseHeaders: Record<string, string> = {
  Accept: 'application/vnd.github.v3+json',
  'X-GitHub-Api-Version': '2022-11-28',
};

function request(endpoint: string, withToken: boolean) {
  const headers = { ...baseHeaders };
  if (withToken && GITHUB_TOKEN) headers.Authorization = `Bearer ${GITHUB_TOKEN}`;
  return fetch(`${GITHUB_API_URL}${endpoint}`, {
    headers,
    next: { revalidate: 3600 }, // Revalidate every hour
  });
}

async function fetchFromGitHub<T>(endpoint: string): Promise<T> {
  let response = await request(endpoint, true);
  // An expired or revoked token makes every call fail with 401, even for public data.
  if (response.status === 401 && GITHUB_TOKEN) {
    console.warn('GITHUB_TOKEN was rejected (401). Retrying without it; public rate limits apply.');
    response = await request(endpoint, false);
  }
  if (!response.ok) {
    throw new Error(`Failed to fetch from GitHub: ${response.status} ${response.statusText}`);
  }
  return response.json();
}

export async function fetchGitHubProjects(username: string, limit = 100): Promise<(GitHubRepo & { readmeContent?: string })[]> {
  const repos = await fetchFromGitHub<GitHubRepo[]>(`/users/${username}/repos?sort=pushed&per_page=100`);

  return Promise.all(
    repos.slice(0, limit).map(async (repo) => {
      try {
        const readme = await fetchFromGitHub<{ content: string }>(`/repos/${repo.full_name}/readme`);
        const readmeContent = Buffer.from(readme.content, 'base64').toString('utf-8');
        return { ...repo, readmeContent };
      } catch {
        // README not found or other error, proceed without it
        return { ...repo, readmeContent: repo.description || '' };
      }
    })
  );
}
