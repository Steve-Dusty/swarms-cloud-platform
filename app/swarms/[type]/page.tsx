import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  KeyRound,
  Play,
  Search,
} from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { SnippetPreview } from '@/components/ui/SnippetPreview';
import { JsonLd } from '@/components/seo/JsonLd';
import { buildMetadata, SITE } from '@/lib/seo';
import SwarmsAPIClient from '@/lib/api/swarms-client';
import { resolveApiKey } from '@/lib/api/server-api-key';
import {
  parseSwarmTypesMetadata,
  relatedIn,
  swarmIcon,
  categoryLabel,
  categoryTone,
  swarmHref,
  swarmSeoTitle,
  swarmSeoDescription,
  swarmKeywords,
  buildSwarmFaqs,
  swarmRunPayload,
  type SwarmTypeMetadata,
} from '@/lib/swarms/types';

// Everything on this page comes from `GET /v1/swarms/available`, fetched with
// the signed-in user's API key — the same source and auth model as the rest
// of the console. Nothing is prerendered and there is no local copy of the
// data, so the page always reflects exactly what the API supports.
export const dynamic = 'force-dynamic';

const TEN_HOURS_MS = 10 * 60 * 60 * 1000; // match the /api/swarms cache

type CacheEntry = { entries: SwarmTypeMetadata[]; expiresAt: number };

const cache = new Map<string, CacheEntry>();

/**
 * Swarm-type metadata for the current request, fetched upstream with the
 * caller's own key and cached per key like /api/swarms. Returns null when no
 * key resolves (the middleware normally redirects those requests to /login
 * before this runs). Upstream failures throw to the route error boundary —
 * deliberately no fallback data.
 */
async function getSwarmTypesForRequest(): Promise<SwarmTypeMetadata[] | null> {
  const apiKey = await resolveApiKey();
  if (!apiKey) return null;

  const now = Date.now();
  const cached = cache.get(apiKey);
  if (cached && cached.expiresAt > now) return cached.entries;

  const client = new SwarmsAPIClient(apiKey, process.env.SWARMS_API_BASE_URL);
  const data = (await client.getAvailableSwarmTypes()) as {
    swarm_types_metadata?: unknown;
  };
  const entries = parseSwarmTypesMetadata(data?.swarm_types_metadata);
  cache.set(apiKey, { entries, expiresAt: now + TEN_HOURS_MS });
  return entries;
}

type Params = { type: string };

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { type } = await params;
  const decoded = decodeURIComponent(type);
  let meta: SwarmTypeMetadata | undefined;
  try {
    const entries = await getSwarmTypesForRequest();
    meta = entries?.find((entry) => entry.swarm_type === decoded);
  } catch {
    // Metadata stays generic; the page body surfaces the upstream error.
  }
  if (!meta) {
    return buildMetadata({
      title: 'Swarm Architecture',
      description: 'Multi-agent swarm architecture on the Swarms API.',
      path: '/swarms',
      index: false,
    });
  }
  // No ogImage override: buildMetadata falls back to the site-wide card.
  return buildMetadata({
    title: swarmSeoTitle(meta),
    description: swarmSeoDescription(meta),
    path: swarmHref(meta.swarm_type),
    keywords: swarmKeywords(meta),
  });
}

export default async function SwarmDetailPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { type: rawType } = await params;
  const entries = await getSwarmTypesForRequest();
  if (!entries) redirect('/login');
  const decoded = decodeURIComponent(rawType);
  const meta = entries.find((entry) => entry.swarm_type === decoded);
  if (!meta) notFound();

  const type = meta.swarm_type;
  const Icon = swarmIcon(type);
  const related = relatedIn(entries, meta);
  const runPayload = swarmRunPayload(meta);
  const faqs = buildSwarmFaqs(meta);
  const url = `${SITE.url}${swarmHref(type)}`;

  // Breadcrumb JSON-LD deliberately omitted: app/swarms/layout.tsx already
  // emits the section-level BreadcrumbList for every /swarms route, and two
  // trails on one page compete in search results.
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: { '@type': 'Answer', text: faq.answer },
    })),
  };

  const howToJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: `Run ${meta.name} with the Swarms API`,
    description: `Use the ${meta.name} multi-agent architecture on the Swarms API, from getting an API key to running a swarm.`,
    step: [
      {
        '@type': 'HowToStep',
        position: 1,
        name: 'Get your Swarms API key',
        text: 'Create an API key at swarms.world/platform/api-keys.',
      },
      {
        '@type': 'HowToStep',
        position: 2,
        name: 'Set it in your environment',
        text: 'Export SWARMS_API_KEY in your shell or add it to your .env file.',
      },
      {
        '@type': 'HowToStep',
        position: 3,
        name: 'Discover the available swarm types',
        text: 'GET https://api.swarms.world/v1/swarms/available to list every supported swarm_type.',
      },
      {
        '@type': 'HowToStep',
        position: 4,
        name: `Run a ${meta.name} swarm`,
        text: `POST to https://api.swarms.world/v1/swarm/completions with swarm_type set to "${type}", a task, and your agents.`,
      },
    ],
  };

  const softwareJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: `${meta.name} — Swarms API`,
    alternateName: type,
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: 'Multi-Agent Architecture',
    operatingSystem: 'Web',
    url,
    description: meta.description,
    keywords: `${categoryLabel(meta.category)}, multi-agent, swarm_type ${type}`,
    provider: {
      '@type': 'Organization',
      name: SITE.name,
      url: SITE.url,
    },
    isAccessibleForFree: false,
    potentialAction: {
      '@type': 'UseAction',
      target: `${SITE.url}/playground?swarm_type=${encodeURIComponent(type)}`,
      name: `Try ${meta.name} in the Swarms Playground`,
    },
  };

  return (
    <div className="page-wrapper">
      <JsonLd data={faqJsonLd} />
      <JsonLd data={howToJsonLd} />
      <JsonLd data={softwareJsonLd} />
      <Navbar />

      <main className="page-main px-4 sm:px-6 lg:px-8 py-6 lg:py-8 box-border">
        <div className="max-w-5xl mx-auto w-full">
          <Link
            href="/swarms"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mb-5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All swarm types
          </Link>

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-8">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-md bg-subtle border border-border flex items-center justify-center flex-shrink-0">
                <Icon className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  {meta.name}
                </h1>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <code className="text-xs font-mono text-muted-foreground">
                    {type}
                  </code>
                  <span
                    className={`inline-flex items-center px-1.5 h-5 rounded-sm text-[10px] font-medium border ${categoryTone(
                      meta.category
                    )}`}
                  >
                    {categoryLabel(meta.category)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <Link
                href={`/playground?swarm_type=${encodeURIComponent(type)}`}
                className="inline-flex items-center gap-1.5 justify-center h-9 px-4 text-sm font-medium rounded-md bg-foreground text-background hover:bg-foreground/90 border border-foreground transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                Playground
              </Link>
            </div>
          </div>

          {/* Overview */}
          <section className="mb-8">
            <p className="text-sm text-foreground/90 leading-relaxed max-w-3xl">
              {meta.description}
            </p>
          </section>

          {/* At a glance */}
          <section className="mb-8">
            <SectionTitle>At a glance</SectionTitle>
            <div className="rounded-lg border border-border bg-card px-4">
              <InfoRow label="Category">{categoryLabel(meta.category)}</InfoRow>
              <InfoRow label="swarm_type">
                <code className="font-mono">{type}</code>
              </InfoRow>
              <InfoRow label="Endpoint">
                <code className="font-mono">POST /v1/swarm/completions</code>
              </InfoRow>
              <InfoRow label="Tuning parameters">
                {meta.parameters.length > 0 ? (
                  <span className="inline-flex flex-wrap gap-1 justify-end">
                    {meta.parameters.map((p) => (
                      <code
                        key={p}
                        className="font-mono text-[11px] px-1 py-0.5 rounded bg-subtle border border-border"
                      >
                        {p}
                      </code>
                    ))}
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    None (uses common fields)
                  </span>
                )}
              </InfoRow>
              <InfoRow label="Documentation">
                {meta.documentation_url ? (
                  <a
                    href={meta.documentation_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-accent hover:underline"
                  >
                    Read the docs
                    <ArrowUpRight className="w-3 h-3" />
                  </a>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </InfoRow>
            </div>
          </section>

          {/* Best for */}
          {meta.best_for.length > 0 && (
            <section className="mb-8">
              <SectionTitle>Best for</SectionTitle>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {meta.best_for.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-sm text-foreground/90 rounded-lg border border-border bg-card p-3"
                  >
                    <Check className="w-4 h-4 text-success flex-shrink-0 mt-0.5" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Quickstart */}
          <section className="mb-8">
            <SectionTitle subtitle="Get a key, discover swarm types from the API, then run this architecture. Code examples in cURL, Python, TypeScript, Go, and JSON.">
              Quickstart
            </SectionTitle>
            <div className="flex flex-col gap-4">
              <StepCard n={1} title="Get your Swarms API key">
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Create a key, then export it as{' '}
                  <code className="font-mono text-xs px-1 py-0.5 rounded bg-subtle border border-border">
                    SWARMS_API_KEY
                  </code>{' '}
                  in your environment.
                </p>
                <a
                  href="https://swarms.world/platform/api-keys"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 mt-3 text-sm text-accent hover:underline"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  swarms.world/platform/api-keys
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </StepCard>

              <StepCard n={2} title="Discover the available swarm types">
                <p className="text-sm text-muted-foreground leading-relaxed mb-3 inline-flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5" />
                  List every supported{' '}
                  <code className="font-mono text-xs px-1 py-0.5 rounded bg-subtle border border-border">
                    swarm_type
                  </code>{' '}
                  from the API.
                </p>
                <SnippetPreview
                  endpoint="/v1/swarms/available"
                  method="GET"
                  title="List available swarm types"
                />
              </StepCard>

              <StepCard n={3} title={`Run a ${meta.name} swarm`}>
                <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                  Send a task with{' '}
                  <code className="font-mono text-xs px-1 py-0.5 rounded bg-subtle border border-border">
                    swarm_type: &quot;{type}&quot;
                  </code>{' '}
                  to the swarm completions endpoint.
                </p>
                <SnippetPreview
                  endpoint="/v1/swarm/completions"
                  method="POST"
                  payload={runPayload}
                  title={`Run ${meta.name}`}
                />
              </StepCard>
            </div>
          </section>

          {/* Related architectures */}
          {related.length > 0 && (
            <section className="mb-8">
              <SectionTitle
                subtitle={`Other ${categoryLabel(
                  meta.category
                ).toLowerCase()} architectures`}
              >
                Related swarm types
              </SectionTitle>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {related.map((entry) => (
                  <RelatedCard key={entry.swarm_type} entry={entry} />
                ))}
              </div>
            </section>
          )}

          {/* FAQ */}
          <section>
            <SectionTitle>FAQ</SectionTitle>
            <div className="flex flex-col gap-2">
              {faqs.map((faq) => (
                <div
                  key={faq.question}
                  className="rounded-lg border border-border bg-card p-4"
                >
                  <h3 className="text-sm font-medium text-foreground mb-1.5">
                    {faq.question}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function SectionTitle({
  children,
  subtitle,
}: {
  children: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <div className="mb-3">
      <h2 className="text-sm font-semibold tracking-tight text-foreground">
        {children}
      </h2>
      {subtitle && (
        <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
      )}
    </div>
  );
}

function InfoRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-border last:border-b-0">
      <span className="text-xs text-muted-foreground flex-shrink-0">
        {label}
      </span>
      <span className="text-xs text-foreground text-right min-w-0">
        {children}
      </span>
    </div>
  );
}

function StepCard({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2.5 mb-3">
        <span className="w-6 h-6 rounded-full bg-subtle border border-border text-[11px] font-semibold text-muted-foreground inline-flex items-center justify-center tabular-nums flex-shrink-0">
          {n}
        </span>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function RelatedCard({ entry }: { entry: SwarmTypeMetadata }) {
  const RelIcon = swarmIcon(entry.swarm_type);
  return (
    <Link
      href={swarmHref(entry.swarm_type)}
      className="group rounded-lg border border-border bg-card p-3 flex items-start gap-2.5 min-w-0 transition-colors hover:border-border-strong hover:bg-muted/40"
    >
      <div className="w-8 h-8 rounded-md bg-subtle border border-border flex items-center justify-center flex-shrink-0">
        <RelIcon className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className="min-w-0">
        <div className="text-sm font-medium text-foreground truncate">
          {entry.name}
        </div>
        <div className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
          {entry.description}
        </div>
      </div>
    </Link>
  );
}
