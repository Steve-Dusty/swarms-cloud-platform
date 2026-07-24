import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { buildMetadata, breadcrumbJsonLd, SITE } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  ALL_SWARM_TYPES,
  getSwarmArchitecture,
  swarmHref,
  swarmSeoTitle,
  swarmSeoDescription,
  swarmKeywords,
  buildSwarmFaqs,
  CATEGORY_LABEL,
} from '@/lib/swarms/catalog';
import { SwarmDetailClient } from './SwarmDetailClient';

// All 17 architectures are known at build time, so pre-render every page.
export const dynamicParams = false;

type Params = { type: string };

export function generateStaticParams(): Params[] {
  return ALL_SWARM_TYPES.map((type) => ({ type }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { type } = await params;
  const architecture = getSwarmArchitecture(type);
  if (!architecture) {
    return buildMetadata({
      title: 'Swarm Architecture',
      description: 'Multi-agent swarm architecture on the Swarms API.',
      path: '/swarms',
      index: false,
    });
  }
  // No ogImage override: buildMetadata falls back to the site-wide card.
  return buildMetadata({
    title: swarmSeoTitle(type),
    description: swarmSeoDescription(type),
    path: swarmHref(type),
    keywords: swarmKeywords(type),
  });
}

export default async function SwarmDetailPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { type } = await params;
  const architecture = getSwarmArchitecture(type);
  if (!architecture) notFound();

  const path = swarmHref(type);
  const url = `${SITE.url}${path}`;
  const faqs = buildSwarmFaqs(type);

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
    name: `Run ${architecture.label} with the Swarms API`,
    description: `Use the ${architecture.label} multi-agent architecture on the Swarms API, from getting an API key to running a swarm.`,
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
        name: `Run a ${architecture.label} swarm`,
        text: `POST to https://api.swarms.world/v1/swarm/completions with swarm_type set to "${type}", a task, and your agents.`,
      },
    ],
  };

  const softwareJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: `${architecture.label} — Swarms API`,
    alternateName: type,
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: 'Multi-Agent Architecture',
    operatingSystem: 'Web',
    url,
    description: architecture.description,
    keywords: `${CATEGORY_LABEL[architecture.category]}, multi-agent, swarm_type ${type}`,
    provider: {
      '@type': 'Organization',
      name: SITE.name,
      url: SITE.url,
    },
    isAccessibleForFree: false,
    potentialAction: {
      '@type': 'UseAction',
      target: `${SITE.url}/playground?swarm_type=${encodeURIComponent(type)}`,
      name: `Try ${architecture.label} in the Swarms Playground`,
    },
  };

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Swarm Types', path: '/swarms' },
          { name: architecture.label, path },
        ])}
      />
      <JsonLd data={faqJsonLd} />
      <JsonLd data={howToJsonLd} />
      <JsonLd data={softwareJsonLd} />
      <SwarmDetailClient type={type} />
    </>
  );
}
