import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { buildMetadata, breadcrumbJsonLd, SITE } from '@/lib/seo';
import { JsonLd } from '@/components/seo/JsonLd';
import {
  getSwarmTypes,
  getSwarmType,
  getRelatedSwarmTypes,
} from '@/lib/swarms/server-catalog';
import {
  swarmHref,
  swarmSeoTitle,
  swarmSeoDescription,
  swarmKeywords,
  buildSwarmFaqs,
  categoryLabel,
} from '@/lib/swarms/types';
import { SwarmDetailClient } from './SwarmDetailClient';

// Pages are prerendered from the live swarm-type list. `dynamicParams` stays on
// so a type added to the API after this build still renders (and an unknown one
// still 404s via notFound below) instead of needing a redeploy.
export const dynamicParams = true;
export const revalidate = 36000;

type Params = { type: string };

export async function generateStaticParams(): Promise<Params[]> {
  const entries = await getSwarmTypes();
  return entries.map((entry) => ({ type: entry.swarm_type }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<Params>;
}): Promise<Metadata> {
  const { type } = await params;
  const meta = await getSwarmType(type);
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
    path: swarmHref(type),
    keywords: swarmKeywords(meta),
  });
}

export default async function SwarmDetailPage({
  params,
}: {
  params: Promise<Params>;
}) {
  const { type } = await params;
  const meta = await getSwarmType(type);
  if (!meta) notFound();

  const related = await getRelatedSwarmTypes(meta);
  const path = swarmHref(type);
  const url = `${SITE.url}${path}`;
  const faqs = buildSwarmFaqs(meta);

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
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Swarm Types', path: '/swarms' },
          { name: meta.name, path },
        ])}
      />
      <JsonLd data={faqJsonLd} />
      <JsonLd data={howToJsonLd} />
      <JsonLd data={softwareJsonLd} />
      <SwarmDetailClient meta={meta} related={related} />
    </>
  );
}
