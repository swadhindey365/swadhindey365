import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set. Skipping GitHub GraphQL fetch; render will use clearly labelled sample metrics.');
  process.exit(0);
}

const config = JSON.parse(await readFile(path.join(__dirname, 'config.json'), 'utf8'));
const login = config.profile.username;
const now = new Date();
const from = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
const isoStart = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())).toISOString();
const isoEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59)).toISOString();

const repoFields = `
  totalCount
  pageInfo { hasNextPage endCursor }
  nodes {
    name
    url
    description
    updatedAt
    primaryLanguage { name color }
    stargazerCount
    repositoryTopics(first: 12) { nodes { topic { name } } }
    languages(first: 10, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
  }
`;

const firstQuery = /* GraphQL */ `
  query ProfileCardData($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      login
      name
      url
      followers { totalCount }
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
      repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false,
        orderBy: { field: UPDATED_AT, direction: DESC }) { ${repoFields} }
    }
  }
`;

const nextRepoPageQuery = /* GraphQL */ `
  query PublicRepoPage($login: String!, $cursor: String) {
    user(login: $login) {
      repositories(first: 100, after: $cursor, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false,
        orderBy: { field: UPDATED_AT, direction: DESC }) { ${repoFields} }
    }
  }
`;

async function graphql(query, variables) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'user-agent': 'swadhin-profile-cards'
    },
    body: JSON.stringify({ query, variables })
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`GitHub GraphQL request failed (${response.status}): ${message.slice(0, 500)}`);
  }
  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${payload.errors.map((error) => error.message).join('; ')}`);
  }
  return payload.data;
}

const first = await graphql(firstQuery, { login, from: isoStart, to: isoEnd });
if (!first?.user) throw new Error(`GitHub user "${login}" was not found or is not accessible.`);
const user = first.user;
const allRepos = [...user.repositories.nodes];
let pageInfo = user.repositories.pageInfo;
while (pageInfo.hasNextPage) {
  const next = await graphql(nextRepoPageQuery, { login, cursor: pageInfo.endCursor });
  const connection = next?.user?.repositories;
  if (!connection) throw new Error('GitHub returned an empty repository page while paginating.');
  allRepos.push(...connection.nodes);
  pageInfo = connection.pageInfo;
}

const sortedRepos = [...allRepos].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
const repos = sortedRepos.slice(0, 4).map((repo) => ({
  name: repo.name,
  url: repo.url,
  description: repo.description?.trim() || `A public repository named ${repo.name.replace(/[-_]/g, ' ')}.`,
  language: repo.primaryLanguage?.name ?? 'Other',
  languageColor: repo.primaryLanguage?.color ?? '#16A34A',
  topics: repo.repositoryTopics.nodes.map((node) => node.topic.name),
  stars: repo.stargazerCount,
  updatedAt: repo.updatedAt
}));

const languageBytes = {};
const languageColors = {};
for (const repo of allRepos) {
  for (const edge of repo.languages.edges) {
    languageBytes[edge.node.name] = (languageBytes[edge.node.name] ?? 0) + edge.size;
    languageColors[edge.node.name] = edge.node.color ?? '#16A34A';
  }
}

const contributions = user.contributionsCollection;
const calendar = contributions.contributionCalendar;
const days = calendar.weeks.flatMap((week) => week.contributionDays).map((day) => ({
  date: day.date,
  count: day.contributionCount,
  level: day.contributionLevel
}));

const data = {
  fetchedAt: new Date().toISOString(),
  sample: false,
  profile: {
    login: user.login,
    name: user.name,
    url: user.url,
    followers: user.followers.totalCount
  },
  stats: {
    commits: contributions.totalCommitContributions,
    pullRequests: contributions.totalPullRequestContributions,
    issues: contributions.totalIssueContributions,
    stars: allRepos.reduce((sum, repo) => sum + repo.stargazerCount, 0),
    repos: user.repositories.totalCount
  },
  contributions: { total: calendar.totalContributions, days },
  languages: Object.entries(languageBytes)
    .map(([name, bytes]) => ({ name, bytes, color: languageColors[name] }))
    .sort((a, b) => b.bytes - a.bytes),
  repos
};

const output = path.join(__dirname, 'data', 'github.json');
await mkdir(path.dirname(output), { recursive: true });
await writeFile(output, `${JSON.stringify(data, null, 2)}\n`);
console.log(`Saved GitHub data for ${login} to ${path.relative(root, output)} (${allRepos.length} public non-fork repositories; rendered the 4 most recently updated).`);
