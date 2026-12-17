import { DESIGNER_PROFILE } from "@/data/profile";
import seedWorks from "@/data/works.json";
import { extractGalleryFromBlocks, type Work } from "@/lib/works";

export const SITE_URL = "https://shanpcdesigner.com";
export const SITE_NAME = "Shan Mohammed PC";
export const DEFAULT_OG_IMAGE = `${SITE_URL}/og-preview.jpg?v=3`;

export function getProjectCoverAlt(work: Pick<Work, "title" | "subtitle" | "category" | "client" | "coverAlt">): string {
  if (work.coverAlt?.trim()) return work.coverAlt.trim();
  const parts = [
    work.title || "Design project",
    work.subtitle?.trim(),
    work.category?.trim(),
    work.client?.trim() ? `for ${work.client.trim()}` : undefined,
  ].filter(Boolean);
  return `${parts.join(" — ")} by ${SITE_NAME}`;
}

function findSeedDescription(work: Work): string {
  const slug = work.id.trim().toLowerCase();
  const normTitle = work.title.trim().toLowerCase();
  const match = (seedWorks as Array<{ id?: string; title?: string; description?: string; story?: string }>).find(
    (s) =>
      (s.id && s.id.toLowerCase() === slug) ||
      (s.title && s.title.trim().toLowerCase() === normTitle),
  );
  return match?.description?.trim() || match?.story?.trim() || "";
}

export function toAbsoluteUrl(urlOrPath?: string | null): string {
  const raw = urlOrPath?.trim();
  if (!raw) return DEFAULT_OG_IMAGE;
  if (/^https?:\/\//i.test(raw)) return raw;
  const normalized = raw.startsWith("/") ? raw : `/${raw}`;
  return `${SITE_URL}${normalized}`;
}

export function truncateDescription(text: string, maxLength = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  const sliced = clean.slice(0, maxLength - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

export function stripHtml(html?: string): string {
  if (!html) return "";
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function buildProjectSeo(work: Work | undefined, slug: string) {
  const canonicalPath = `/work/${encodeURIComponent(work?.id || slug)}`;
  const canonicalUrl = `${SITE_URL}${canonicalPath}`;

  if (!work) {
    const title = `Project Not Found — ${SITE_NAME}`;
    const description =
      "The requested design project could not be found in the portfolio archive of Shan Mohammed PC.";
    return {
      title,
      description,
      canonicalUrl,
      ogImage: DEFAULT_OG_IMAGE,
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: "noindex, follow" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: canonicalUrl },
        { property: "og:image", content: DEFAULT_OG_IMAGE },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: DEFAULT_OG_IMAGE },
      ],
      links: [{ rel: "canonical", href: canonicalUrl }],
    };
  }

  const title = work.seoTitle?.trim() || `${work.title} — ${work.category} | ${SITE_NAME}`;
  const firstTextBlock = work.contentBlocks
    ?.map((b) => stripHtml(b.textHtml))
    .find((t) => t.length > 20);

  const primaryCopy =
    work.seoDescription?.trim() ||
    work.description?.trim() ||
    work.story?.trim() ||
    firstTextBlock ||
    findSeedDescription(work) ||
    "";

  const rawDescription =
    primaryCopy.length >= 40
      ? primaryCopy
      : `${work.title}${work.subtitle?.trim() ? ` — ${work.subtitle.trim()}` : ""}: ${work.category.toLowerCase()} project${
          work.client ? ` for ${work.client}` : ""
        }${work.year ? ` (${work.year})` : ""} by ${SITE_NAME}, graphic designer in Kozhikode, India.`;

  const description = truncateDescription(rawDescription, 160);

  const blockImages = work.contentBlocks ? extractGalleryFromBlocks(work.contentBlocks) : [];
  const rawImage =
    work.seoImage?.trim() ||
    work.imageSrc?.trim() ||
    work.previewImages?.[0]?.trim() ||
    blockImages[0]?.trim() ||
    work.gallery?.[0]?.trim();
  const ogImage = toAbsoluteUrl(rawImage);
  const coverAlt = getProjectCoverAlt(work);

  return {
    title,
    description,
    canonicalUrl,
    ogImage,
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "article" },
      { property: "og:url", content: canonicalUrl },
      { property: "og:image", content: ogImage },
      {
        property: "og:image:alt",
        content: coverAlt,
      },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: ogImage },
    ],
    links: [{ rel: "canonical", href: canonicalUrl }],
  };
}

export function buildHomeJsonLd() {
  const personId = `${SITE_URL}/#person`;
  const websiteId = `${SITE_URL}/#website`;

  const sameAs = [
    DESIGNER_PROFILE.links.behance,
    DESIGNER_PROFILE.links.contra,
    DESIGNER_PROFILE.links.linkedin,
    DESIGNER_PROFILE.links.instagram,
    DESIGNER_PROFILE.links.x,
  ].filter(Boolean);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": websiteId,
        url: `${SITE_URL}/`,
        name: `${SITE_NAME} — ${DESIGNER_PROFILE.role}`,
        description: DESIGNER_PROFILE.intro,
        inLanguage: "en",
        publisher: { "@id": personId },
      },
      {
        "@type": "ProfilePage",
        "@id": `${SITE_URL}/#profile`,
        url: `${SITE_URL}/`,
        name: `${SITE_NAME} — Graphic Designer & Visual Storyteller`,
        isPartOf: { "@id": websiteId },
        mainEntity: { "@id": personId },
      },
      {
        "@type": "Person",
        "@id": personId,
        name: SITE_NAME,
        alternateName: DESIGNER_PROFILE.name,
        jobTitle: DESIGNER_PROFILE.role,
        description: DESIGNER_PROFILE.aboutParagraphs.join(" "),
        url: `${SITE_URL}/`,
        image: DEFAULT_OG_IMAGE,
        email: `mailto:${DESIGNER_PROFILE.links.email}`,
        address: {
          "@type": "PostalAddress",
          addressLocality: "Kozhikode",
          addressRegion: "Kerala",
          addressCountry: "IN",
        },
        knowsAbout: DESIGNER_PROFILE.capabilities.map((c) => c.title),
        sameAs,
      },
      ...DESIGNER_PROFILE.capabilities.map((cap, idx) => ({
        "@type": "Service",
        "@id": `${SITE_URL}/#service-${idx + 1}`,
        name: cap.title,
        serviceType: cap.title,
        description: `${cap.summary} ${cap.detail} Deliverables: ${cap.deliverables}.`,
        audience: {
          "@type": "Audience",
          audienceType: cap.audience,
        },
        provider: { "@id": personId },
        url: `${SITE_URL}/#skills`,
      })),
    ],
  };
}

export function buildArchiveJsonLd(works: Work[]) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `All Projects — ${SITE_NAME}`,
    description:
      "Complete portfolio archive of graphic design, brand identity, packaging design, illustration, ad campaigns, and photo manipulation by Shan Mohammed PC.",
    url: `${SITE_URL}/work`,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: works.length,
      itemListElement: works.map((work, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `${SITE_URL}/work/${encodeURIComponent(work.id)}`,
        name: work.title,
      })),
    },
  };
}

export function buildProjectJsonLd(work: Work) {
  const seo = buildProjectSeo(work, work.id);
  const blockImages = work.contentBlocks ? extractGalleryFromBlocks(work.contentBlocks) : [];
  const images = Array.from(
    new Set(
      [work.imageSrc, ...(work.previewImages ?? []), ...blockImages, ...(work.gallery ?? [])]
        .filter((src): src is string => Boolean(src && src.trim()))
        .map((src) => toAbsoluteUrl(src)),
    ),
  );

  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: work.title,
    headline: work.subtitle || work.title,
    description: seo.description,
    url: seo.canonicalUrl,
    image: images.length > 0 ? images : [seo.ogImage],
    genre: work.category,
    keywords: [work.category, work.medium, work.client].filter(Boolean).join(", "),
    ...(work.year ? { dateCreated: work.year } : {}),
    ...(work.updatedAt ? { dateModified: work.updatedAt } : {}),
    creator: {
      "@type": "Person",
      name: SITE_NAME,
      alternateName: DESIGNER_PROFILE.name,
      url: `${SITE_URL}/`,
    },
    ...(work.client
      ? {
          sponsor: {
            "@type": "Organization",
            name: work.client,
          },
        }
      : {}),
  };
}
